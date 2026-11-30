import numpy as np
import pandas as pd
import xarray as xr

GRUP = {}
for ad, kodlar in {"orman": [50, 60, 61, 62, 70, 71, 72, 80, 81, 82, 90, 100, 160, 170],
    "cali": [120, 121, 122, 180],
    "tarim": [10, 11, 12, 20, 30, 40],
    "cayir": [110, 130, 140, 150, 151, 152, 153],
    "diger": [190, 200, 201, 202, 210, 220]}.items():
    for k in kodlar:
        GRUP[k] = ad
adlar = ["orman", "cali", "tarim", "cayir", "diger"]
lut = np.full(256, 4, dtype = np.uint8)
for k, ad in GRUP.items():
    lut[k] = adlar.index(ad)

ds = xr.open_dataset("data/landcover/cci_lc_2019_tr.nc")
lat = ds["lat"].values
lon = ds["lon"].values
sinif = lut[ds["lccs_class"].values]
print("lat sırası azalan:", bool(lat[0] > lat[-1]), "şekil:", sinif.shape)

li = np.round(lat * 10).astype(int)
oi = np.round(lon * 10).astype(int)
lmin, omin = li.min(), oi.min()
nl, no = li.max() - lmin + 1, oi.max() - omin + 1
hedef = ((li - lmin)[:, None] * no + (oi - omin)[None, :]) * 5 + sinif
sayim = np.bincount(hedef.ravel(), minlength = nl * no * 5).reshape(nl, no, 5)

h = pd.read_csv("results/hucre_il.csv")
ic = sayim[h["lat_i"].to_numpy() - lmin, h["lon_i"].to_numpy() - omin].astype(float)
toplam = ic.sum(axis = 1)
assert (toplam > 0).all()
oran = ic / toplam[:, None]
for j, ad in enumerate(adlar):
    h[ad + "_oran"] = oran[:, j]
cikti = h[["hid", "lat_i", "lon_i"] + [a + "_oran" for a in adlar]]
cikti.to_csv("results/hucre_arazi.csv", index = False)

df = pd.read_csv("data/processed/fires_tr_2020_2026.csv")
la = df["latitude"].to_numpy()
lo = df["longitude"].to_numpy()
adim_la = (lat[0] - lat[-1]) / (len(lat) - 1)
adim_lo = (lon[-1] - lon[0]) / (len(lon) - 1)
ia = np.round((lat[0] - la) / adim_la).astype(int)
ib = np.round((lo - lon[0]) / adim_lo).astype(int)
icerde = (ia >= 0) & (ia < len(lat)) & (ib >= 0) & (ib < len(lon))
kod = np.full(len(df), 4, dtype = np.uint8)
kod[icerde] = sinif[ia[icerde], ib[icerde]]
t = pd.DataFrame({"arazi": np.array(adlar)[kod]})
t.to_csv("data/landcover/tespit_arazi.csv", index = False)
print("CCI dışında kalan tespit:", int((~icerde).sum()))

assert len(h) == 8107 and (h["hid"].to_numpy() == np.arange(8107)).all()
assert np.allclose(h[["orman_oran", "cali_oran", "tarim_oran", "cayir_oran", "diger_oran"]].sum(axis = 1), 1, atol = 1e-6)
assert len(t) == len(df) and t["arazi"].isin(["orman", "cali", "tarim", "cayir", "diger"]).all()
print("bölgelere göre ortalama oran:")
print(h.groupby("bolge")[["orman_oran", "tarim_oran"]].mean().round(3).to_string())
print("tespit arazi dağılımı (%):")
print((t["arazi"].value_counts(normalize = True) * 100).round(2).to_string())
bolge_tespit = df.assign(arazi = t["arazi"], lat_i = (df["latitude"] * 10).round().astype(int), lon_i = (df["longitude"] * 10).round().astype(int)).merge(h[["lat_i", "lon_i", "bolge"]], on = ["lat_i", "lon_i"], how = "left")
print("bölge ve tespit arazi dağılımı (%):")
print((pd.crosstab(bolge_tespit["bolge"], bolge_tespit["arazi"], normalize = "index") * 100).round(1).to_string())
