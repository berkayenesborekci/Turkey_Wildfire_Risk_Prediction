const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

function startServer(port, env = {}) {
    const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: String(port), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    const ready = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('sunucu 10 sn içinde açılmadı')), 10000);
        child.stdout.on('data', (d) => d.toString().includes('Sunucu aktif') && (clearTimeout(timer), resolve()));
        child.on('exit', (code) => (clearTimeout(timer), reject(new Error(`sunucu kapandı: ${code}`))));
    });
    return { child, ready };
}

test('ana sayfa derlenmiş React uygulamasını sunar', async (t) => {
    const s = startServer(3917);
    t.after(() => s.child.kill());
    await s.ready;
    const html = await (await fetch('http://localhost:3917/')).text();
    assert.ok(html.includes('<div id="root"></div>'));
});

test('yazım hatalı eski rota kaldırıldı', async (t) => {
    const s = startServer(3918);
    t.after(() => s.child.kill());
    await s.ready;
    assert.strictEqual((await fetch('http://localhost:3918/apin/yanginlar')).status, 404);
});

test('derlenmiş arayüz yoksa kısa Türkçe uyarı döner', async (t) => {
    const s = startServer(3919, { FRONTEND_DIST: path.join(__dirname, 'olmayan_dist') });
    t.after(() => s.child.kill());
    await s.ready;
    const r = await fetch('http://localhost:3919/');
    const body = await r.text();
    assert.strictEqual(r.status, 503);
    assert.ok(body.includes('npm run build'));
    assert.ok(!body.includes('ENOENT'));
});
