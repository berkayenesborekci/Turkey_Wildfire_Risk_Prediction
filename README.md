# Turkey_Wildfire_Risk_Prediction

NASA FIRMS uydu yangın tespitleriyle Türkiye'de hücre-gün bazında yangın riski tahmini.

Soru: Türkiye'nin 0,1 derecelik (yaklaşık 10 km) bir hücresinde, belirli bir gün yangın tespit edilecek mi?

## Durum

- NASA FIRMS verisiyle temel (baseline) modeller ve değerlendirme tamamlandı. Sayılar `results/`, grafikler `figures/` altında.
- ERA5-Land hava verisi (`t2m`, `d2m`, `u10`, `v10`, `tp`) ve ek değişkenleri (`swvl1`, `lai_hv`, `lai_lv`, `snowc`) indirildi, Türkiye sınırına kırpıldı ve modele eklendi (modlar `era5`, `era5gecmis`, `era5ek`, `era5export`, `era5zengin`). Sonuçlar `results_*/`, grafikler `figures_*/` altında.
- Yangın geçmişinden 11 ek özellik ve model ortalaması denendi (modlar `zengin`, `era5zengin`). Şimdiye kadarki en iyi kurulum: **ERA5 + zengin yangın geçmişi + model ortalaması (RF+XGB+HGB)**, test PR-AUC %18,8.
- Nihai veri seti `data/final/` altında. Model, geriye dönük (backtest) olarak web servisine bağlandı.
- Etiket "uydu bir yangın tespit etti" demek, orman yangını olmak zorunda değil (tarım yakmaları da dahil olabilir).

## Veri

| Veri | Kaynak | Not |
|---|---|---|
| Yangın tespitleri | NASA FIRMS, VIIRS_SNPP_SP, 2020-2026 Haziran | Yalnızca `type=0` (bitki örtüsü yangını). Düşük güvenli (`confidence = l`) tespitler modelde atılır. |
| Türkiye ve il sınırları | `data/geo/turkey.json`, `data/geo/tr.json` | 81 il |
| Hava | ERA5-Land (Copernicus CDS), günde bir kez 12:00 UTC | `t2m`, `d2m`, `u10`, `v10`, `tp`. Repoda yok, `src/dwn_era5.py` ile indirilir. |
| Ek ERA5 değişkenleri | ERA5-Land (Copernicus CDS), günde bir kez 12:00 UTC | `swvl1` (toprak nemi), `lai_hv`, `lai_lv` (yaprak alan indeksi), `snowc` (kar). Repoda yok, `src/dwn_era5_ek.py` ile indirilir. |

Izgara: Türkiye içinde 8.107 hücre, 2.373 gün, 19.237.911 hücre-gün. Yangınlı hücre-gün oranı %0,381 (veri çok dengesiz).

## Klasör yapısı

```
data/raw         FIRMS'ten inen yıllık ham CSV'ler
data/processed   fires_type0_*.csv (tüm tespitler), fires_tr_2020_2026.csv (Türkiye'ye kırpılmış)
data/geo         Türkiye ve il sınırları
data/final       nihai veri seti (olay tablosu, hücre listesi, hücre-gün tablosu, VERI_KARTI.md)
data/era5*       ERA5 ham ve kırpılmış veri (git'te yok)
src/             veri indirme, kırpma, analiz ve model kodu
results/         NASA-only sayısal sonuçlar (csv, json)
figures/         NASA-only grafikler
results_<mod>/   diğer modların sonuçları (nasa, era5, era5gecmis, era5ek, era5zengin, zengin, era5export, veriseti)
figures_<mod>/   diğer modların grafikleri
web-services/    web arayüzü (backend ve frontend)
```

## Kurulum

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

API anahtarları kişiseldir, repoya konmaz:
- NASA FIRMS: `export FIRMS_MAP_KEY=...` (https://firms.modaps.eosdis.nasa.gov/api/map_key/)
- Copernicus CDS (ERA5 için): `~/.cdsapirc` dosyası

## Çalıştırma

```bash
python src/build_dataset.py --source VIIRS_SNPP_SP --start-year 2020 --end-year 2026
python src/clip_to_tr.py data/geo/turkey.json
python src/eda.py
python src/hucre_il.py
python src/train.py
```

| Script | Ne yapar |
|---|---|
| `download_firms.py`, `build_dataset.py` | FIRMS'ten yıllık veri indirir, `type=0` olanları birleştirir |
| `clip_to_tr.py` | Tespitleri Türkiye sınırına göre kırpar |
| `dwn_era5.py`, `clip_era5_tr.py` | ERA5-Land indirir ve Türkiye sınırına kırpar |
| `dwn_era5_ek.py`, `clip_era5_ek_tr.py` | Ek ERA5 değişkenlerini (`swvl1`, `lai_hv`, `lai_lv`, `snowc`) indirir ve Türkiye sınırına kırpar |
| `eda.py`, `explore.py`, `make_cells.py` | Keşif analizi, kırpma kontrolü, hücre sayıları |
| `hucre_il.py` | Her hücreyi bir ile ve bölgeye atar, ERA5 kapsamını kontrol eder |
| `build_final_dataset.py` | Nihai olay tablosunu (`data/final/fires_tr_final.csv`) üretir |
| `train.py` | Özellikler, bölme, modeller, ayar, değerlendirme ve grafikler |

`train.py` modları (`python src/train.py <mod> [bootstrap_tekrari]`, sonuçlar `results_<mod>/` altına yazılır, `nasa` modu `results/` üzerine yazar):

| Mod | İçerik |
|---|---|
| `nasa` | Yalnızca yangın geçmişi (11 özellik) |
| `era5` | Yangın geçmişi + ERA5 (bugün ve geçmiş) |
| `era5gecmis` | Yangın geçmişi + yalnızca geçmiş ERA5 |
| `era5ek` | `era5` + toprak nemi, LAI ve kar (25 özellik) |
| `era5export` | `era5zengin` özellikleriyle RF+XGB+HGB ortalamasını web servisi için dışa aktarır (`backend/model`) |
| `veriseti` | Nihai hücre-gün tablosu (`data/final/cell_day_features.parquet`) |
| `zengin` | `nasa` + 11 ek yangın geçmişi özelliği (22 özellik) ve model ortalaması |
| `era5zengin` | `era5` + 11 ek yangın geçmişi özelliği (32 özellik) ve model ortalaması |

`train.py` uzun sürer (16 model denemesi ve zaman bazlı çapraz doğrulama). `zengin` ve `era5zengin` yaklaşık 12 dakika sürdü.

## Yöntem

- **Etiket:** hücre ve gün başına yangın var (1) ya da yok (0).
- **Bölme (zamana göre):** train 2020-2023, validation 2024, test 2025-2026 Haziran. Ayar yalnızca validation'da yapılır, test'e bir kez bakılır.
- **Özellikler (NASA-only, 11):** `son1`, `son7`, `son30` (hücrede geçmiş yangın sayısı), `komsu7` (komşu hücreler), `son_yangindan_gun`, `iklim_hucre_ay` (hücrenin o aydaki geçmiş sıklığı), `ay`, `doy_sin`, `doy_cos`, `enlem`, `boylam`. Tahmin edilen günün kendisi hiçbir özelliğe girmez.
- **ERA5 özellikleri:** `era5`, `era5gecmis` ve `era5ek` modlarında hava değişkenleri (bugün ve geçmiş) 11 yangın özelliğine eklenir. `era5ek` modunda toprak nemi, LAI ve kar dahil toplam 25 özellik olur. `zengin` modlarında 11 ek yangın geçmişi özelliği daha eklenir (`son3`, `son14`, `son60`, `son365`, `komsu3_30`, `komsu5_7`, `komsu5_30`, `gecen_yil_hafta`, `son7_tespit`, `son7_frp_max`, `son30_frp_max`), hepsi yalnızca geçmiş günlerden hesaplanır.
- **Modeller:** Lojistik Regresyon, Random Forest, XGBoost, HistGradientBoosting. Alt sınır olarak basit kurallar (rastgele, dün yangın var mıydı, son 7 gün, hücre-ay iklimi).
- **Metrikler:** Yangın oranı çok düşük olduğu için accuracy kullanılmaz. Ana metrik PR-AUC. Ayrıca ROC-AUC, Precision, Recall, F1, Recall@top%, Brier, kalibrasyon, bootstrap güven aralığı, zaman bazlı çapraz doğrulama, bölge ve il bazlı bakış.

## Sonuçlar (test: 2025 - 2026 Haziran, yalnızca NASA FIRMS)

| Model | PR-AUC | Recall@top5% |
|---|---|---|
| Rastgele | %0,28 | %4,7 |
| Son 7 gün kuralı | %9,18 | %40,4 |
| Lojistik Regresyon | %14,74 | %57,2 |
| **Random Forest** | **%16,60** | **%64,0** |
| XGBoost | %16,00 | %63,8 |
| HistGradientBoosting | %15,50 | %63,6 |

- Random Forest en iyi model, ama XGBoost ve HistGradientBoosting'ten farkı küçük (0,6 ile 1,1 puan).
- Zaman bazlı çapraz doğrulamada (2022-2025) Random Forest ortalama PR-AUC %17,3 (std 2,2).
- Her gün en riskli 100 hücreye (hücrelerin %1,2'si) bakılırsa o günkü yangınların yaklaşık %39'u içinde.
- Tüm tablolar ve grafikler: `results/`, `figures/`.

## Sonuçlar: ERA5 ile (test: 2025 - 2026 Haziran)

Test PR-AUC (%). Rastgele %0,28. Ayrıntı ve tüm metrikler: `rapor.md` Ek D, F ve I.

| Model | NASA-only | ERA5 | ERA5 + ek değişkenler (toprak nemi, LAI, kar) |
|---|---|---|---|
| Lojistik Regresyon | 14,74 | 16,16 | 16,18 |
| Random Forest | 16,60 | **17,88** | 17,82 |
| XGBoost | 16,00 | 17,27 | 17,50 |
| HistGradientBoosting | 15,50 | 16,92 | 16,94 |

- ERA5 (bugünün havası) yaklaşık +1,3 puan getirdi. Yalnızca geçmiş havayla kazanç +0,16. Toprak nemi, LAI ve kar belirgin kazanç getirmedi.
- **Şimdiye kadarki en iyi kurulum:** ERA5 + zengin yangın geçmişi özellikleri + model ortalaması (RF+XGB+HGB). Test PR-AUC %18,8, ROC-AUC %92,7, precision %26,7, recall %27,9. En riskli %5 hücre-günde yangınların %67,5'i, her gün en riskli 100 hücrede %40,5'i içinde. Zaman bazlı çapraz doğrulama %19,6.
- Önceki en iyi (Random Forest + ERA5): precision %26,6, recall %26,8, en riskli %5'te %65,9, günlük 100 hücrede %39,9. Kazanç yaklaşık +0,9 puan.
- Model ve özellik tarafındaki kazançlar küçük. Etiket tarla yakmalarını da içerebilir, büyük beklenen kazanç etiketi ve veriyi netleştirmekten gelir (`rapor.md` Ek E ve I).

## Web servisi

`web-services/` altında yangın noktalarını ve modelin geriye dönük risk tahminini harita üzerinde gösteren bir arayüz var. Model dosyaları `python src/train.py era5export` ile üretilir.

```bash
cd web-services/frontend && npm install && npm run build
cd web-services/backend && npm install && npm start
```

Arayüz `http://localhost:3000` adresinde açılır (backend derlenmiş `frontend/dist` klasörünü sunar). Geliştirme sırasında `frontend` içinde `npm run dev` de kullanılabilir. Backend testleri: `cd web-services/backend && npm test`.

Backend `FIRMS_MAP_KEY` ister (`web-services/backend/.env.example`).

## Sıradaki adımlar

1. Arazi örtüsü verisiyle (ESA CCI / Copernicus C3S land cover ya da arkadaşın verisi) etiketi orman yangınına daraltmayı değerlendir.
2. Web servisinin arayüzünü tarayıcıda dene, canlı sürüm için karar ver.
3. Hocanın beklentisine göre sonraki adımı seç.

## Nihai veri seti

`data/final/` altında projenin tek ve nihai veri seti var (ayrıntılı açıklama: [data/final/VERI_KARTI.md](data/final/VERI_KARTI.md)):

| Dosya | İçerik | Boyut |
|---|---|---|
| `fires_tr_final.csv` | 172.302 yangın tespiti + 9 ERA5 değişkeni + il ve bölge | 30 MB |
| `hucreler.csv` | 8.107 hücre (koordinat, il, bölge) | 0,5 MB |
| `cell_day_features.parquet` | Modelin eğitildiği hücre-gün tablosu (19,2 milyon satır, 25 özellik + etiket), GitHub'da yok | 759 MB |

Hücre-gün tablosunu üretmek için: `python src/train.py veriseti`.
