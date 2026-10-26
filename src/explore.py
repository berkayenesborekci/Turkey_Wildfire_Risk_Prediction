import geopandas as gpd, pandas as pd
import matplotlib.pyplot as plt

tr = gpd.read_file("data/geo/turkey.json")
old = pd.read_csv("data/processed/fires_type0_VIIRS_SNPP_SP_2020_2026.csv")
new = pd.read_csv("data/processed/fires_tr_2020_2026.csv")
out = old.merge(new[["latitude", "longitude", "acq_date", "acq_time"]], how = "left", on = ["latitude", "longitude", "acq_date", "acq_time"], indicator = True)
out = out[out["_merge"] == "left_only"]

ax = tr.plot(color="none", edgecolor="black", figsize=(12, 6))
ax.scatter(new.longitude, new.latitude, s=0.2, c="green", label="TR içi")
ax.scatter(out.longitude, out.latitude, s=0.2, c="red", label="elenen")
ax.legend(); plt.savefig("data/clip_check.png", dpi=150)
