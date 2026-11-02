# Nihai veri seti: Turkey_Wildfire_Risk_Prediction

Bu klasör, projenin ham ve ara dosyalarını tek bir yerde toplayan nihai veri setidir. Model bu veriyle eğitilip test edildi.

| Dosya | İçerik | Satır | Boyut | GitHub |
|---|---|---|---|---|
| `fires_tr_final.csv` | **Olay tablosu**: her satır bir uydu yangın tespiti, ERA5 değişkenleri eklenmiş | 172.302 | 30 MB | Girer |
| `cell_day_features.parquet` | **Hücre-gün tablosu**: modelin eğitildiği tablo, her satır bir hücre ve bir gün | 19.237.911 | 759 MB | Girmez (`.gitignore`) |
| `hucreler.csv` | Hücre sözlüğü: `hucre_id`, koordinat, il, bölge | 8.107 | 0,5 MB | Girer |

## Kaynaklar
- **Yangın tespitleri:** NASA FIRMS, VIIRS_SNPP_SP (arşiv), 2020-01-02 ile 2026-06-30, yalnızca `type=0` (bitki örtüsü yangını), Türkiye sınırına kırpılmış.
- **Hava ve yakıt:** Copernicus ERA5-Land saatlik veri, günde bir kez 12:00 UTC, 0,1 derece. Türkiye sınırları: `data/geo/turkey.json` (ülke) ve `data/geo/tr.json` (81 il).
- Atıf: NASA FIRMS (LANCE) ve "Contains modified Copernicus Climate Change Service information" ifadelerinin kullanılması gerekir.

## Olay tablosu (`fires_tr_final.csv`, 30 sütun)
| Sütun | Anlam |
|---|---|
| `latitude`, `longitude`, `bright_ti4`, `bright_ti5`, `scan`, `track`, `acq_date`, `acq_time`, `satellite`, `instrument`, `confidence`, `version`, `frp`, `daynight`, `type` | NASA FIRMS'in orijinal sütunları, değiştirilmedi. `confidence`: `l` düşük, `n` normal, `h` yüksek. `frp`: yangın radyatif gücü (MW). |
| `hucre_id` | Hücre numarası (`hucreler.csv` ile eşleşir). Boş olabilir, aşağıya bak. |
| `il`, `bolge` | Yangın noktasının bulunduğu il (`tr.json` sınırına göre) ve 7 coğrafi bölge. |
| `sicaklik_c` | 2 m sıcaklık (°C). |
| `bagil_nem` | Bağıl nem (%), sıcaklık ve çiy noktasından hesaplandı. |
| `vpd` | Buhar basıncı açığı (kPa), havanın kuruluğu. |
| `ruzgar_hizi` | 10 m rüzgâr hızı (m/s). |
| `yagis_mm` | O günün 00:00'ından 12:00 UTC'ye kadar biriken yağış (mm). |
| `toprak_nemi` | Toprak nemi, ilk katman (m3/m3). |
| `lai_yuksek`, `lai_alcak` | Yüksek ve alçak bitki yaprak alan indeksi (m2/m2). |
| `kar_orani` | Kar örtüsü (%). |
| `era5_dolduruldu` | ERA5'te o noktada veri yoksa (deniz maskesi) en yakın dolu hücrenin değeri kullanıldı. Doğruysa 2.492 satır (%1,45). |
| `modelde_kullanildi` | `confidence != l` ise doğru. 155.772 satır. |
| `bolum` | Zaman bölmesi: `egitim` (2020-2023), `dogrulama` (2024), `test` (2025-2026 Haziran), `atildi` (2020-01-30 öncesi, geçmiş penceresi eksik). |

Not: `hucre_id` boş olan 4.957 satırda yangın noktası Türkiye sınırı içinde ama en yakın 0,1 derecelik hücre merkezi sınır dışında. Bu satırların ERA5 değerleri kendi hücrelerinden alındı, ama hücre-gün tablosunda karşılıkları yok.

## Hücre-gün tablosu (`cell_day_features.parquet`, 29 sütun)
Her satır bir hücre (8.107) ve bir gün (2.373, 2020-01-01 ile 2026-06-30). 40 satır grubu halinde, zstd sıkıştırmalı. Boş değer yok.

| Sütun | Anlam |
|---|---|
| `tarih`, `hucre_id` | Anahtar. |
| `yangin` | Etiket. Hücrede o gün `confidence != l` olan en az bir tespit varsa 1, yoksa 0. Aynı hücre ve gündeki tekrarlar tek sayıldı. Toplam 73.201 pozitif, oran %0,381. |
| `bolum` | 0 eğitim, 1 doğrulama, 2 test, 3 ilk 30 gün (kullanılmadı). |
| `son1`, `son7`, `son30` | Hücrede önceki 1, 7 ve 30 günde yangın sayısı (tahmin günü dahil değil). |
| `komsu7` | Çevre 8 hücrede önceki 7 günde yangın sayısı (3x3 toplam, hücrenin kendisi dahil). |
| `son_yangindan_gun` | Son yangından bu yana geçen gün (en çok 365). |
| `iklim_hucre_ay` | Hücrenin o aydaki geçmiş yangın sıklığı. Yalnızca 2020-2023'ten hesaplandı, bu yıllardaki satırlar için o yılın kendisi hariç. |
| `ay`, `doy_sin`, `doy_cos` | Takvim bilgisi. |
| `enlem`, `boylam` | Hücre merkezi. |
| `sicaklik_c`, `bagil_nem`, `vpd`, `ruzgar_hizi`, `yagis_mm` | O günün 12:00 UTC hava değerleri (olay tablosundakiyle aynı). |
| `yagis_7g`, `yagis_30g` | Önceki 7 ve 30 günün yağış toplamı (mm, tahmin günü dahil değil). |
| `sicaklik_max_7g`, `nem_min_7g` | Önceki 7 günün en yüksek sıcaklığı ve en düşük nemi. |
| `son_yagistan_gun` | Önceki günlerde 1 mm ve üzeri son yağıştan bu yana geçen gün (en çok 365). |
| `toprak_nemi`, `lai_yuksek`, `lai_alcak`, `kar_orani` | Yavaş değişen yakıt ve kar göstergeleri (olay tablosundakiyle aynı). |

Bölümlere göre yangın oranı: eğitim %0,388, doğrulama %0,517, test %0,282.

## Dikkat edilecekler
- **Hava, aynı günün gerçekleşen değeri.** Uygulamada bir hava tahminine karşılık gelir. Bugünün 12:00 UTC değeri, bazı uydu geçişlerinden sonra olduğu için hafif bir "ileriye bakma" etkisi taşıyabilir. Yalnızca geçmiş hava özellikleri (`yagis_7g`, `yagis_30g`, `sicaklik_max_7g`, `nem_min_7g`, `son_yagistan_gun`) bu riski taşımaz.
- **Etiket uydu tespiti**, orman yangını olmak zorunda değil. Tarla yakmaları da dahil olabilir.
- **69 hücrede ERA5-Land verisi yok** (kıyı hücreleri). Hücre-gün tablosunda bu hücreler, en yakın dolu hücrenin değerleriyle doldurulmuştur.
- **`iklim_hucre_ay` özelliği** 2020-2023 yıllarından hesaplandı. 2024 ve sonrası için bu dört yılın tamamı kullanıldı.
- Zaman bölmesine uymak gerekir: eğitim, ayar ve test için `bolum` sütunu kullanılmalı. Rastgele bölme yapma.

## Yeniden üretme
```bash
python src/build_dataset.py --source VIIRS_SNPP_SP --start-year 2020 --end-year 2026
python src/clip_to_tr.py data/geo/turkey.json
python src/dwn_era5.py && python src/clip_era5_tr.py
python src/dwn_era5_ek.py && python src/clip_era5_ek_tr.py
python src/hucre_il.py
python src/build_final_dataset.py
python src/train.py veriseti
```
`train.py veriseti` hücre-gün tablosunu üretir. Modellerin kullandığı özellikleri üreten kod ile aynıdır, böylece tablo ve modeller arasında fark olmaz.

## Okuma örnekleri
```python
import pandas as pd
olay = pd.read_csv("data/final/fires_tr_final.csv", parse_dates=["acq_date"])
panel = pd.read_parquet("data/final/cell_day_features.parquet")
egitim = panel[panel.bolum == 0]
```
