const test = require('node:test');
const assert = require('node:assert');
const { analyze, modelInfo } = require('./riskModel');

test('model bilgisi ortalama modeli gösterir', () => {
    const info = modelInfo();
    assert.ok(info, 'backend/model yok: python src/train.py era5export çalıştırılmalı');
    assert.ok(info.model.startsWith('Ortalama (RF+XGB+HGB)'));
    assert.strictEqual(info.ilkTarih, '2025-01-01');
    assert.strictEqual(info.sonTarih, '2026-06-30');
});

test('Türkiye içindeki nokta için risk döner', () => {
    const r = analyze(37.0, 30.7, '2025-08-01');
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.risk >= 0 && r.body.risk <= 100);
    assert.ok(['Düşük', 'Orta', 'Yüksek', 'Çok yüksek'].includes(r.body.seviye));
    assert.strictEqual(r.body.siralama.toplam, 8107);
});

test('aralık dışı tarih 400 döner', () => {
    assert.strictEqual(analyze(37.0, 30.7, '2024-12-31').status, 400);
    assert.strictEqual(analyze(37.0, 30.7, '2026-07-01').status, 400);
});

test('deniz noktası 404 döner', () => {
    assert.strictEqual(analyze(34.0, 33.0, '2025-08-01').status, 404);
});

test('model dosyaları yoksa 503 döner', () => {
    const fs = require('node:fs');
    const os = require('node:os');
    const path = require('node:path');
    const bos = fs.mkdtempSync(path.join(os.tmpdir(), 'model-'));
    process.env.MODEL_DIR = bos;
    delete require.cache[require.resolve('./riskModel')];
    const fresh = require('./riskModel');
    delete process.env.MODEL_DIR;
    assert.strictEqual(fresh.modelInfo(), null);
    assert.strictEqual(fresh.analyze(37.0, 30.7, '2025-08-01').status, 503);
});
