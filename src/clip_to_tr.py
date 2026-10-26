import sys
import geopandas as gpd
import pandas as pd
BOUNDARY = sys.argv[1] if len(sys.argv) > 1 else "data/geo/filename"
SRC = "data/processed/fires_type0_VIIRS_SNPP_SP_2020_2026.csv"
OUT = "data/processed/fires_tr_2020_2026.csv"

gdf = gpd.read_file(BOUNDARY)
print("CRS:", gdf.crs)
print("column:", gdf.columns.tolist())
print("row:", len(gdf))

if gdf.crs is None:
    raise SystemExit("CRS is missing; the .prj file might be missing")
gdf.to_crs(4326)

for col in ("ADMIN", "NAME", "name", "NAME_EN"):
    if col in gdf.columns:
        mask = gdf[col].astype(str).isin(["Turkey", "Türkiye", "Turkiye"])
        if mask.any():
            gdf = gdf[mask]
            print("filter column:", col, "->", len(gdf), "row")

tr = gdf.dissolve()
df = pd.read_csv(SRC)
pts = gpd.GeoDataFrame(
                        df, geometry = gpd.points_from_xy(df.longitude, df.latitude), crs = 4326
                       )
inside = gpd.sjoin(pts, tr[["geometry"]], predicate = "within", how = "inner")
inside = inside.drop(columns = ["geometry", "index_right"])
inside.to_csv(OUT, index=False)
print("before:", len(df), "after:", len(inside), "eliminated:", len(df) - len(inside))
print("saved:", OUT)
