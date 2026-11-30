import os
import zipfile
import cdsapi

OUTDIR = "data/landcover"
out = f"{OUTDIR}/cci_lc_2019.zip"
os.makedirs(OUTDIR, exist_ok = True)

if os.path.exists(out):
    print("var, atlandı:", out)
else:
    c = cdsapi.Client()
    c.retrieve(
        "satellite-land-cover",
        {"variable": "all", "year": ["2019"], "version": ["v2_1_1"]},
        out,
    )
    print("indi:", out)

with zipfile.ZipFile(out) as z:
    z.extractall(OUTDIR)
    print("açıldı:", z.namelist())
