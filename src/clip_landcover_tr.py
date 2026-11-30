import os
import numpy as np
import xarray as xr

SRC = "data/landcover/C3S-LC-L4-LCCS-Map-300m-P1Y-2019-v2.1.1.nc"
OUT = "data/landcover/cci_lc_2019_tr.nc"

ds = xr.open_dataset(SRC)
da = ds["lccs_class"].isel(time = 0, drop = True).sel(lat = slice(42.2, 35.8), lon = slice(25.5, 44.9)).astype(np.uint8).load()
out_ds = da.to_dataset(name = "lccs_class")
out_ds.to_netcdf(OUT, encoding = {"lccs_class": {"zlib": True, "complevel": 4, "dtype": "uint8"}})
print("boyut: lat", da.sizes["lat"], "lon", da.sizes["lon"], "dosya MB:", round(os.path.getsize(OUT) / 1e6, 2))
vals, cnt = np.unique(da.values, return_counts = True)
order = np.argsort(-cnt)[:10]
for i in order:
    print("sınıf", int(vals[i]), "sayı", int(cnt[i]))
