import numpy as np
import pandas as pd
import geopandas as gpd
import shapely

SRC = "data/processed/fires_tr_2020_2026.csv"

df = pd.read_csv(SRC, parse_dates = ["acq_date"])
df = df[df["confidence"] != "l"]

df["lat_i"] = (df["latitude"] * 10).round().astype(int)
df["lon_i"] = (df["longitude"] * 10).round().astype(int)

pos = (
        df.groupby(["lat_i", "lon_i", "acq_date"])
        .agg(n_fire = ("frp", "size"), frp_max = ("frp", "max"))
        .reset_index()
)

print("positive cell-day:", len(pos))
print("cell count:", pos[["lat_i", "lon_i"]].drop_duplicates().shape[0])
print(pos.head())

tr = gpd.read_file("data/geo/turkey.json").to_crs(4326).geometry.union_all()

lat_ids = np.arange(358, 423)
lon_ids = np.arange(255, 450)
LON, LAT = np.meshgrid(lon_ids / 10, lat_ids / 10)
mask = shapely.contains_xy(tr, LON, LAT)

days = pd.date_range("2020-01-01", "2026-06-30")
cube = np.zeros((len(days), len(lat_ids), len(lon_ids)), dtype=np.uint8)
di = (pos["acq_date"] - days[0]).dt.days.to_numpy()
li = (pos["lat_i"] - 358).to_numpy()
lo = (pos["lon_i"] - 255).to_numpy()
cube[di, li, lo] = 1

print("TR içindeki hücre:", int(mask.sum()))
print("toplam hücre-gün:", int(mask.sum()) * len(days))
print("pozitif (maske içi):", int(cube[:, mask].sum()))
print("pozitif oranı:", cube[:, mask].mean())
print("maske dışında kalan pozitif:", int(cube.sum() - cube[:, mask].sum()))