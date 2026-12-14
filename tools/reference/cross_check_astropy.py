"""Segunda opinión independiente: compara la referencia de Skyfield contra Astropy/ERFA.

Sirve para acotar la incertidumbre de la propia referencia. Usa los mismos casos
(1962-2025, donde las tablas IERS incluidas en Astropy son válidas) y las mismas
estrellas de Hipparcos, con la hora civil interpretada como UT1.

Uso: .venv-ref/bin/python tools/reference/cross_check_astropy.py   (sin red)
"""

from __future__ import annotations

import json
import warnings
from pathlib import Path

import numpy as np
import astropy.units as u
from astropy.coordinates import AltAz, EarthLocation, SkyCoord, Distance
from astropy.time import Time
from astropy.utils import iers
from skyfield.data import hipparcos

ROOT = Path(__file__).resolve().parents[2]
iers.conf.auto_download = False
warnings.simplefilter("ignore")

doc = json.loads((ROOT / "packages/astro-engine/fixtures/skyfield-reference.json").read_text())
with open(ROOT / "var/ref-data/hip_main.dat", "rb") as f:
    df = hipparcos.load_dataframe(f)

all_sep = []
rows = []
for case in doc["cases"]:
    year = int(case["utc"][:4])
    if not 1962 <= year <= 2025:
        continue
    hips = [s[0] for s in case["stars"]]
    sub = df.loc[hips]
    parallax = np.clip(sub["parallax_mas"].to_numpy(), 1e-3, None)
    coords = SkyCoord(
        ra=sub["ra_degrees"].to_numpy() * u.deg,
        dec=sub["dec_degrees"].to_numpy() * u.deg,
        pm_ra_cosdec=sub["ra_mas_per_year"].to_numpy() * u.mas / u.yr,
        pm_dec=sub["dec_mas_per_year"].to_numpy() * u.mas / u.yr,
        distance=Distance(parallax=parallax * u.mas),
        obstime=Time(1991.25, format="jyear", scale="tt"),
        frame="icrs",
    )
    t = Time(case["utc"].replace("Z", ""), format="isot", scale="ut1")
    site = EarthLocation.from_geodetic(lon=case["lon"] * u.deg, lat=case["lat"] * u.deg, height=0 * u.m)
    altaz = coords.apply_space_motion(new_obstime=t).transform_to(AltAz(obstime=t, location=site, pressure=0 * u.hPa))
    ref = SkyCoord(az=[s[2] for s in case["stars"]] * u.deg, alt=[s[1] for s in case["stars"]] * u.deg, frame=AltAz(obstime=t, location=site))
    sep = altaz.separation(ref).arcsec
    all_sep.extend(sep.tolist())
    rows.append((case["id"], float(np.max(sep)), float(np.mean(sep))))

a = np.array(all_sep)
print(f"casos={len(rows)} estrellas={a.size}")
print(f"Skyfield vs Astropy: media={a.mean():.3f}\" p95={np.percentile(a,95):.3f}\" p99={np.percentile(a,99):.3f}\" max={a.max():.3f}\"")
worst = sorted(rows, key=lambda r: -r[1])[:3]
print("peores casos:", [(i, round(m, 3)) for i, m, _ in worst])
dut = [c["dut1Effect"] for c in doc["cases"] if c["dut1Effect"]]
print(f"efecto de ignorar UT1-UTC (n={len(dut)}): max={max(d['maxArcsec'] for d in dut):.2f}\" media={np.mean([d['maxArcsec'] for d in dut]):.2f}\" |dut1| max={max(abs(d['dut1Seconds']) for d in dut):.3f} s")
