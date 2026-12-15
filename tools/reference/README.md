# Reference data for the tests

The accuracy tests of `packages/astro-engine` compare the engine with values computed by an
independent implementation: [Skyfield](https://rhodesmill.org/skyfield/) with the JPL DE421
ephemeris, cross-checked with Astropy. These scripts produce those values. You only need them to
regenerate the fixtures; running the tests does not require Python.

- `cases.json`: the 48 places and moments (1905 to 2049) that are checked.
- `generate_fixtures.py`: writes the fixtures the tests read.
- `cross_check_astropy.py`: compares a sample of them with Astropy.

## Running them

The scripts use no network. They expect two files in `var/ref-data/` at the root of the repository,
which you download yourself:

- `hip_main.dat`: the Hipparcos Catalogue (VizieR, catalogue I/239). Non-commercial licence: do not
  commit it.
- `de421.bsp`: the JPL DE421 ephemeris (public domain), from JPL (https://ssd.jpl.nasa.gov/ftp/eph/planets/bsp/de421.bsp).

```bash
python3 -m venv .venv-ref
.venv-ref/bin/pip install -r tools/reference/requirements.txt
.venv-ref/bin/python tools/reference/generate_fixtures.py
```

The fixtures for the Sun, the Moon, the planets and civil time are in the repository. The fixture
with star positions derives from Hipparcos, so it is not: until you generate it, the tests that need
it are skipped on your machine. The `star-validation` job of the CI generates it on every push and
runs that comparison, so the star code is always checked there.

The docstrings of the scripts are in Spanish.
