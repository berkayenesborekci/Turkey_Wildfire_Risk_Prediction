import numpy as np
import pandas as pd
import geopandas as gpd
import shapely
import os
import sys
import glob
import json
import xarray as xr
import matplotlib.pyplot as plt
from scipy.ndimage import convolve
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.inspection import permutation_importance
from sklearn.calibration import calibration_curve
from sklearn.metrics import average_precision_score, roc_auc_score, brier_score_loss, precision_recall_curve, confusion_matrix
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier

MODE = sys.argv[1] if len(sys.argv) > 1 else "nasa"
ORMAN = MODE in ("orman", "ormanexport")
df = pd.read_csv("data/processed/fires_tr_2020_2026.csv", parse_dates = ["acq_date"])
if ORMAN:
    ta = pd.read_csv("data/landcover/tespit_arazi.csv")
    assert len(ta) == len(df)
    df["dogal"] = ta["arazi"].isin(["orman", "cali"]).to_numpy().astype(np.float32)
df = df[df["confidence"] != "l"]

#koordinalari 0.1 derecelik zgara ile yuvarlayalım
df["lat_i"] = (df["latitude"] * 10).round().astype(int)
df["lon_i"] = (df["longitude"] * 10).round().astype(int)

#aynı gün ve aynı kordinatları tek satıra indirmek için
pos = df.drop_duplicates(["lat_i", "lon_i", "acq_date"])

#TR siniri cekmek icin
lat_ids = np.arange(358,423)
lon_ids = np.arange(255,450)
tr = gpd.read_file("data/geo/turkey.json").to_crs(4326).geometry.union_all()
LON, LAT = np.meshgrid(lon_ids / 10, lat_ids / 10)
mask = shapely.contains_xy(tr, LON, LAT)

days = pd.date_range("2020-01-01", "2026-06-30")
cube = np.zeros((len(days), len(lat_ids), len(lon_ids)), dtype = np.uint8)
day = (pos["acq_date"] - days[0]).dt.days.to_numpy()
lat = (pos["lat_i"] - 358).to_numpy()
lon = (pos["lon_i"] - 255).to_numpy()
cube[day,lat, lon] = 1

#sadece tr ici hucreleri al
Y = cube[:, mask]

print("Türkiye icindeki hücre sayısı:", int(mask.sum()))
print("gün sayısı: ", len(days))
print("toplam hücre-gün:",Y.size)
print("yangınlı hücre-gün", int(Y.sum()))
print("yangın oranı", round(Y.mean() * 100, 3))
if MODE == "buyuk" or ORMAN:
    ekg = {"dogal": ("dogal", "mean")} if ORMAN else {}
    g = df.groupby(["lat_i", "lon_i", "acq_date"]).agg(adet = ("frp", "size"), frp_max = ("frp", "max"), **ekg).reset_index()
    g = g[g["dogal"] >= 0.5] if ORMAN else g[(g["adet"] >= 4) | (g["frp_max"] >= 20)]
    bcube = np.zeros_like(cube)
    bcube[(g["acq_date"] - days[0]).dt.days.to_numpy(), (g["lat_i"] - 358).to_numpy(), (g["lon_i"] - 255).to_numpy()] = 1
    YH = bcube[:, mask]
    del bcube
    print(("orman" if ORMAN else "büyük") + " yangınlı hücre-gün:", int(YH.sum()), "oran", round(YH.mean() * 100, 3))
else:
    YH = Y

T = len(days)
cs = np.zeros((T + 1, len(lat_ids), len(lon_ids)), dtype = np.int32)
np.cumsum(cube, axis = 0,dtype = np.int32, out = cs[1:])
day_idx = np.arange(T)

def end_k_day(k):
    return cs[day_idx] - cs[np.maximum(day_idx - k, 0)]

son1 = end_k_day(1)[:, mask].astype(np.float32)
son7 = end_k_day(7)[:, mask].astype(np.float32)
son30 = end_k_day(30)[:, mask].astype(np.float32)

print("son 7 şekli:", son7.shape)
print("son 7 ortalama", round(float(son7.mean()), 4))
years = days.year.to_numpy()
valid = day_idx >= 30
train_days = day_idx[(years <= 2023) & valid]
val_days = day_idx[years == 2024]
test_days = day_idx[years >= 2025]

for name, d in [("train", train_days), ("validation", val_days), ("test", test_days)]:
    print(name, "gün:", len(d), "yangın oranı:", round(Y[d].mean() * 100, 3))
BOOT = int(sys.argv[2]) if len(sys.argv) > 2 else 100
BASLIK = {"nasa": "yalnızca NASA FIRMS", "era5": "NASA FIRMS + ERA5", "era5gecmis": "NASA FIRMS + ERA5, yalnızca geçmiş hava", "era5export": "NASA FIRMS + ERA5 + zengin yangın geçmişi", "era5ek": "NASA FIRMS + ERA5 + toprak nemi, LAI, kar", "zengin": "NASA FIRMS + zengin yangın geçmişi", "era5zengin": "NASA FIRMS + ERA5 + zengin yangın geçmişi", "era5lgbm": "NASA FIRMS + ERA5 + zengin yangın geçmişi + LightGBM", "buyuk": "NASA FIRMS + ERA5 + zengin yangın geçmişi, büyük yangın etiketi", "orman": "NASA FIRMS + ERA5 + zengin yangın geçmişi + arazi örtüsü, orman/maki yangını etiketi", "ormanexport": "NASA FIRMS + ERA5 + zengin yangın geçmişi + arazi örtüsü, orman/maki yangını etiketi", "veriseti": "nihai veri seti"}[MODE]
OUT_R = "results" if MODE == "nasa" else "results_" + MODE
OUT_F = "figures" if MODE == "nasa" else "figures_" + MODE
os.makedirs(OUT_F, exist_ok = True)
os.makedirs(OUT_R, exist_ok = True)
n = Y.shape[1]
months = days.month.to_numpy()
c7 = end_k_day(7).astype(np.float32)
komsu7 = convolve(c7, np.ones((1, 3, 3)), mode = "constant")[:, mask]
del c7
dsl = np.empty((T, n), dtype = np.float32)
last = np.full(n, -400, dtype = np.int32)
for t in range(T):
    dsl[t] = np.minimum(t - last, 365)
    last = np.where(Y[t] == 1, t, last)

def climatology(tyears):
    S, N = {}, {}
    for y in tyears:
        for m in range(1, 13):
            sel = (years == y) & (months == m)
            S[y, m] = Y[sel].sum(0).astype(np.float32)
            N[y, m] = int(sel.sum())
    Stot = {m: sum(S[y, m] for y in tyears) for m in range(1, 13)}
    Ntot = {m: sum(N[y, m] for y in tyears) for m in range(1, 13)}
    out = np.empty((T, n), dtype = np.float32)
    for y in np.unique(years):
        for m in range(1, 13):
            sel = (years == y) & (months == m)
            if not sel.any():
                continue
            if y in tyears:
                out[sel] = (Stot[m] - S[y, m]) / (Ntot[m] - N[y, m])
            else:
                out[sel] = Stot[m] / Ntot[m]
    return out

iklim = climatology([2020, 2021, 2022, 2023])
doy = days.dayofyear.to_numpy()
ay = months.astype(np.float32)
doy_sin = np.sin(2 * np.pi * doy / 365.25).astype(np.float32)
doy_cos = np.cos(2 * np.pi * doy / 365.25).astype(np.float32)
lat_c = LAT[mask].astype(np.float32)
lon_c = LON[mask].astype(np.float32)
NAMES = ["son1", "son7", "son30", "komsu7", "son_yangindan_gun", "iklim_hucre_ay", "ay", "doy_sin", "doy_cos", "enlem", "boylam"]
if MODE in ("nasa", "zengin"):
    era, era_names = [], []
else:
    ds = xr.concat([xr.open_dataset(f)[["t2m", "d2m", "u10", "v10", "tp"]] for f in sorted(glob.glob("data/era5_tr/era5land_*_12utc_tr.nc"))], dim = "valid_time", coords = "minimal", compat = "override")
    ds = ds.assign_coords(valid_time = ds["valid_time"].dt.floor("D")).sel(valid_time = slice(days[0], days[-1])).sortby("latitude")
    assert ds.sizes["valid_time"] == T and np.allclose(ds["latitude"].values, lat_ids / 10) and np.allclose(ds["longitude"].values, lon_ids / 10)
    raw = {k: ds[k].values[:, mask].astype(np.float32) for k in ["t2m", "d2m", "u10", "v10", "tp"]}
    bos = np.isnan(raw["t2m"][0])
    nn = np.arange(n)
    dolu = np.flatnonzero(~bos)
    for j in np.flatnonzero(bos):
        nn[j] = dolu[np.argmin((lat_c[dolu] - lat_c[j]) ** 2 + (lon_c[dolu] - lon_c[j]) ** 2)]
    raw = {k: v[:, nn] for k, v in raw.items()}
    assert not any(np.isnan(v).any() for v in raw.values())
    print("ERA5 boş hücre en yakın dolu hücreyle dolduruldu:", int(bos.sum()), flush = True)
    tc = raw["t2m"] - 273.15
    td = raw["d2m"] - 273.15
    rh = np.clip(100 * np.exp(17.625 * td / (243.04 + td)) / np.exp(17.625 * tc / (243.04 + tc)), 0, 100)
    vpd = 0.6108 * np.exp(17.27 * tc / (tc + 237.3)) - 0.6108 * np.exp(17.27 * td / (td + 237.3))
    ws = np.sqrt(raw["u10"] ** 2 + raw["v10"] ** 2)
    pr = raw["tp"] * 1000
    csp = np.zeros((T + 1, n), dtype = np.float32)
    np.cumsum(pr, axis = 0, out = csp[1:])
    def past_sum(k):
        return csp[day_idx] - csp[np.maximum(day_idx - k, 0)]
    def past_win(a, f, k = 7):
        pad = np.concatenate([np.repeat(a[:1], k, 0), a])
        out = pad[0:T].copy()
        for j in range(1, k):
            out = f(out, pad[j:j + T])
        return out
    dsr = np.empty((T, n), dtype = np.float32)
    lastr = np.full(n, -400, dtype = np.int32)
    for t in range(T):
        dsr[t] = np.minimum(t - lastr, 365)
        lastr = np.where(pr[t] >= 1, t, lastr)
    today = [tc, rh, vpd, ws, pr]
    today_names = ["sicaklik_c", "bagil_nem", "vpd", "ruzgar_hizi", "yagis_mm"]
    past = [past_sum(7), past_sum(30), past_win(tc, np.maximum), past_win(rh, np.minimum), dsr]
    past_names = ["yagis_7g", "yagis_30g", "sicaklik_max_7g", "nem_min_7g", "son_yagistan_gun"]
    era, era_names = (today + past, today_names + past_names) if MODE in ("era5", "era5export", "era5ek", "veriseti", "era5zengin", "era5lgbm", "buyuk", "orman", "ormanexport") else (past, past_names)
    if MODE in ("era5ek", "veriseti"):
        dk = xr.concat([xr.open_dataset(f)[["swvl1", "lai_hv", "lai_lv", "snowc"]] for f in sorted(glob.glob("data/era5_ek_tr/era5land_ek_*_12utc_tr.nc"))], dim = "valid_time", coords = "minimal", compat = "override")
        dk = dk.assign_coords(valid_time = dk["valid_time"].dt.floor("D")).sel(valid_time = slice(days[0], days[-1])).sortby("latitude")
        assert dk.sizes["valid_time"] == T and np.allclose(dk["latitude"].values, lat_ids / 10) and np.allclose(dk["longitude"].values, lon_ids / 10)
        rk = {k: dk[k].values[:, mask].astype(np.float32) for k in ["swvl1", "lai_hv", "lai_lv", "snowc"]}
        bk = np.isnan(rk["swvl1"][0])
        nk = np.arange(n)
        dolu_k = np.flatnonzero(~bk)
        for j in np.flatnonzero(bk):
            nk[j] = dolu_k[np.argmin((lat_c[dolu_k] - lat_c[j]) ** 2 + (lon_c[dolu_k] - lon_c[j]) ** 2)]
        rk = {k: v[:, nk] for k, v in rk.items()}
        assert not any(np.isnan(v).any() for v in rk.values())
        print("ek değişkenlerde boş hücre en yakın dolu hücreyle dolduruldu:", int(bk.sum()), flush = True)
        era = era + [rk["swvl1"], rk["lai_hv"], rk["lai_lv"], rk["snowc"]]
        era_names = era_names + ["toprak_nemi", "lai_yuksek", "lai_alcak", "kar_orani"]
        del rk, dk
    del raw, ds
if MODE in ("zengin", "era5zengin", "era5export", "era5lgbm", "buyuk", "orman", "ormanexport"):
    gi = (df["acq_date"] - days[0]).dt.days.to_numpy()
    li = (df["lat_i"] - 358).to_numpy()
    oi = (df["lon_i"] - 255).to_numpy()
    ncube = np.zeros((T, len(lat_ids), len(lon_ids)), dtype = np.int32)
    fcube = np.zeros((T, len(lat_ids), len(lon_ids)), dtype = np.float32)
    np.add.at(ncube, (gi, li, oi), 1)
    np.maximum.at(fcube, (gi, li, oi), df["frp"].to_numpy(dtype = np.float32))
    csn = np.zeros((T + 1, len(lat_ids), len(lon_ids)), dtype = np.int32)
    np.cumsum(ncube, axis = 0, dtype = np.int32, out = csn[1:])
    def sum_n(k):
        return csn[day_idx] - csn[np.maximum(day_idx - k, 0)]
    def roll_max(a, k):
        pad = np.concatenate([np.zeros((k, a.shape[1]), dtype = a.dtype), a])
        out = pad[0:T].copy()
        for j in range(1, k):
            out = np.maximum(out, pad[j:j + T])
        return out
    fm = fcube[:, mask]
    gy = np.where((day_idx >= 372)[:, None], (cs[np.maximum(day_idx - 357, 0)] - cs[np.maximum(day_idx - 372, 0)])[:, mask], 0).astype(np.float32)
    zengin = [end_k_day(3)[:, mask].astype(np.float32), end_k_day(14)[:, mask].astype(np.float32), end_k_day(60)[:, mask].astype(np.float32), end_k_day(365)[:, mask].astype(np.float32),
        convolve(end_k_day(30).astype(np.float32), np.ones((1, 3, 3)), mode = "constant")[:, mask],
        convolve(end_k_day(7).astype(np.float32), np.ones((1, 5, 5)), mode = "constant")[:, mask],
        convolve(end_k_day(30).astype(np.float32), np.ones((1, 5, 5)), mode = "constant")[:, mask],
        gy, sum_n(7)[:, mask].astype(np.float32), roll_max(fm, 7), roll_max(fm, 30)]
    era = era + zengin
    era_names = era_names + ["son3", "son14", "son60", "son365", "komsu3_30", "komsu5_7", "komsu5_30", "gecen_yil_hafta", "son7_tespit", "son7_frp_max", "son30_frp_max"]
    del ncube, fcube, csn, fm, gy
stat = []
if ORMAN:
    ha = pd.read_csv("results/hucre_arazi.csv")
    mr, mc = np.nonzero(mask)
    assert len(ha) == n and (ha["lat_i"].to_numpy() == lat_ids[mr]).all() and (ha["lon_i"].to_numpy() == lon_ids[mc]).all()
    stat = [ha[k].to_numpy(dtype = np.float32) for k in ["orman_oran", "cali_oran", "tarim_oran", "cayir_oran"]]
    era_names = era_names + ["orman_oran", "cali_oran", "tarim_oran", "cayir_oran"]
NAMES = NAMES + era_names
print("özellik sayısı:", len(NAMES), flush = True)
dayf = [ay, doy_sin, doy_cos]

def build(ti, ci, ik = iklim):
    cols = [a[ti, ci] for a in [son1, son7, son30, komsu7, dsl, ik]] + [a[ti] for a in dayf] + [lat_c[ci], lon_c[ci]] + [a[ti, ci] for a in era] + [a[ci] for a in stat]
    return np.column_stack(cols).astype(np.float32)

def all_rows(d):
    return np.repeat(d, n), np.tile(np.arange(n), len(d))

if MODE == "veriseti":
    import pyarrow as pa
    import pyarrow.parquet as pq
    os.makedirs("data/final", exist_ok = True)
    bolum = np.where(day_idx < 30, 3, np.where(years <= 2023, 0, np.where(years == 2024, 1, 2))).astype(np.uint8)
    sema = pa.schema([("tarih", pa.date32()), ("hucre_id", pa.int32()), ("yangin", pa.uint8()), ("bolum", pa.uint8())] + [(k, pa.float32()) for k in NAMES])
    gunler = days.values.astype("datetime64[D]")
    with pq.ParquetWriter("data/final/cell_day_features.parquet", sema, compression = "zstd") as w:
        for a in range(0, T, 60):
            d = day_idx[a:a + 60]
            ti, ci = all_rows(d)
            X = build(ti, ci)
            cols = {"tarih": pa.array(gunler[ti], type = pa.date32()), "hucre_id": pa.array(ci.astype(np.int32)), "yangin": pa.array(Y[ti, ci]), "bolum": pa.array(bolum[ti])}
            for j, k in enumerate(NAMES):
                cols[k] = pa.array(X[:, j])
            w.write_table(pa.table(cols, schema = sema))
            print("yazıldı:", str(days[d[-1]].date()), flush = True)
    sys.exit(0)

rng = np.random.default_rng(42)
NEG = 0.05
keep = (YH[train_days] == 1) | (rng.random((len(train_days), n)) < NEG)
r, c = np.nonzero(keep)
ti_tr, ci_tr = train_days[r], c
X_tr = build(ti_tr, ci_tr)
y_tr = YH[ti_tr, ci_tr]
w_tr = np.where(y_tr == 1, 1.0, 1.0 / NEG)
ti_va, ci_va = all_rows(val_days)
X_va = build(ti_va, ci_va)
y_va = YH[ti_va, ci_va]
ti_te, ci_te = all_rows(test_days)
X_te = build(ti_te, ci_te)
y_te = YH[ti_te, ci_te]
print("train:", X_tr.shape, "pozitif", int(y_tr.sum()), flush = True)
print("validation:", X_va.shape, "pozitif", int(y_va.sum()), flush = True)
print("test:", X_te.shape, "pozitif", int(y_te.sum()), flush = True)

specs = {
    "Lojistik Regresyon": (lambda p: make_pipeline(StandardScaler(), LogisticRegression(C = p["C"], max_iter = 500)),
        [{"C": c_} for c_ in [0.01, 0.1, 1, 10]]),
    "Random Forest": (lambda p: RandomForestClassifier(n_estimators = 150, max_depth = p["d"], min_samples_leaf = p["l"], n_jobs = -1, random_state = 42),
        [{"d": d_, "l": l_} for d_ in [8, 14] for l_ in [50, 200]]),
    "XGBoost": (lambda p: XGBClassifier(n_estimators = 300, max_depth = p["d"], learning_rate = p["lr"], subsample = 0.8, colsample_bytree = 0.8, tree_method = "hist", n_jobs = 10, random_state = 42),
        [{"d": d_, "lr": lr_} for d_ in [4, 6] for lr_ in [0.05, 0.1]]),
    "HistGradientBoosting": (lambda p: HistGradientBoostingClassifier(max_iter = 200, learning_rate = p["lr"], max_leaf_nodes = p["ml"], random_state = 42),
        [{"lr": lr_, "ml": ml_} for lr_ in [0.05, 0.1] for ml_ in [15, 31]]),
}
if MODE == "era5lgbm":
    specs["LightGBM"] = (lambda p: LGBMClassifier(n_estimators = 300, num_leaves = p["nl"], learning_rate = p["lr"], subsample = 0.8, subsample_freq = 1, colsample_bytree = 0.8, n_jobs = 10, random_state = 42, verbose = -1),
        [{"nl": nl_, "lr": lr_} for nl_ in [31, 63] for lr_ in [0.05, 0.1]])

def fit_model(name, model, X, y, w):
    if name == "Lojistik Regresyon":
        model.fit(X, y, logisticregression__sample_weight = w)
    else:
        model.fit(X, y, sample_weight = w)
    return model

best, best_params, tuning = {}, {}, []
for name, (make, grid) in specs.items():
    top = -1
    for p in grid:
        model = fit_model(name, make(p), X_tr, y_tr, w_tr)
        ap = average_precision_score(y_va, model.predict_proba(X_va)[:, 1])
        tuning.append({"model": name, "parametre": json.dumps(p), "validation PR-AUC %": round(ap * 100, 3)})
        print(name, p, "validation PR-AUC %", round(ap * 100, 3), flush = True)
        if ap > top:
            top, best[name], best_params[name] = ap, model, p
pd.DataFrame(tuning).to_csv(OUT_R + "/ayar.csv", index = False)
json.dump(best_params, open(OUT_R + "/en_iyi_ayarlar.json", "w"), ensure_ascii = False, indent = 2)

col = {k: i for i, k in enumerate(NAMES)}
scorers = {
    "Rastgele": lambda X: np.full(len(X), y_tr.mean()),
    "Dün yangın var mıydı": lambda X: X[:, col["son1"]],
    "Son 7 gün yangın sayısı": lambda X: X[:, col["son7"]],
    "Hücre-ay iklimi": lambda X: X[:, col["iklim_hucre_ay"]],
}
for name, m in best.items():
    scorers[name] = (lambda mm: lambda X: mm.predict_proba(X)[:, 1])(m)
prob = ["Lojistik Regresyon", "Random Forest", "XGBoost", "HistGradientBoosting"]
if MODE in ("zengin", "era5zengin", "era5export", "era5lgbm", "buyuk", "orman", "ormanexport"):
    scorers["Ortalama (RF+XGB+HGB)"] = lambda X: np.mean([best[k].predict_proba(X)[:, 1] for k in ("Random Forest", "XGBoost", "HistGradientBoosting")], axis = 0)
    prob.append("Ortalama (RF+XGB+HGB)")
if MODE == "era5lgbm":
    scorers["Ortalama (RF+XGB+HGB+LGBM)"] = lambda X: np.mean([best[k].predict_proba(X)[:, 1] for k in ("Random Forest", "XGBoost", "HistGradientBoosting", "LightGBM")], axis = 0)
    prob += ["LightGBM", "Ortalama (RF+XGB+HGB+LGBM)"]
S_va = {k: f(X_va) for k, f in scorers.items()}
S_te = {k: f(X_te) for k, f in scorers.items()}
jit = rng.random(len(y_te)) * 1e-9
SJ = {k: v.astype(np.float64) + jit for k, v in S_te.items()}

def best_thr(y, s):
    p, rc, th = precision_recall_curve(y, s)
    f = 2 * p[:-1] * rc[:-1] / np.maximum(p[:-1] + rc[:-1], 1e-12)
    return th[np.argmax(f)]

def topk(y, s, frac):
    k = int(len(y) * frac)
    top = np.argpartition(-s, k)[:k]
    return y[top].sum() / y.sum()

rows = []
for k in scorers:
    thr = best_thr(y_va, S_va[k])
    pred = S_te[k] >= thr
    tn, fp, fn, tp = confusion_matrix(y_te, pred).ravel()
    rows.append({
        "model": k,
        "PR-AUC %": average_precision_score(y_te, S_te[k]) * 100,
        "ROC-AUC %": roc_auc_score(y_te, S_te[k]) * 100,
        "Precision %": tp / max(tp + fp, 1) * 100,
        "Recall %": tp / (tp + fn) * 100,
        "F1 %": 2 * tp / (2 * tp + fp + fn) * 100,
        "Recall@top1% %": topk(y_te, SJ[k], 0.01) * 100,
        "Recall@top5% %": topk(y_te, SJ[k], 0.05) * 100,
        "Brier": brier_score_loss(y_te, S_te[k]) if k in prob else np.nan,
        "esik": thr, "TP": tp, "FP": fp, "FN": fn, "TN": tn,
    })
tab = pd.DataFrame(rows).set_index("model").round(3)
tab.to_csv(OUT_R + "/sonuclar.csv")
print(tab.drop(columns = ["TP", "FP", "FN", "TN", "esik"]).to_string(), flush = True)
print(tab[["TP", "FP", "FN", "TN", "esik"]].to_string(), flush = True)
if MODE == "buyuk" or ORMAN:
    yeni = X_te[:, col["son1"]] == 0
    yb = []
    for k in scorers:
        yb.append({"model": k, "PR-AUC %": tab.loc[k, "PR-AUC %"], "rastgeleye göre kat": tab.loc[k, "PR-AUC %"] / (y_te.mean() * 100),
            "yeni başlayan PR-AUC %": average_precision_score(y_te[yeni], S_te[k][yeni]) * 100, "yeni başlayan kat": average_precision_score(y_te[yeni], S_te[k][yeni]) / y_te[yeni].mean()})
    yb = pd.DataFrame(yb).set_index("model").round(3)
    yb.to_csv(OUT_R + "/yeni_baslayan.csv")
    print("test yangın oranı %", round(y_te.mean() * 100, 3), "yeni başlayan yangın oranı %", round(y_te[yeni].mean() * 100, 3), "yeni başlayan pozitif", int(y_te[yeni].sum()), "/", int(y_te.sum()), flush = True)
    print(yb.to_string(), flush = True)
    if ORMAN:
        bolge_of = pd.read_csv("results/hucre_il.csv")["bolge"].to_numpy()
        print("test pozitiflerinin bölge payı %", flush = True)
        print((pd.Series(bolge_of[ci_te[y_te == 1]]).value_counts(normalize = True) * 100).round(3).to_string(), flush = True)

nv, nt = len(val_days), len(test_days)
Ste = {k: v.reshape(nt, n) for k, v in S_te.items()}
Sva = {k: v.reshape(nv, n) for k, v in S_va.items()}
Yte = y_te.reshape(nt, n)
Yva = y_va.reshape(nv, n)
il_of = pd.read_csv("results/hucre_il.csv")["il"].to_numpy()
satir = []
for il_ad in np.unique(il_of):
    cm = il_of == il_ad
    if Yte[:, cm].sum() >= 30:
        d = {"il": il_ad, "hücre": int(cm.sum()), "test yangın": int(Yte[:, cm].sum()), "yangın oranı %": Yte[:, cm].mean() * 100}
        for k in ["Son 7 gün yangın sayısı", "Lojistik Regresyon", "Random Forest", "XGBoost", "HistGradientBoosting"]:
            d[k] = average_precision_score(Yte[:, cm].ravel(), Ste[k][:, cm].ravel()) * 100
        satir.append(d)
pd.DataFrame(satir).set_index("il").round(3).to_csv(OUT_R + "/il_prauc.csv")
if MODE in ("era5export", "ormanexport"):
    import gzip
    hi = pd.read_csv("results/hucre_il.csv")
    mdir = "web-services/backend/model"
    os.makedirs(mdir, exist_ok = True)
    sfx, ek, ad = ("_orman", "XGBoost", "XGBoost, NASA FIRMS + ERA5 + zengin yangın geçmişi + arazi örtüsü, orman/maki yangını etiketi, ") if ORMAN else ("", "Ortalama (RF+XGB+HGB)", "Ortalama (RF+XGB+HGB), NASA FIRMS + ERA5 + zengin yangın geçmişi, ")
    pq = np.quantile(S_va[ek], np.linspace(0, 1, 1001))
    with gzip.open(mdir + "/olasilik" + sfx + ".f32.gz", "wb") as f:
        f.write(np.round(Ste[ek], 6).astype("<f4").tobytes())
    with gzip.open(mdir + "/gercek" + sfx + ".u8.gz", "wb") as f:
        f.write(Yte.astype(np.uint8).tobytes())
    meta = {"model": ad + str(len(NAMES)) + " özellik"}
    if not ORMAN:
        meta["parametreler"] = best_params
        meta["donem"] = "geriye dönük (backtest): " + str(days[test_days[0]].date()) + " ile " + str(days[test_days[-1]].date())
    meta["tarihler"] = [str(days[t].date()) for t in test_days]
    meta["hucre_sayisi"] = int(n)
    if not ORMAN:
        meta.update({"lat_i": hi["lat_i"].tolist(), "lon_i": hi["lon_i"].tolist(), "il": hi["il"].tolist(), "bolge": hi["bolge"].tolist()})
    meta["dogrulama_yuzdelik"] = [float(x) for x in pq]
    meta["test_pr_auc"] = float(tab.loc[ek, "PR-AUC %"])
    meta["test_recall_top5"] = float(tab.loc[ek, "Recall@top5% %"])
    meta["yangin_orani"] = float(Yte.mean())
    if ORMAN:
        ha = pd.read_csv("results/hucre_arazi.csv")
        meta["arazi"] = {k: ha[k + "_oran"].tolist() for k in ["orman", "cali", "tarim", "cayir"]}
    json.dump(meta, open(mdir + "/meta" + sfx + ".json", "w"), ensure_ascii = False)
    print("dışa aktarıldı:", mdir, flush = True)
    sys.exit(0)
te_years, te_months = years[test_days], months[test_days]
per = []
for k in scorers:
    per.append({"model": k, "2024 (validation)": average_precision_score(Yva.ravel(), Sva[k].ravel()) * 100,
        "2025 (test)": average_precision_score(Yte[te_years == 2025].ravel(), Ste[k][te_years == 2025].ravel()) * 100,
        "2026 Ocak-Haziran (test)": average_precision_score(Yte[te_years == 2026].ravel(), Ste[k][te_years == 2026].ravel()) * 100})
pd.DataFrame(per).set_index("model").round(3).to_csv(OUT_R + "/donem_prauc.csv")
mon = {}
for k in scorers:
    mon[k] = {}
    for m in range(1, 13):
        sel = te_months == m
        if sel.any() and Yte[sel].sum() > 0:
            mon[k][m] = average_precision_score(Yte[sel].ravel(), Ste[k][sel].ravel()) * 100
pd.DataFrame(mon).round(3).to_csv(OUT_R + "/aylik_prauc.csv")

boot = {k: [] for k in scorers}
for b in range(BOOT):
    w = np.repeat(np.bincount(rng.integers(0, nt, nt), minlength = nt), n).astype(np.float64)
    boot["Rastgele"].append((w * y_te).sum() / w.sum() * 100)
    for k in scorers:
        if k != "Rastgele":
            boot[k].append(average_precision_score(y_te, S_te[k], sample_weight = w) * 100)
ci = pd.DataFrame({k: {"alt %5": np.percentile(v, 5), "ortalama": np.mean(v), "ust %95": np.percentile(v, 95)} for k, v in boot.items()}).T.round(3)
ci.to_csv(OUT_R + "/guven_araligi.csv")
print(ci.to_string(), flush = True)
pairs = [("Random Forest", "XGBoost"), ("Random Forest", "HistGradientBoosting"), ("Random Forest", "Lojistik Regresyon"), ("XGBoost", "HistGradientBoosting"), ("Random Forest", "Son 7 gün yangın sayısı")]
if MODE in ("zengin", "era5zengin", "era5lgbm", "buyuk", "orman", "ormanexport"):
    pairs.append(("Ortalama (RF+XGB+HGB)", "Random Forest"))
if MODE == "era5lgbm":
    pairs += [("LightGBM", "XGBoost"), ("LightGBM", "Random Forest"), ("Ortalama (RF+XGB+HGB+LGBM)", "Ortalama (RF+XGB+HGB)")]
fark = []
for a, b_ in pairs:
    d = np.array(boot[a]) - np.array(boot[b_])
    fark.append({"A": a, "B": b_, "ortalama fark (puan)": d.mean(), "alt %5": np.percentile(d, 5), "ust %95": np.percentile(d, 95), "A büyük oranı %": (d > 0).mean() * 100})
fark = pd.DataFrame(fark).round(3)
fark.to_csv(OUT_R + "/model_farki.csv", index = False)
print(fark.to_string(), flush = True)
frs = [0.001, 0.005, 0.01, 0.02, 0.05, 0.1]
ust = []
for k in scorers:
    d = {"model": k}
    for f in frs:
        rc_ = topk(y_te, SJ[k], f)
        d["Recall@top" + format(f * 100, "g") + "% %"] = rc_ * 100
        d["Lift@top" + format(f * 100, "g") + "%"] = rc_ / f
    ust.append(d)
ust = pd.DataFrame(ust).set_index("model").round(3)
ust.to_csv(OUT_R + "/ust_dilim.csv")
print(ust.to_string(), flush = True)
Sj = {k: v.reshape(nt, n) for k, v in SJ.items()}
gun = []
for k in scorers:
    for N_ in [50, 100, 500]:
        idx_ = np.argpartition(-Sj[k], N_, axis = 1)[:, :N_]
        hit = np.take_along_axis(Yte, idx_, axis = 1).sum()
        gun.append({"model": k, "N": N_, "yakalanan yangın %": hit / Yte.sum() * 100, "lift": hit / Yte.sum() / (N_ / n)})
gun = pd.DataFrame(gun).round(3)
gun.to_csv(OUT_R + "/gunluk_topN.csv", index = False)
print(gun.to_string(), flush = True)
region = {}
for b_, il in {"Marmara": ["Edirne", "Kirklareli", "Tekirdag", "Istanbul", "Kocaeli", "Sakarya", "Yalova", "Bilecik", "Bursa", "Balikesir", "Çanakkale"],
    "Ege": ["Izmir", "Aydin", "Mugla", "Manisa", "Denizli", "Usak", "Kütahya", "Afyonkarahisar"],
    "Akdeniz": ["Antalya", "Isparta", "Burdur", "Mersin", "Adana", "Hatay", "Osmaniye", "K. Maras"],
    "İç Anadolu": ["Ankara", "Konya", "Karaman", "Aksaray", "Nigde", "Nevsehir", "Kirsehir", "Kinkkale", "Kayseri", "Yozgat", "Eskisehir", "Çankiri", "Sivas"],
    "Karadeniz": ["Bolu", "Düzce", "Zinguldak", "Bartın", "Karabük", "Kastamonu", "Sinop", "Samsun", "Amasya", "Çorum", "Tokat", "Ordu", "Giresun", "Gümüshane", "Bayburt", "Trabzon", "Rize", "Artvin"],
    "Doğu Anadolu": ["Erzurum", "Erzincan", "Kars", "Ardahan", "Agri", "Iğdir", "Van", "Hakkari", "Bitlis", "Mus", "Bingöl", "Elazig", "Tunceli", "Malatya"],
    "Güneydoğu Anadolu": ["Gaziantep", "Kilis", "Adiyaman", "Sanliurfa", "Diyarbakir", "Mardin", "Batman", "Siirt", "Sirnak"]}.items():
    for i_ in il:
        region[i_] = b_
il_gdf = gpd.read_file("data/geo/tr.json").to_crs(4326)
pts = gpd.GeoDataFrame({"hid": np.arange(n)}, geometry = gpd.points_from_xy(lon_c, lat_c), crs = 4326)
eslesme = gpd.sjoin_nearest(pts, il_gdf[["name", "geometry"]], how = "left").drop_duplicates("hid").sort_values("hid")
cell_region = eslesme["name"].map(region).to_numpy()
breg = []
for rg in ["Marmara", "Ege", "Akdeniz", "İç Anadolu", "Karadeniz", "Doğu Anadolu", "Güneydoğu Anadolu"]:
    cols_ = cell_region == rg
    d = {"bölge": rg, "hücre": int(cols_.sum()), "yangın oranı %": Yte[:, cols_].mean() * 100}
    for k in ["Son 7 gün yangın sayısı", "Lojistik Regresyon", "Random Forest", "XGBoost", "HistGradientBoosting"]:
        d[k] = average_precision_score(Yte[:, cols_].ravel(), Ste[k][:, cols_].ravel()) * 100
    breg.append(d)
breg = pd.DataFrame(breg).set_index("bölge").round(3)
breg.to_csv(OUT_R + "/bolge_prauc.csv")
print(breg.to_string(), flush = True)
cv = []
for ty in [2022, 2023, 2024, 2025]:
    trn = list(range(2020, ty))
    ik = climatology(trn)
    tr_d = day_idx[np.isin(years, trn) & valid]
    te_d = day_idx[years == ty]
    kp = (YH[tr_d] == 1) | (rng.random((len(tr_d), n)) < NEG)
    r_, c_ = np.nonzero(kp)
    ti_, ci_ = tr_d[r_], c_
    Xf = build(ti_, ci_, ik)
    yf = YH[ti_, ci_]
    wf = np.where(yf == 1, 1.0, 1.0 / NEG)
    ti2, ci2 = all_rows(te_d)
    Xt = build(ti2, ci2, ik)
    yt = YH[ti2, ci2]
    sc = {"Son 7 gün yangın sayısı": Xt[:, col["son7"]], "Hücre-ay iklimi": Xt[:, col["iklim_hucre_ay"]]}
    for name, (make, grid) in specs.items():
        sc[name] = fit_model(name, make(best_params[name]), Xf, yf, wf).predict_proba(Xt)[:, 1]
    if MODE in ("zengin", "era5zengin", "era5lgbm", "buyuk", "orman", "ormanexport"):
        sc["Ortalama (RF+XGB+HGB)"] = np.mean([sc[k] for k in ("Random Forest", "XGBoost", "HistGradientBoosting")], axis = 0)
    if MODE == "era5lgbm":
        sc["Ortalama (RF+XGB+HGB+LGBM)"] = np.mean([sc[k] for k in ("Random Forest", "XGBoost", "HistGradientBoosting", "LightGBM")], axis = 0)
    jt = rng.random(len(yt)) * 1e-9
    for k, s in sc.items():
        cv.append({"test yılı": ty, "model": k, "PR-AUC %": average_precision_score(yt, s) * 100, "ROC-AUC %": roc_auc_score(yt, s) * 100,
            "Recall@top5% %": topk(yt, s.astype(np.float64) + jt, 0.05) * 100, "yangın oranı %": yt.mean() * 100})
    print("fold bitti:", ty, flush = True)
cv = pd.DataFrame(cv).round(3)
cv.to_csv(OUT_R + "/capraz_dogrulama.csv", index = False)
ozet = cv.groupby("model")[["PR-AUC %", "Recall@top5% %"]].agg(["mean", "std"]).round(3)
ozet.to_csv(OUT_R + "/capraz_ozet.csv")
print(cv.pivot(index = "model", columns = "test yılı", values = "PR-AUC %").to_string(), flush = True)
print(ozet.to_string(), flush = True)

order = list(tab.sort_values("PR-AUC %").index)
fig, ax = plt.subplots(figsize = (8, 5))
vals = [tab.loc[k, "PR-AUC %"] for k in order]
err = [[tab.loc[k, "PR-AUC %"] - ci.loc[k, "alt %5"] for k in order], [ci.loc[k, "ust %95"] - tab.loc[k, "PR-AUC %"] for k in order]]
ax.barh(order, vals, xerr = np.abs(err))
ax.set_xlabel("PR-AUC (%), test 2025-2026H1")
ax.set_title("Model karşılaştırması (" + BASLIK + ")")
fig.savefig(OUT_F + "/10_model_karsilastirma.png", dpi = 150, bbox_inches = "tight")
fig, ax = plt.subplots(figsize = (7, 5))
for k in scorers:
    if k != "Rastgele":
        p, rc, _ = precision_recall_curve(y_te, S_te[k])
        ax.plot(rc * 100, p * 100, label = k + " (" + str(round(tab.loc[k, "PR-AUC %"], 1)) + "%)")
ax.axhline(y_te.mean() * 100, color = "gray", linestyle = "--", label = "Rastgele")
ax.set_xlabel("Recall (%)")
ax.set_ylabel("Precision (%)")
ax.set_title("Precision-Recall eğrileri, test")
ax.legend(fontsize = 7)
fig.savefig(OUT_F + "/11_pr_egrileri.png", dpi = 150, bbox_inches = "tight")
fig, ax = plt.subplots(figsize = (6, 6))
for k in prob:
    fr, mp = calibration_curve(y_te, S_te[k], n_bins = 10, strategy = "quantile")
    ax.plot(mp * 100, fr * 100, marker = "o", label = k)
lim = [0.01, 100]
ax.plot(lim, lim, color = "gray", linestyle = "--")
ax.set_xscale("log")
ax.set_yscale("log")
ax.set_xlabel("Tahmin edilen olasılık (%)")
ax.set_ylabel("Gerçekleşen yangın oranı (%)")
ax.set_title("Kalibrasyon, test")
ax.legend(fontsize = 8)
fig.savefig(OUT_F + "/12_kalibrasyon.png", dpi = 150, bbox_inches = "tight")
champ = max([k for k in prob if k in best], key = lambda k: tab.loc[k, "PR-AUC %"])
sub = rng.choice(len(y_te), size = 300000, replace = False)
imp = permutation_importance(best[champ], X_te[sub], y_te[sub], scoring = "average_precision", n_repeats = 3, random_state = 42)
o = np.argsort(imp.importances_mean)
fig, ax = plt.subplots(figsize = (7, 5))
ax.barh([NAMES[i] for i in o], imp.importances_mean[o] * 100)
ax.set_xlabel("PR-AUC düşüşü (puan), permütasyon")
ax.set_title("Özellik önemi, " + champ)
fig.savefig(OUT_F + "/13_ozellik_onemi.png", dpi = 150, bbox_inches = "tight")
mdf = pd.DataFrame(mon)
fig, ax = plt.subplots(figsize = (8, 5))
for k in mdf.columns:
    if k != "Rastgele":
        ax.plot(mdf.index, mdf[k], marker = "o", label = k)
ax.set_xlabel("Ay")
ax.set_ylabel("PR-AUC (%)")
ax.set_title("Aylara göre PR-AUC, test")
ax.legend(fontsize = 7)
fig.savefig(OUT_F + "/14_aylik_prauc.png", dpi = 150, bbox_inches = "tight")
print("en iyi model:", champ, flush = True)
fig, ax = plt.subplots(figsize = (8, 5))
for k in cv["model"].unique():
    d = cv[cv["model"] == k]
    ax.plot(d["test yılı"], d["PR-AUC %"], marker = "o", label = k)
ax.set_xticks([2022, 2023, 2024, 2025])
ax.set_xlabel("Test yılı (öncesindeki tüm yıllarla eğitildi)")
ax.set_ylabel("PR-AUC (%)")
ax.set_title("Zaman bazlı çapraz doğrulama")
ax.legend(fontsize = 7)
fig.savefig(OUT_F + "/15_capraz_dogrulama.png", dpi = 150, bbox_inches = "tight")
fig, ax = plt.subplots(figsize = (8, 5))
g100 = gun[gun["N"] == 100].set_index("model")
g100 = g100.drop("Rastgele").sort_values("yakalanan yangın %")
ax.barh(g100.index, g100["yakalanan yangın %"])
ax.set_xlabel("Her gün en riskli 100 hücrede yakalanan yangın (%)")
ax.set_title("Günlük en riskli 100 hücre, test")
fig.savefig(OUT_F + "/16_gunluk_top100.png", dpi = 150, bbox_inches = "tight")
fig, ax = plt.subplots(figsize = (9, 5))
bm = breg.drop(columns = ["hücre", "yangın oranı %"])
bm.plot.bar(ax = ax)
ax.set_ylabel("PR-AUC (%)")
ax.set_xlabel("")
ax.set_title("Bölgelere göre PR-AUC, test")
ax.legend(fontsize = 7)
plt.setp(ax.get_xticklabels(), rotation = 30, ha = "right")
fig.savefig(OUT_F + "/17_bolge_prauc.png", dpi = 150, bbox_inches = "tight")
