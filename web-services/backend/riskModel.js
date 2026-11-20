const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MODEL_DIR = process.env.MODEL_DIR || path.join(__dirname, 'model');
const RISK_LEVELS = [
    { limit: 25, label: 'Düşük' },
    { limit: 50, label: 'Orta' },
    { limit: 75, label: 'Yüksek' },
    { limit: 101, label: 'Çok yüksek' },
];

let model = null;

function readGzip(file) {
    const buffer = zlib.gunzipSync(fs.readFileSync(path.join(MODEL_DIR, file)));
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

function loadModel() {
    if (model !== null) {
        return model;
    }

    const metaPath = path.join(MODEL_DIR, 'meta.json');
    if (!fs.existsSync(metaPath)) {
        return null;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const probabilities = new Float32Array(readGzip('olasilik.f32.gz'));
    const actual = new Uint8Array(readGzip('gercek.u8.gz'));
    const expected = meta.tarihler.length * meta.hucre_sayisi;
    if (probabilities.length !== expected || actual.length !== expected) {
        throw new Error('Model dosyalarının boyutu meta.json ile uyuşmuyor');
    }

    const cellIndex = new Map();
    meta.lat_i.forEach((latI, i) => cellIndex.set(`${latI},${meta.lon_i[i]}`, i));
    const dateIndex = new Map(meta.tarihler.map((date, i) => [date, i]));

    model = { meta, probabilities, actual, cellIndex, dateIndex };
    console.log(`Risk modeli yüklendi: ${meta.model}, ${meta.tarihler.length} gün, ${meta.hucre_sayisi} hücre`);
    return model;
}

// Doğrulama yılındaki (2024) tüm hücre-gün olasılıkları içinde bu değerin yüzdeliği (0-100).
function percentileOf(probability, quantiles) {
    let low = 0;
    let high = quantiles.length;
    while (low < high) {
        const mid = (low + high) >> 1;
        if (quantiles[mid] <= probability) {
            low = mid + 1;
        } else {
            high = mid;
        }
    }
    return Math.min(100, Math.max(0, (low - 1) / 10));
}

// Yüzdelik 0-100 risk puanına çevrilir: en riskli %1 "Çok yüksek", sonraki %4 "Yüksek",
// sonraki %15 "Orta", geri kalan %80 "Düşük".
function riskFromPercentile(percentile) {
    if (percentile < 80) return (percentile / 80) * 25;
    if (percentile < 95) return 25 + ((percentile - 80) / 15) * 25;
    if (percentile < 99) return 50 + ((percentile - 95) / 4) * 25;
    return Math.min(100, 75 + (percentile - 99) * 25);
}

function levelOf(risk) {
    return (RISK_LEVELS.find((level) => risk < level.limit) ?? RISK_LEVELS[RISK_LEVELS.length - 1]).label;
}

function modelInfo() {
    const m = loadModel();
    if (m === null) {
        return null;
    }
    const { meta } = m;
    return {
        model: meta.model,
        donem: meta.donem,
        ilkTarih: meta.tarihler[0],
        sonTarih: meta.tarihler[meta.tarihler.length - 1],
        testPrAuc: meta.test_pr_auc,
        testRecallTop5: meta.test_recall_top5,
        mod: 'geriye_donuk',
    };
}

function analyze(lat, lng, date) {
    const m = loadModel();
    if (m === null) {
        return { status: 503, body: { error: 'Model dosyaları bulunamadı (backend/model). src/train.py era5export ile üretilmeli.' } };
    }

    const { meta } = m;
    const first = meta.tarihler[0];
    const last = meta.tarihler[meta.tarihler.length - 1];
    const day = date || last;
    const dayIndex = m.dateIndex.get(day);
    if (dayIndex === undefined) {
        return { status: 400, body: { error: `Tarih ${first} ile ${last} arasında olmalıdır` } };
    }

    const cell = m.cellIndex.get(`${Math.round(lat * 10)},${Math.round(lng * 10)}`);
    if (cell === undefined) {
        return { status: 404, body: { error: 'Bu konum modelin kapsadığı Türkiye hücrelerinin dışında' } };
    }

    const offset = dayIndex * meta.hucre_sayisi;
    const probability = m.probabilities[offset + cell];
    let higher = 0;
    for (let i = 0; i < meta.hucre_sayisi; i += 1) {
        if (m.probabilities[offset + i] > probability) {
            higher += 1;
        }
    }

    const percentile = percentileOf(probability, meta.dogrulama_yuzdelik);
    const risk = riskFromPercentile(percentile);

    return {
        status: 200,
        body: {
            risk: Math.round(risk * 10) / 10,
            seviye: levelOf(risk),
            olasilik: probability,
            yuzdelik: percentile,
            siralama: { sira: higher + 1, toplam: meta.hucre_sayisi },
            tarih: day,
            hucre: { lat: meta.lat_i[cell] / 10, lng: meta.lon_i[cell] / 10 },
            il: meta.il[cell],
            bolge: meta.bolge[cell],
            gercekYangin: m.actual[offset + cell] === 1,
            model: meta.model,
            mod: 'geriye_donuk',
            aciklama: 'Geriye dönük model çıktısı: seçilen günün gerçek ERA5 verisiyle eğitilmiş modelin tahmini. Canlı tahmin değildir.',
        },
    };
}

module.exports = { analyze, modelInfo };
