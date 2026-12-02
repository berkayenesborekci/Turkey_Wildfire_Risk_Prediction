# Veri hazırlama ve model eğitimi (src/) için Python ortamı.
# compose.yaml depo kökünü /work'e bağlar; veri, sonuçlar ve grafikler host'ta kalır.

FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    MPLBACKEND=Agg \
    HOME=/tmp

# LightGBM ve XGBoost OpenMP (libgomp) ister.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /work
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY src/ src/

CMD ["python", "src/train.py"]
