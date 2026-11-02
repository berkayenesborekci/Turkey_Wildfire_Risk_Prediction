import os
import geopandas as gpd
import matplotlib.pyplot as plt
import pandas as pd

os.makedirs("figures", exist_ok=True)

df = pd.read_csv("data/processed/fires_tr_2020_2026.csv", parse_dates=["acq_date"])
tr = gpd.read_file("data/geo/turkey.json")
iller = gpd.read_file("data/geo/tr.json")

d = df[df["confidence"] != "l"].copy()

fig, ax = plt.subplots()
d.groupby(d.acq_date.dt.year).size().plot.bar(ax=ax)
ax.set_title("Yıllık yangın tespiti (2026: Ocak-Haziran)")
ax.set_xlabel("Yıl")
ax.set_ylabel("Tespit sayısı")
fig.savefig("figures/02_yillik.png", dpi=150, bbox_inches="tight")

fig, ax = plt.subplots()
d.groupby(d.acq_date.dt.month).size().plot.bar(ax=ax)
ax.set_title("Aylara göre toplam yangın tespiti (2020-2026)")
ax.set_xlabel("Ay")
ax.set_ylabel("Tespit sayısı")
fig.savefig("figures/03_aylik.png", dpi=150, bbox_inches="tight")

fig, ax = plt.subplots(figsize=(12, 6))
tr.boundary.plot(ax=ax, color="black", linewidth=0.6)
hb = ax.hexbin(d.longitude, d.latitude, gridsize=80, bins="log", mincnt=1, cmap="YlOrRd")
fig.colorbar(hb, ax=ax, label="Tespit sayısı (log)")
ax.set_title("Türkiye yangın yoğunluğu, 2020-2026")
ax.set_xlabel("Boylam")
ax.set_ylabel("Enlem")
fig.savefig("figures/06_yogunluk_harita.png", dpi=150, bbox_inches="tight")

pts = gpd.GeoDataFrame(d, geometry=gpd.points_from_xy(d.longitude, d.latitude), crs=4326)
j = gpd.sjoin(pts, iller[["name", "geometry"]], predicate="within")
top = j["name"].value_counts().head(15)
fig, ax = plt.subplots(figsize=(8, 6))
top.sort_values().plot.barh(ax=ax)
ax.set_title("En çok yangın tespit edilen 15 il")
ax.set_xlabel("Tespit sayısı")
fig.savefig("figures/07_il_top15.png", dpi=150, bbox_inches="tight")

print("confidence:\n", df["confidence"].value_counts())
print("gündüz/gece:\n", d["daynight"].value_counts())
print("frp özet:\n", d["frp"].describe())
print("en çok 15 il:\n", top)
print("il eşleşmeyen nokta:", len(d) - len(j))