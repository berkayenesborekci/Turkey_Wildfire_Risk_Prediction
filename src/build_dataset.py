"""2020-2026 arası FIRMS verisini yıl yıl indirir, sadece type=0 (bitki/orman yangını) tutar.

Kullanım:
    export FIRMS_MAP_KEY=xxxxxxxx
    python src/build_dataset.py --source VIIRS_SNPP_SP --start-year 2020 --end 2026

Çıktı: data/processed/fires_type0_<source>_<start>_<end>.csv (yıllık ara dosyalar data/raw/ altında)
Sanayi (type=2), deniz (type=3) ve volkan (type=1) atılır.
"""
import argparse
import os
import time
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from download_firms import MAX_DAYS, RAW_DIR, fetch_chunk

OUT_DIR = Path(__file__).resolve().parents[1] / "data" / "processed"


def fetch_range(key, source, start, end):
    frames, cur = [], start
    while cur <= end:
        days = min(MAX_DAYS, (end - cur).days + 1)
        for attempt in range(3):
            try:
                frames.append(fetch_chunk(key, source, None, cur, days))
                break
            except Exception as e:
                print(f"  tekrar ({attempt + 1}) {cur}: {e}")
                time.sleep(5)
        else:
            raise SystemExit(f"{cur} indirilemedi")
        cur += timedelta(days=days)
        time.sleep(0.3)
    return pd.concat(frames, ignore_index=True).drop_duplicates()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--source", default="VIIRS_SNPP_SP")
    p.add_argument("--start-year", type=int, default=2020)
    p.add_argument("--end-year", type=int, default=2026)
    a = p.parse_args()

    key = os.environ.get("FIRMS_MAP_KEY")
    if not key:
        raise SystemExit("FIRMS_MAP_KEY ortam değişkenini ayarla.")

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    parts = []
    for year in range(a.start_year, a.end_year + 1):
        f = RAW_DIR / f"{a.source}_{year}_type0.csv"
        if f.exists():
            df = pd.read_csv(f)
            print(f"{year}: var, atlandı ({len(df)} satır)")
        else:
            end = min(date(year, 12, 31), date.today())
            df = fetch_range(key, a.source, date(year, 1, 1), end)
            if "type" not in df.columns:
                raise SystemExit(f"{year}: 'type' sütunu yok (NRT verisi olabilir)")
            n_all = len(df)
            df = df[df["type"] == 0]
            df.to_csv(f, index=False)
            print(f"{year}: {n_all} nokta, type=0: {len(df)}")
        parts.append(df)

    full = pd.concat(parts, ignore_index=True)
    out = OUT_DIR / f"fires_type0_{a.source}_{a.start_year}_{a.end_year}.csv"
    full.to_csv(out, index=False)
    print(f"TOPLAM {len(full)} satır -> {out}")


if __name__ == "__main__":
    main()
