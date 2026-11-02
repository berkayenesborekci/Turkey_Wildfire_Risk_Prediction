import numpy as np
import pandas as pd
import geopandas as gpd
import shapely
import xarray as xr

bolgeler = {"Marmara": ["Edirne", "Kirklareli", "Tekirdag", "Istanbul", "Kocaeli", "Sakarya", "Yalova", "Bilecik", "Bursa", "Balikesir", "Çanakkale"],
    "Ege": ["Izmir", "Aydin", "Mugla", "Manisa", "Denizli", "Usak", "Kütahya", "Afyonkarahisar"],
    "Akdeniz": ["Antalya", "Isparta", "Burdur", "Mersin", "Adana", "Hatay", "Osmaniye", "K. Maras"],
    "İç Anadolu": ["Ankara", "Konya", "Karaman", "Aksaray", "Nigde", "Nevsehir", "Kirsehir", "Kinkkale", "Kayseri", "Yozgat", "Eskisehir", "Çankiri", "Sivas"],
    "Karadeniz": ["Bolu", "Düzce", "Zinguldak", "Bartın", "Karabük", "Kastamonu", "Sinop", "Samsun", "Amasya", "Çorum", "Tokat", "Ordu", "Giresun", "Gümüshane", "Bayburt", "Trabzon", "Rize", "Artvin"],
    "Doğu Anadolu": ["Erzurum", "Erzincan", "Kars", "Ardahan", "Agri", "Iğdir", "Van", "Hakkari", "Bitlis", "Mus", "Bingöl", "Elazig", "Tunceli", "Malatya"],
    "Güneydoğu Anadolu": ["Gaziantep", "Kilis", "Adiyaman", "Sanliurfa", "Diyarbakir", "Mardin", "Batman", "Siirt", "Sirnak"]}
bolge_of = {i: b for b, l in bolgeler.items() for i in l}

tr = gpd.read_file("data/geo/turkey.json").to_crs(4326).geometry.union_all()
il = gpd.read_file("data/geo/tr.json").to_crs(4326)
lat_ids = np.arange(358, 423)
lon_ids = np.arange(255, 450)
LON, LAT = np.meshgrid(lon_ids / 10, lat_ids / 10)
LI, OI = np.meshgrid(lon_ids, lat_ids)
mask = shapely.contains_xy(tr, LON, LAT)
h = gpd.GeoDataFrame({"hid": np.arange(int(mask.sum())), "lat_i": OI[mask], "lon_i": LI[mask]},
    geometry = gpd.points_from_xy(LON[mask], LAT[mask]), crs = 4326)
icinde = gpd.sjoin(h, il[["name", "geometry"]], predicate = "within", how = "left").drop_duplicates("hid").sort_values("hid")
h["il"] = icinde["name"].to_numpy()
h["atama"] = np.where(h["il"].notna(), "il sınırı içinde", "en yakın il")
eksik = h["il"].isna().to_numpy()
if eksik.any():
    h_m, il_m = h[eksik].to_crs(32636), il.to_crs(32636)
    yakin = gpd.sjoin_nearest(h_m, il_m[["name", "geometry"]], how = "left").drop_duplicates("hid").sort_values("hid")
    h.loc[eksik, "il"] = yakin["name"].to_numpy()
h["bolge"] = h["il"].map(bolge_of)
print("hücre:", len(h), "il sınırı içinde:", int((~eksik).sum()), "en yakın ile atanan:", int(eksik.sum()), "il sayısı:", h["il"].nunique())

ds = xr.open_dataset("data/era5_tr/era5land_2020_12utc_tr.nc")
ok = ds["t2m"].isel(valid_time = 0).notnull().values
la, lo = np.meshgrid(ds["latitude"].values, ds["longitude"].values, indexing = "ij")
era = set(zip(np.round(la[ok] * 10).astype(int), np.round(lo[ok] * 10).astype(int)))
h["era5_var"] = [(a, b) in era for a, b in zip(h["lat_i"], h["lon_i"])]

df = pd.read_csv("data/processed/fires_tr_2020_2026.csv", parse_dates = ["acq_date"])
df = df[df["confidence"] != "l"]
df["lat_i"] = (df["latitude"] * 10).round().astype(int)
df["lon_i"] = (df["longitude"] * 10).round().astype(int)
pos = df.drop_duplicates(["lat_i", "lon_i", "acq_date"]).merge(h[["lat_i", "lon_i", "hid", "il"]], on = ["lat_i", "lon_i"])
pos["donem"] = np.where(pos["acq_date"].dt.year <= 2023, "train", np.where(pos["acq_date"].dt.year == 2024, "validation", "test"))
gun = {"train": 1431, "validation": 366, "test": 546}
ozet = h.groupby("il").agg(bolge = ("bolge", "first"), hucre = ("hid", "size"), era5_olmayan_hucre = ("era5_var", lambda x: int((~x).sum())))
for d, g in gun.items():
    sayi = pos[pos["donem"] == d].groupby("il").size()
    ozet["yangin_" + d] = sayi.reindex(ozet.index).fillna(0).astype(int)
    ozet["oran_" + d + " %"] = (ozet["yangin_" + d] / (ozet["hucre"] * g) * 100).round(3)
ozet["yangin_toplam"] = ozet[["yangin_train", "yangin_validation", "yangin_test"]].sum(axis = 1)
ozet = ozet.sort_values("yangin_toplam", ascending = False)
h.drop(columns = "geometry").to_csv("results/hucre_il.csv", index = False)
ozet.to_csv("results/il_ozet.csv")
print(ozet.head(15).to_string())
print("test döneminde 30 ve üzeri yangını olan il:", int((ozet["yangin_test"] >= 30).sum()), "/ 81")
print("test döneminde hiç yangını olmayan il:", int((ozet["yangin_test"] == 0).sum()))
yok = h[~h["era5_var"]]
print("ERA5-Land verisi olmayan hücre:", len(yok), "bu hücrelerdeki yangınlı hücre-gün:", int(pos["hid"].isin(yok["hid"]).sum()), "toplam:", len(pos))
print(yok.groupby("il").size().sort_values(ascending = False).head(10).to_string())
print(h.groupby("atama").size().to_string())
print("eksik gün kontrolü:")
for y in range(2020, 2027):
    d = xr.open_dataset(f"data/era5_tr/era5land_{y}_12utc_tr.nc")["valid_time"].values
    bek = pd.date_range(f"{y}-01-01", f"{y}-09-30" if y == 2026 else f"{y}-12-31")
    print(y, len(d), len(bek), "eksik:", len(set(bek) - set(pd.to_datetime(d).normalize())))
