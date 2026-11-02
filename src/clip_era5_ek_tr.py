import glob
import os

import geopandas as gpd
import shapely
import xarray as xr

OUTDIR = "data/era5_ek_tr"
os.makedirs(OUTDIR, exist_ok=True)

tr = gpd.read_file("data/geo/turkey.json").to_crs(4326).geometry.union_all()

for f in sorted(glob.glob("data/era5_ek/era5land_ek_*_12utc.nc")):
    ds = xr.open_dataset(f)
    lon, lat = xr.broadcast(ds["longitude"], ds["latitude"])
    inside = shapely.contains_xy(tr, lon.transpose("latitude", "longitude").values,
                                 lat.transpose("latitude", "longitude").values)
    mask = xr.DataArray(inside, coords={"latitude": ds["latitude"], "longitude": ds["longitude"]},
                        dims=("latitude", "longitude"))
    out_ds = ds.where(mask)
    enc = {v: {"zlib": True, "complevel": 4} for v in out_ds.data_vars}
    out = f.replace("data/era5_ek/", f"{OUTDIR}/").replace("_12utc.nc", "_12utc_tr.nc")
    out_ds.to_netcdf(out, encoding=enc)
    ilk = list(out_ds.data_vars)[0]
    valid = int(out_ds[ilk].isel(valid_time=0).notnull().sum())
    print(os.path.basename(out), list(out_ds.data_vars), "gün:", ds.sizes["valid_time"], "TR içi dolu hücre:", valid)
