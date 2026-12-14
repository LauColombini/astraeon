"""Genera fixtures astronómicos de referencia con Skyfield (y, donde aplica, Astropy/ERFA).

Es una implementación independiente del motor TypeScript: sirve como fuente de verdad
para validar posiciones de estrellas, Sol, Luna y planetas, y la conversión de hora
civil a UTC (zoneinfo de CPython, independiente de Intl/ICU).

Convención de tiempo (importante): la hora civil se interpreta como UT1. Antes de 1972
la hora civil estaba atada a la rotación terrestre, y desde 1972 |UT1-UTC| < 0.9 s.
El motor TypeScript hace lo mismo. El efecto de esa aproximación en fechas modernas se
cuantifica aparte (campo `dut1Effect`), usando las tablas IERS que trae Skyfield.

Uso:
    .venv-ref/bin/python tools/reference/generate_fixtures.py
Requiere en var/ref-data/: hip_main.dat (Hipparcos, ESA 1997) y de421.bsp (JPL).
No usa red.
"""

from __future__ import annotations

import json
import math
import sys
import warnings
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
from skyfield import almanac
from skyfield.api import Loader, Star, wgs84
from skyfield.data import hipparcos

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "var" / "ref-data"
OUT = ROOT / "packages" / "astro-engine" / "fixtures"

# Estrellas con nombre propio repartidas por todo el cielo (HIP).
NAMED = {
    32349: "Sirius", 30438: "Canopus", 71683: "Rigil Kentaurus", 69673: "Arcturus",
    91262: "Vega", 24608: "Capella", 24436: "Rigel", 37279: "Procyon",
    7588: "Achernar", 27989: "Betelgeuse", 68702: "Hadar", 97649: "Altair",
    60718: "Acrux", 21421: "Aldebaran", 80763: "Antares", 65474: "Spica",
    37826: "Pollux", 113368: "Fomalhaut", 102098: "Deneb", 62434: "Mimosa",
    49669: "Regulus", 33579: "Adhara", 36850: "Castor", 61084: "Gacrux",
    85927: "Shaula", 25336: "Bellatrix", 11767: "Polaris", 104382: "Sigma Octantis",
    54061: "Dubhe", 67301: "Alkaid", 677: "Alpheratz", 9884: "Hamal",
    15863: "Mirfak", 26311: "Alnilam", 87937: "Barnard's Star", 70890: "Proxima Centauri",
    24186: "Kapteyn's Star", 104214: "61 Cygni A", 5336: "Mu Cassiopeiae",
    3829: "Van Maanen 2", 57939: "Groombridge 1830",
}
SAMPLE_MAG_LIMIT = 6.0
SAMPLE_STEP = 17  # 1 de cada 17 estrellas con mag <= 6.0, ordenadas por HIP

BODIES = {
    "sun": "sun", "moon": "moon", "mercury": "mercury", "venus": "venus",
    "mars": "mars", "jupiter": "jupiter barycenter", "saturn": "saturn barycenter",
    "uranus": "uranus barycenter", "neptune": "neptune barycenter",
}


def r(x: float, n: int = 7) -> float:
    return round(float(x), n)


def local_to_utc(local: str, tz: str) -> tuple[datetime, int]:
    """Hora de pared -> UTC con zoneinfo (fold=0: política 'compatible')."""
    naive = datetime.fromisoformat(local)
    aware = naive.replace(tzinfo=ZoneInfo(tz), fold=0)
    offset = aware.utcoffset()
    assert offset is not None
    return aware.astimezone(timezone.utc), int(offset.total_seconds())


def main() -> None:
    warnings.simplefilter("ignore")
    cases_doc = json.loads((Path(__file__).parent / "cases.json").read_text())

    load = Loader(str(DATA), verbose=False)
    ts = load.timescale(builtin=True)
    eph = load("de421.bsp")
    earth = eph["earth"]

    with open(DATA / "hip_main.dat", "rb") as f:
        df = hipparcos.load_dataframe(f)
    df = df[df["ra_degrees"].notnull() & df["magnitude"].notnull()]

    bright = df[df["magnitude"] <= SAMPLE_MAG_LIMIT].sort_index()
    sample_ids = list(bright.index[::SAMPLE_STEP])
    ids = sorted(set(sample_ids) | {h for h in NAMED if h in df.index})
    sub = df.loc[ids]
    stars = Star.from_dataframe(sub)

    out_cases = []
    for c in cases_doc["cases"]:
        utc, offset = local_to_utc(c["local"], c["tz"])
        seconds = utc.second + utc.microsecond / 1e6
        # Hora civil interpretada como UT1 (ver docstring).
        t = ts.ut1(utc.year, utc.month, utc.day, utc.hour, utc.minute, seconds)
        site = wgs84.latlon(c["lat"], c["lon"], elevation_m=0.0)
        observer = earth + site

        apparent = observer.at(t).observe(stars).apparent()
        alt, az, _ = apparent.altaz()
        ra_d, dec_d, _ = apparent.radec(epoch="date")
        star_rows = [
            [int(h), r(a), r(z), r(ra * 15.0), r(d)]
            for h, a, z, ra, d in zip(ids, alt.degrees, az.degrees, ra_d.hours, dec_d.degrees)
        ]

        body_rows = {}
        for name, key in BODIES.items():
            app = observer.at(t).observe(eph[key]).apparent()
            b_alt, b_az, _ = app.altaz()
            b_ra, b_dec, _ = app.radec(epoch="date")
            body_rows[name] = {
                "alt": r(b_alt.degrees), "az": r(b_az.degrees),
                "raDeg": r(b_ra.hours * 15.0), "decDeg": r(b_dec.degrees),
            }

        phase = almanac.moon_phase(eph, t).degrees
        illum = almanac.fraction_illuminated(eph, "moon", t)

        # Efecto de ignorar UT1-UTC (solo donde hay tablas IERS confiables).
        dut1_effect = None
        if 1973 <= utc.year <= 2024:
            t_utc = ts.utc(utc.year, utc.month, utc.day, utc.hour, utc.minute, seconds)
            a2, z2, _ = observer.at(t_utc).observe(stars).apparent().altaz()
            sep = angular_sep(alt.radians, az.radians, a2.radians, z2.radians)
            dut1_effect = {
                "dut1Seconds": r(float(t_utc.dut1), 4),
                "maxArcsec": r(float(np.max(sep)) * 206264.806, 3),
            }

        out_cases.append({
            **c,
            "utc": utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "utcOffsetSeconds": offset,
            "jdUt1": r(t.ut1, 8),
            "deltaTSeconds": r(float(t.delta_t), 3),
            "gastHours": r(float(t.gast), 8),
            "stars": star_rows,
            "bodies": body_rows,
            "moon": {"phaseDeg": r(phase, 4), "illuminatedFraction": r(float(illum), 5)},
            "dut1Effect": dut1_effect,
        })

    tz_edges = []
    for e in cases_doc["tzEdgeCases"]:
        utc, offset = local_to_utc(e["local"], e["tz"])
        tz_edges.append({**e, "utc": utc.strftime("%Y-%m-%dT%H:%M:%SZ"), "utcOffsetSeconds": offset})

    import skyfield

    doc = {
        "generator": "tools/reference/generate_fixtures.py",
        "reference": {
            "library": f"skyfield {skyfield.__version__}",
            "ephemeris": "JPL DE421",
            "catalog": "Hipparcos (ESA 1997), hip_main.dat, época J1991.25",
            "timescale": "builtin (sin red)",
            "python": sys.version.split()[0],
            "numpy": np.__version__,
        },
        "conventions": {
            "time": "hora civil interpretada como UT1",
            "position": "lugar aparente topocéntrico (movimiento propio, paralaje, deflexión, aberración, precesión-nutación), sin refracción",
            "starRow": ["hip", "altDeg", "azDeg", "raOfDateDeg", "decOfDateDeg"],
            "azimuth": "0=N, 90=E",
            "elevationM": 0,
        },
        "namedStars": {str(k): v for k, v in NAMED.items() if k in df.index},
        "cases": out_cases,
        "tzEdgeCases": tz_edges,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "skyfield-reference.json"
    path.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"{path.relative_to(ROOT)}: {len(out_cases)} casos x {len(ids)} estrellas, {path.stat().st_size/1e6:.2f} MB")


def angular_sep(alt1, az1, alt2, az2):
    """Separación angular (rad) entre dos direcciones horizontales."""
    s = np.sin(alt1) * np.sin(alt2) + np.cos(alt1) * np.cos(alt2) * np.cos(az1 - az2)
    return np.arccos(np.clip(s, -1.0, 1.0))


if __name__ == "__main__":
    main()
