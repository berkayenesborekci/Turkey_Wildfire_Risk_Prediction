import os
import cdsapi

VARS = [
    "2m_temperature",
    "2m_dewpoint_temperature",
    "10m_u_component_of_wind",
    "10m_v_component_of_wind",
    "total_precipitation",
]

AREA = [42.2, 25.5, 35.8, 44.9]
OUTDIR = "data/era5"

c = cdsapi.Client()
os.makedirs(OUTDIR, exist_ok=True)

for year in range(2020, 2027):
    out = f"{OUTDIR}/era5land_{year}_12utc.nc"
    if os.path.exists(out):
        print("var, atlandı:", out)
        continue
    months = range(1, 10) if year == 2026 else range(1, 13)
    c.retrieve(
        "reanalysis-era5-land",
        {
            "variable": VARS,
            "year": str(year),
            "month": [f"{m:02d}" for m in months],
            "day": [f"{d:02d}" for d in range(1, 32)],
            "time": "12:00",
            "area": AREA,
            "data_format": "netcdf",
            "download_format": "unarchived",
        },
        out,
    )
    print("indi:", out)
