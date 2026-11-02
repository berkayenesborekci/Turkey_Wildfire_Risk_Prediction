# Turkey_Wildfire_Risk_Prediction

NASA FIRMS uydu yangın tespitleriyle Türkiye'de hücre-gün bazında yangın riski tahmini.

Soru: Türkiye'nin 0,1 derecelik (yaklaşık 10 km) bir hücresinde, belirli bir gün yangın tespit edilecek mi?

## Durum

- NASA FIRMS verisiyle temel (baseline) modeller ve değerlendirme tamamlandı. Sayılar `results/`, grafikler `figures/` altında.
- ERA5-Land hava verisi indirildi ve Türkiye sınırına kırpıldı, ama **henüz modelde kullanılmıyor**. Aşağıdaki sonuçlar yalnızca yangın geçmişine dayanıyor.
- Etiket "uydu bir yangın tespit etti" demek, orman yangını olmak zorunda değil (tarım yakmaları da dahil olabilir).

## Veri

| Veri | Kaynak | Not |
|---|---|---|
| Yangın tespitleri | NASA FIRMS, VIIRS_SNPP_SP, 2020-2026 Haziran | Yalnızca `type=0` (bitki örtüsü yangını). Düşük güvenli (`confidence = l`) tespitler modelde atılır. |
| Türkiye ve il sınırları | `data/geo/turkey.json`, `data/geo/tr.json` | 81 il |
| Hava | ERA5-Land (Copernicus CDS), günde bir kez 12:00 UTC | `t2m`, `d2m`, `u10`, `v10`, `tp`. Repoda yok, `src/dwn_era5.py` ile indirilir. |

Izgara: Türkiye içinde 8.107 hücre, 2.373 gün, 19.237.911 hücre-gün. Yangınlı hücre-gün oranı %0,381 (veri çok dengesiz).

## Klasör yapısı

```
data/raw         FIRMS'ten inen yıllık ham CSV'ler
data/processed   fires_type0_*.csv (tüm tespitler), fires_tr_2020_2026.csv (Türkiye'ye kırpılmış)
data/geo         Türkiye ve il sınırları
src/             veri indirme, kırpma, analiz ve model kodu
results/         sayısal sonuçlar (csv, json)
figures/         grafikler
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
| `eda.py`, `explore.py`, `make_cells.py` | Keşif analizi, kırpma kontrolü, hücre sayıları |
| `hucre_il.py` | Her hücreyi bir ile ve bölgeye atar, ERA5 kapsamını kontrol eder |
| `train.py` | Özellikler, bölme, modeller, ayar, değerlendirme ve grafikler |

`train.py` uzun sürer (16 model denemesi ve zaman bazlı çapraz doğrulama).

## Yöntem

- **Etiket:** hücre ve gün başına yangın var (1) ya da yok (0).
- **Bölme (zamana göre):** train 2020-2023, validation 2024, test 2025-2026 Haziran. Ayar yalnızca validation'da yapılır, test'e bir kez bakılır.
- **Özellikler (11):** `son1`, `son7`, `son30` (hücrede geçmiş yangın sayısı), `komsu7` (komşu hücreler), `son_yangindan_gun`, `iklim_hucre_ay` (hücrenin o aydaki geçmiş sıklığı), `ay`, `doy_sin`, `doy_cos`, `enlem`, `boylam`. Tahmin edilen günün kendisi hiçbir özelliğe girmez.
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

## Web servisi

`web-services/` altında yangın noktalarını harita üzerinde gösteren bir arayüz var.

```bash
cd web-services/backend && npm install && node server.js
cd web-services/frontend && npm install && npm run dev
```

Backend `FIRMS_MAP_KEY` ister (`web-services/backend/.env.example`).

## Sıradaki adımlar

1. ERA5 değişkenlerini modele ekle, aynı testlerle kazancı ölç.
2. İl bazlı model başarısı.
3. Etiketi orman yangınına daraltmayı değerlendir.

## Nihai veri seti

`data/final/` altında projenin tek ve nihai veri seti var (ayrıntılı açıklama: [data/final/VERI_KARTI.md](data/final/VERI_KARTI.md)):

| Dosya | İçerik | Boyut |
|---|---|---|
| `fires_tr_final.csv` | 172.302 yangın tespiti + 9 ERA5 değişkeni + il ve bölge | 30 MB |
| `hucreler.csv` | 8.107 hücre (koordinat, il, bölge) | 0,5 MB |
| `cell_day_features.parquet` | Modelin eğitildiği hücre-gün tablosu (19,2 milyon satır, 25 özellik + etiket), GitHub'da yok | 759 MB |

Hücre-gün tablosunu üretmek için: `python src/train.py veriseti`.
