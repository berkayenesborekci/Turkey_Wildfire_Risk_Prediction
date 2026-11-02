import os
import cdsapi

VARS = [
    "volumetric_soil_water_layer_1",
    "leaf_area_index_high_vegetation",
    "leaf_area_index_low_vegetation",
    "snow_cover",
]

AREA = [42.2, 25.5, 35.8, 44.9]
OUTDIR = "data/era5_ek"

c = cdsapi.Client()
os.makedirs(OUTDIR, exist_ok=True)

for year in range(2020, 2027):
    out = f"{OUTDIR}/era5land_ek_{year}_12utc.nc"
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
