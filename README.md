# Turkey_Wildfire_Risk_Prediction

NASA FIRMS uydu yangın tespitleri ve ERA5-Land hava verisiyle Türkiye'de hücre-gün bazında yangın riski tahmini. Soru şu: Türkiye'nin 0,1 derecelik (yaklaşık 10 km) bir hücresinde, belirli bir gün yangın tespit edilecek mi?

Etiket "uydu bir yangın tespit etti" demek. Bu her zaman orman yangını değil, tarım yakmaları da içinde olabilir. Model geriye dönük (backtest) olarak web servisine bağlı.

## Veri

| Veri | Kaynak | Not |
|---|---|---|
| Yangın tespitleri | NASA FIRMS, VIIRS_SNPP_SP, 2020-2026 Haziran | Yalnızca `type=0` (bitki örtüsü yangını). Düşük güvenli (`confidence = l`) tespitler modelde atılır. |
| Türkiye ve il sınırları | `data/geo/turkey.json`, `data/geo/tr.json` | 81 il |
| Hava | ERA5-Land (Copernicus CDS), günde bir kez 12:00 UTC | `t2m`, `d2m`, `u10`, `v10`, `tp`. İndirme: `src/dwn_era5.py` |
| Ek ERA5 değişkenleri | ERA5-Land (Copernicus CDS), günde bir kez 12:00 UTC | `swvl1` (toprak nemi), `lai_hv`, `lai_lv` (yaprak alan indeksi), `snowc` (kar). İndirme: `src/dwn_era5_ek.py` |
| Arazi örtüsü | ESA CCI Land Cover 2019, v2.1.1, 300 m (Copernicus CDS, `satellite-land-cover`) | Orman, maki/çalı, tarım ve çayır sınıflarına gruplandı. İndirme: `src/dwn_landcover.py` |

VIIRS 375 m çözünürlükle küçük yangınları MODIS'ten (1 km) daha iyi yakalıyor. S-NPP uydusu 2012'den beri veri verdiği için geçmişi uzun. Hava için ERA5-Land seçtik, çünkü 0,1 derece çözünürlüğü yangın ızgarasıyla aynı.

Izgara: Türkiye içinde 8.107 hücre, 2.373 gün, 19.237.911 hücre-gün. Yangınlı hücre-gün oranı %0,381, yani veri çok dengesiz.

## Aşamalar ve kararlar

Veriyi yıllık FIRMS dosyalarından birleştirdik, Türkiye sınırına kırptık ve 0,1 derecelik ızgaraya oturttuk. Her hücre ve gün için yangın var (1) ya da yok (0) etiketi koyduk.

Veri zamana göre bölündü: eğitim 2020-2023, doğrulama 2024, test 2025 ile 2026 Haziran. Ayarı yalnızca doğrulamada yaptık, teste bir kez baktık. Yangın oranı çok düşük olduğu için accuracy kullanmadık, ana metrik PR-AUC oldu. Alt sınır olarak basit kurallar koyduk (rastgele, dün yangın var mıydı, son 7 gün, hücre-ay iklimi) ve dört modele baktık: Lojistik Regresyon, Random Forest, XGBoost, HistGradientBoosting.

ERA5 hava değişkenlerini ekledik. Bugünün havası yaklaşık 1,3 puan kazandırdı, yalnızca geçmiş hava ise 0,16 puan. Toprak nemi, LAI ve kar belirgin kazanç getirmedi, bu yüzden bırakıldı.

Yangın geçmişinden 11 ek özellik çıkardık, hepsi yalnızca geçmiş günlerden hesaplanıyor. Bunlarla ve RF, XGB, HGB ortalamasıyla en iyi kuruluma ulaştık. LightGBM'i de denedik, dörtlü ortalamanın kazancı çok küçük kaldı ve web servisine eklemedik. Ekipte kurulan FRP (yangın şiddeti) regresyonunu kullanmadık: negatif örnek yok ve R² 0,664 değeri tespit anındaki uydu ölçümünden geliyor, bu ölçümler çıkarılınca R² 0,058 oluyor.

Son aşamada etiketi daraltmayı denedik, çünkü tespitlerin önemli kısmı tarla ve anız yakması gibi görünüyordu. Önce yalnızca büyük yangınlara baktık (en az 4 tespit ya da FRP en az 20 MW). Random Forest testte %13,5 PR-AUC aldı ve en riskli %5 hücre-günde büyük yangınların %78,9'unu yakaladı, ama test pozitiflerinin yaklaşık yarısı yine Güneydoğu'daydı. Yani büyüklük tarla yakmasını ayırmadı. Bunun üzerine ESA CCI arazi örtüsü haritasını ekledik. 2019 yılını seçtik, çünkü eğitim 2020'de başlıyor ve sonraki bir yılın haritası yanmış ormanı başka sınıfa geçirmiş olabilir. Tespitlerin %81'i tarım, %10'u orman pikselinde çıktı. Düşük güvenli olmayan tespitlerinin en az yarısı orman ya da maki pikselinde olan hücre-günleri "orman/maki yangını" saydık (3.716 hücre-gün). Bu etikette XGBoost testte %17,9 PR-AUC aldı, en riskli %5'te yangınların %74,8'i içinde. Güneydoğu'nun test pozitiflerindeki payı %1,6'ya indi. Bu model web servisinde ana riskin altında ikinci bir satır olarak gösteriliyor. Ana etiketi değiştirmedik, çünkü uydu tespiti yangının nedenini söylemiyor.

## Sonuçlar (test: 2025 - 2026 Haziran)

Test PR-AUC (%). Rastgele %0,28.

| Model | NASA-only | ERA5 | ERA5 + ek değişkenler (toprak nemi, LAI, kar) |
|---|---|---|---|
| Lojistik Regresyon | 14,74 | 16,16 | 16,18 |
| Random Forest | 16,60 | 17,88 | 17,82 |
| XGBoost | 16,00 | 17,27 | 17,50 |
| HistGradientBoosting | 15,50 | 16,92 | 16,94 |

En iyi kurulum: ERA5 + zengin yangın geçmişi + model ortalaması (RF+XGB+HGB). Test PR-AUC %18,8, ROC-AUC %92,7, precision %26,7, recall %27,9. En riskli %5 hücre-günde yangınların %67,5'i, her gün en riskli 100 hücrede %40,5'i içinde. Zaman bazlı çapraz doğrulamada %19,6. Önceki en iyi Random Forest + ERA5'e göre kazanç yaklaşık 0,9 puan.

LightGBM tek başına %16,95 aldı. RF+XGB+HGB+LGBM ortalaması %18,88, üçlü ortalama %18,80.

Kazançlar küçük. Etiket tarla yakmalarını da içerebildiği için asıl beklenen kazanç etiketi netleştirmekten gelir. Tüm tablolar `results_*/`, grafikler `figures_*/` altında.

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
| `dwn_era5_ek.py`, `clip_era5_ek_tr.py` | Ek ERA5 değişkenlerini indirir ve Türkiye sınırına kırpar |
| `eda.py`, `explore.py`, `make_cells.py` | Keşif analizi, kırpma kontrolü, hücre sayıları |
| `hucre_il.py` | Her hücreyi bir ile ve bölgeye atar, ERA5 kapsamını kontrol eder |
| `dwn_landcover.py`, `clip_landcover_tr.py` | ESA CCI arazi örtüsü haritasını indirir ve Türkiye'ye kırpar |
| `hucre_arazi.py` | Her hücrenin orman, maki, tarım ve çayır payını ve her tespitin arazi sınıfını çıkarır (`results/hucre_arazi.csv`) |
| `build_final_dataset.py` | Nihai olay tablosunu (`data/final/fires_tr_final.csv`) üretir |
| `train.py` | Özellikler, bölme, modeller, ayar, değerlendirme ve grafikler |

`train.py` modları: `python src/train.py <mod> [bootstrap_tekrari]`. Sonuçlar `results_<mod>/` altına yazılır, `nasa` modu `results/` üzerine yazar.

| Mod | İçerik |
|---|---|
| `nasa` | Yalnızca yangın geçmişi (11 özellik) |
| `era5` | Yangın geçmişi + ERA5 (bugün ve geçmiş) |
| `era5gecmis` | Yangın geçmişi + yalnızca geçmiş ERA5 |
| `era5ek` | `era5` + toprak nemi, LAI ve kar (25 özellik) |
| `zengin` | `nasa` + 11 ek yangın geçmişi özelliği (22 özellik) ve model ortalaması |
| `era5zengin` | `era5` + 11 ek yangın geçmişi özelliği (32 özellik) ve model ortalaması |
| `era5lgbm` | `era5zengin` özellikleri, modellere LightGBM eklenir |
| `era5export` | `era5zengin` özellikleriyle RF+XGB+HGB ortalamasını web servisi için dışa aktarır (`web-services/backend/model`) |
| `buyuk` | `era5zengin` özellikleri, etiket yalnızca büyük yangınlar (en az 4 tespit ya da FRP en az 20 MW) |
| `orman` | `era5zengin` + hücrenin arazi payları (36 özellik), etiket orman/maki yangını |
| `ormanexport` | `orman` modelini (XGBoost) web servisi için dışa aktarır |
| `veriseti` | Nihai hücre-gün tablosu (`data/final/cell_day_features.parquet`) |

`train.py` uzun sürer (modeller, ayar ve zaman bazlı çapraz doğrulama). `zengin` ve `era5zengin` yaklaşık 12 dakika sürdü.

## Web servisi

`web-services/` altında yangın noktalarını ve modelin geriye dönük risk tahminini harita üzerinde gösteren bir arayüz var.

```bash
cd web-services/frontend && npm install && npm run build
cd ../backend && npm install && npm start
```

Arayüz varsayılan olarak `http://localhost:3000` adresinde açılır. Backend ortam değişkenleri:

| Değişken | Varsayılan | Ne yapar |
|---|---|---|
| `PORT` | `3000` | Backend'in dinlediği port |
| `FRONTEND_DIST` | `web-services/frontend/dist` | Backend'in sunduğu derlenmiş arayüz klasörü |
| `MODEL_DIR` | `web-services/backend/model` | Model dosyalarının klasörü |
| `FIRMS_MAP_KEY` | yok | NASA FIRMS anahtarı, tanımlı değilse ilgili istek hata döner (`web-services/backend/.env.example`) |

Backend testleri `cd web-services/backend && npm test` ile çalışır. Testler `backend/model` ve derlenmiş `frontend/dist` ister. Model dosyaları `python src/train.py era5export` ile üretilir. Geliştirme sırasında `frontend` içinde `npm run dev` de kullanılabilir.

## Docker

İki servis var: `web` (arayüz ve risk API'si) ve `ml` (veri hazırlama ve eğitim). Anahtarlar kökteki `.env` dosyasından okunur, `web` servisi `web-services/.env` dosyasını da okur:

```bash
cp .env.example .env   # FIRMS_MAP_KEY
```

Web servisi:

```bash
docker compose up -d --build
```

Arayüz `http://localhost:3000` adresinde açılır, port `.env` içindeki `WEB_PORT` ile değişir. `web-services/backend/model` derleme anında varsa imaja girer. Yoksa arayüz açılır ama risk analizi 503 döner. Model yeniden üretilince `docker compose up -d --build` tekrar çalıştırılır. İmajı yeniden derlemeden modeli değiştirmek için `compose.yaml` içindeki `volumes` satırları açılabilir.

Veri hazırlama ve eğitim:

```bash
docker compose run --rm ml python src/train.py era5zengin
docker compose run --rm ml python src/train.py era5export
```

`ml` imajında yalnızca Python ortamı var. Depo kökü konteynere `/work` olarak bağlanır, böylece `data/`, `results_*/`, `figures_*/` ve `web-services/backend/model` host'ta kalır. Dosyalar `UID:GID` kullanıcısıyla yazılır (varsayılan `1000:1000`, `.env` içinden değişir). ERA5 ve arazi örtüsü verisi git'te olmadığı için ERA5 modlarından önce indirme scriptleri çalıştırılmalı. Copernicus anahtarı `.env` içindeki `CDSAPI_URL` ve `CDSAPI_KEY` ile ya da `~/.cdsapirc` bağlanarak verilir:

```bash
docker compose run --rm -v ~/.cdsapirc:/tmp/.cdsapirc:ro ml python src/dwn_era5.py
docker compose run --rm ml python src/clip_era5_tr.py
```

## Klasör yapısı

```
data/raw         FIRMS'ten inen yıllık ham CSV'ler
data/processed   fires_type0_*.csv (tüm tespitler), fires_tr_2020_2026.csv (Türkiye'ye kırpılmış)
data/geo         Türkiye ve il sınırları
data/final       nihai veri seti (olay tablosu, hücre listesi, hücre-gün tablosu, VERI_KARTI.md)
data/era5*       ERA5 ham ve kırpılmış veri (git'te yok)
data/landcover   ESA CCI arazi örtüsü, Türkiye kesiti (git'te yok)
src/             veri indirme, kırpma, analiz ve model kodu
results/         NASA-only sayısal sonuçlar (csv, json)
figures/         NASA-only grafikler
results_<mod>/   diğer modların sonuçları
figures_<mod>/   diğer modların grafikleri
web-services/    web arayüzü (backend ve frontend)
```

Nihai veri seti `data/final/` altında (ayrıntı: [data/final/VERI_KARTI.md](data/final/VERI_KARTI.md)):

| Dosya | İçerik | Boyut |
|---|---|---|
| `fires_tr_final.csv` | 172.302 yangın tespiti + 9 ERA5 değişkeni + il ve bölge | 30 MB |
| `hucreler.csv` | 8.107 hücre (koordinat, il, bölge) | 0,5 MB |
| `cell_day_features.parquet` | Hücre-gün tablosu (19,2 milyon satır, 25 özellik + etiket), GitHub'da yok | 759 MB |

Hücre-gün tablosunu üretmek için: `python src/train.py veriseti`.

## Sıradaki adımlar

1. Orman/maki modelinin çapraz doğrulaması oynak, test skoru çoğunlukla 2025 yazından geliyor. 2026 yaz verisi gelince yeniden ölçmek.
2. Arazi örtüsü yalnızca 2019 haritasından alınıyor. Yanan alanların sonraki yıllarda değişmesini hesaba katmak.
3. Web arayüzünde Türkiye dışına tıklanınca kullanıcıya bir uyarı göstermek.
