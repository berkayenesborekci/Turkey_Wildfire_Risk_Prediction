"""FIRMS verisini `type` alanına göre sınıflandırır ve ayrı dosyalara böler.

FIRMS `type` kodları (arşiv / SP verisi):
    0 = presumed vegetation fire  (bitki örtüsü yangını)
    1 = active volcano            (aktif volkan)
    2 = other static land source  (sabit kara kaynağı: sanayi, gaz flare vb.)
    3 = offshore                  (deniz üstü)

Kullanım:
    python src/classify_by_type.py data/raw/VIIRS_SNPP_SP_TUR_2023-01-01_2023-12-31.csv
"""
import sys
from pathlib import Path

import pandas as pd

TYPE_NAMES = {
    0: "vegetation_fire",
    1: "active_volcano",
    2: "other_static_land",
    3: "offshore",
}
OUT_DIR = Path(__file__).resolve().parents[1] / "data" / "processed"


def main(path):
    df = pd.read_csv(path)
    if "type" not in df.columns:
        raise SystemExit("Bu dosyada 'type' sütunu yok. NRT değil, *_SP (arşiv) kaynağını indir.")

    df["type_name"] = df["type"].map(TYPE_NAMES).fillna("unknown")
    print(df["type_name"].value_counts())

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stem = Path(path).stem
    df.to_csv(OUT_DIR / f"{stem}_classified.csv", index=False)
    for name, g in df.groupby("type_name"):
        g.to_csv(OUT_DIR / f"{stem}_{name}.csv", index=False)
    print(f"Kaydedildi: {OUT_DIR}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
