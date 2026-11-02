import glob
import os

import geopandas as gpd
import numpy as np
import pandas as pd
import xarray as xr

os.makedirs("data/final", exist_ok = True)
lat0, lon0 = 358, 255

df = pd.read_csv("data/processed/fires_tr_2020_2026.csv", parse_dates = ["acq_date"])
df["lat_i"] = (df["latitude"] * 10).round().astype(int)
df["lon_i"] = (df["longitude"] * 10).round().astype(int)

hucre = pd.read_csv("results/hucre_il.csv")
il_bolge = hucre.drop_duplicates("il").set_index("il")["bolge"]
df = df.merge(hucre[["hid", "lat_i", "lon_i"]].rename(columns = {"hid": "hucre_id"}), on = ["lat_i", "lon_i"], how = "left")
df["hucre_id"] = df["hucre_id"].astype("Int32")

il = gpd.read_file("data/geo/tr.json").to_crs(4326)[["name", "geometry"]]
pts = gpd.GeoDataFrame({"k": np.arange(len(df))}, geometry = gpd.points_from_xy(df["longitude"], df["latitude"]), crs = 4326)
ic = gpd.sjoin(pts, il, predicate = "within", how = "left").drop_duplicates("k").sort_values("k")
df["il"] = ic["name"].to_numpy()
eksik = df["il"].isna().to_numpy()
if eksik.any():
    yakin = gpd.sjoin_nearest(pts[eksik].to_crs(32636), il.to_crs(32636), how = "left").drop_duplicates("k").sort_values("k")
    df.loc[eksik, "il"] = yakin["name"].to_numpy()
df["bolge"] = df["il"].map(il_bolge)
print("il eşleşmesi: sınır içinde", int((~eksik).sum()), "en yakın il", int(eksik.sum()), flush = True)


def yukle(desen, degiskenler):
    ds = xr.concat([xr.open_dataset(f)[degiskenler] for f in sorted(glob.glob(desen))], dim = "valid_time", coords = "minimal", compat = "override")
    return ds.assign_coords(valid_time = ds["valid_time"].dt.floor("D")).sortby("latitude")


lat32 = ((lat0 + np.arange(65)) / 10).astype(np.float32)
lon32 = ((lon0 + np.arange(195)) / 10).astype(np.float32)


def noktalar(ham, kirpik, adlar):
    gun = ham["valid_time"].to_index().get_indexer(df["acq_date"])
    li = df["lat_i"].to_numpy() - lat0
    oi = df["lon_i"].to_numpy() - lon0
    assert (gun >= 0).all() and (li >= 0).all() and (li < 65).all() and (oi >= 0).all() and (oi < 195).all()
    dolu = np.argwhere(~np.isnan(kirpik[adlar[0]].isel(valid_time = 0).values))
    out = {k: ham[k].values[gun, li, oi].astype(np.float64) for k in adlar}
    bos = np.isnan(out[adlar[0]])
    nli, noi = li.copy(), oi.copy()
    for a, b in {(x, y) for x, y in zip(li[bos], oi[bos])}:
        j = np.argmin((lat32[dolu[:, 0]] - lat32[a]) ** 2 + (lon32[dolu[:, 1]] - lon32[b]) ** 2)
        m = (li == a) & (oi == b)
        nli[m], noi[m] = dolu[j]
    for k in adlar:
        out[k][bos] = kirpik[k].values[gun[bos], nli[bos], noi[bos]]
    assert not any(np.isnan(v).any() for v in out.values())
    return out, bos


hv = ["t2m", "d2m", "u10", "v10", "tp"]
a, bos = noktalar(yukle("data/era5/era5land_*_12utc.nc", hv), yukle("data/era5_tr/era5land_*_12utc_tr.nc", hv), hv)
tc = a["t2m"] - 273.15
td = a["d2m"] - 273.15
df["sicaklik_c"] = tc
df["bagil_nem"] = np.clip(100 * np.exp(17.625 * td / (243.04 + td)) / np.exp(17.625 * tc / (243.04 + tc)), 0, 100)
df["vpd"] = 0.6108 * np.exp(17.27 * tc / (tc + 237.3)) - 0.6108 * np.exp(17.27 * td / (td + 237.3))
df["ruzgar_hizi"] = np.sqrt(a["u10"] ** 2 + a["v10"] ** 2)
df["yagis_mm"] = a["tp"] * 1000
ev = ["swvl1", "lai_hv", "lai_lv", "snowc"]
k, bos_ek = noktalar(yukle("data/era5_ek/era5land_ek_*_12utc.nc", ev), yukle("data/era5_ek_tr/era5land_ek_*_12utc_tr.nc", ev), ev)
df["toprak_nemi"] = k["swvl1"]
df["lai_yuksek"] = k["lai_hv"]
df["lai_alcak"] = k["lai_lv"]
df["kar_orani"] = k["snowc"]
df["era5_dolduruldu"] = bos | bos_ek
print("ERA5 boş hücre en yakın dolu hücreyle doldurulan satır:", int(df["era5_dolduruldu"].sum()), flush = True)

df["modelde_kullanildi"] = df["confidence"] != "l"
yil = df["acq_date"].dt.year
df["bolum"] = np.where(df["acq_date"] < "2020-01-31", "atildi", np.where(yil <= 2023, "egitim", np.where(yil == 2024, "dogrulama", "test")))
sayisal = ["sicaklik_c", "bagil_nem", "vpd", "ruzgar_hizi", "yagis_mm", "toprak_nemi", "lai_yuksek", "lai_alcak", "kar_orani"]
df[sayisal] = df[sayisal].round(4)
df = df.drop(columns = ["lat_i", "lon_i"])
df.to_csv("data/final/fires_tr_final.csv", index = False)

h = hucre.rename(columns = {"hid": "hucre_id"})
h["lat"] = h["lat_i"] / 10
h["lon"] = h["lon_i"] / 10
h[["hucre_id", "lat", "lon", "il", "bolge", "era5_var", "atama"]].to_csv("data/final/hucreler.csv", index = False)
print("yazıldı: fires_tr_final.csv", df.shape, "| hucreler.csv", h.shape, flush = True)
