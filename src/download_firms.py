"""NASA FIRMS'ten Türkiye yangın verisi indirir.

Kullanım:
    export FIRMS_MAP_KEY=xxxxxxxx
    python src/download_firms.py --source VIIRS_SNPP_SP --start 2023-01-01 --end 2023-12-31

Not: FIRMS API tek istekte en fazla 5 gün verir, bu yüzden tarih aralığı parçalanır.
Anahtar (MAP_KEY): https://firms.modaps.eosdis.nasa.gov/api/map_key/
Arşiv (_SP) kaynaklarında `type` sütunu vardır; NRT kaynaklarında yoktur.
"""
import argparse
import io
import os
import time
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
import requests

BASE = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"
TURKEY_BBOX = "25.5,35.8,44.9,42.2"  # west,south,east,north
MAX_DAYS = 5
RAW_DIR = Path(__file__).resolve().parents[1] / "data" / "raw"


def fetch_chunk(key, source, country, start, days):
    url = f"{BASE}/{key}/{source}/{TURKEY_BBOX}/{days}/{start.isoformat()}"
    r = requests.get(url, timeout=120)
    r.raise_for_status()
    if not r.text.strip() or r.text.startswith(("Invalid", "Error")):
        raise RuntimeError(f"API hatası: {r.text[:200]}")
    return pd.read_csv(io.StringIO(r.text))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--source", default="VIIRS_SNPP_SP",
                   help="MODIS_SP, VIIRS_SNPP_SP, VIIRS_NOAA20_SP, ... (arşiv) veya *_NRT")
    p.add_argument("--country", default="TUR")
    p.add_argument("--start", required=True)
    p.add_argument("--end", required=True)
    a = p.parse_args()

    key = os.environ.get("FIRMS_MAP_KEY")
    if not key:
        raise SystemExit("FIRMS_MAP_KEY ortam değişkenini ayarla.")

    cur, end = date.fromisoformat(a.start), date.fromisoformat(a.end)
    frames = []
    while cur <= end:
        days = min(MAX_DAYS, (end - cur).days + 1)
        print(f"{cur} (+{days} gün)")
        frames.append(fetch_chunk(key, a.source, a.country, cur, days))
        cur += timedelta(days=days)
        time.sleep(0.5)

    df = pd.concat(frames, ignore_index=True).drop_duplicates()
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out = RAW_DIR / f"{a.source}_{a.country}_{a.start}_{a.end}.csv"
    df.to_csv(out, index=False)
    print(f"{len(df)} satır -> {out}")


if __name__ == "__main__":
    main()
