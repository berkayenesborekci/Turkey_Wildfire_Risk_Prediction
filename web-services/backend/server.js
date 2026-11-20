const express = require('express');
const axios = require('axios');
const csv = require('csv-parser');
const { Readable } = require('stream');
const path = require('path');
const fs = require('fs');
const { analyze, modelInfo } = require('./riskModel');

const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
        if (match && process.env[match[1]] === undefined) {
            process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
        }
    }
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const MAP_KEY = process.env.FIRMS_MAP_KEY;
const TURKEY_BOUNDS = {
    west: 25.6,
    south: 35.8,
    east: 44.8,
    north: 42.2,
};
const DEFAULT_FIRE_BBOX = [TURKEY_BOUNDS.west, TURKEY_BOUNDS.south, TURKEY_BOUNDS.east, TURKEY_BOUNDS.north].join(',');

function clampBboxToTurkey(coordinates) {
    const [west, south, east, north] = coordinates;
    const clampedWest = Math.max(TURKEY_BOUNDS.west, Math.min(west, TURKEY_BOUNDS.east));
    const clampedSouth = Math.max(TURKEY_BOUNDS.south, Math.min(south, TURKEY_BOUNDS.north));
    const clampedEast = Math.max(TURKEY_BOUNDS.west, Math.min(east, TURKEY_BOUNDS.east));
    const clampedNorth = Math.max(TURKEY_BOUNDS.south, Math.min(north, TURKEY_BOUNDS.north));

    if (clampedWest >= clampedEast || clampedSouth >= clampedNorth) {
        throw new Error('bbox Türkiye sınırları içinde olmalıdır');
    }

    return [clampedWest, clampedSouth, clampedEast, clampedNorth];
}

function isInsideTurkey(latitude, longitude) {
    return (
        latitude >= TURKEY_BOUNDS.south &&
        latitude <= TURKEY_BOUNDS.north &&
        longitude >= TURKEY_BOUNDS.west &&
        longitude <= TURKEY_BOUNDS.east
    );
}

const DIST = process.env.FRONTEND_DIST || path.join(__dirname, '..', 'frontend', 'dist');

app.use(express.static(DIST));
app.use(express.json());

app.get('/', (req, res) => {
    const index = path.join(DIST, 'index.html');
    if (!fs.existsSync(index)) {
        return res.status(503).type('text').send('Arayüz derlenmemiş: önce web-services/frontend içinde npm run build çalıştırın.');
    }
    res.sendFile(index);
});

const getYanginlar = async (req, res) => {
    if (!MAP_KEY) {
        return res.status(500).json({ error: 'FIRMS_MAP_KEY ortam değişkeni tanımlı değil' });
    }

    let bbox = DEFAULT_FIRE_BBOX;
    if (req.query.bbox !== undefined) {
        if (typeof req.query.bbox !== 'string') {
            return res.status(400).json({ error: 'bbox dört koordinattan oluşmalıdır' });
        }

        const rawCoordinates = req.query.bbox.split(',');
        const coordinates = rawCoordinates.map(Number);
        const [west, south, east, north] = coordinates;
        if (
            rawCoordinates.length !== 4 ||
            rawCoordinates.some((coordinate) => coordinate.trim() === '') ||
            !coordinates.every(Number.isFinite) ||
            west >= east || south >= north ||
            west < -180 || east > 180 ||
            south < -90 || north > 90
        ) {
            return res.status(400).json({ error: 'bbox geçerli bir koordinat kutusu olmalıdır' });
        }

        try {
            bbox = clampBboxToTurkey([west, south, east, north]).join(',');
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }

    try {
        const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${MAP_KEY}/VIIRS_SNPP_NRT/${bbox}/1`;
        console.log(`NASA FIRMS verisi çekiliyor: ${bbox}`);

        const response = await axios.get(url, { responseType: 'text' });

        const results = [];
        const stream = Readable.from(response.data);

        await new Promise((resolve, reject) => {
            stream
                .pipe(csv())
                .on('data', (data) => {
                    if (data.latitude && data.longitude) {
                        const latitude = parseFloat(data.latitude);
                        const longitude = parseFloat(data.longitude);

                        if (!isInsideTurkey(latitude, longitude)) {
                            return;
                        }

                        // CSV'deki tüm kolonları tip dönüştürmeleriyle birlikte dinamik nesneye aktarır
                        results.push({
                            ...data, // Gelen bütün orijinal kolonları otomatik ekler
                            latitude,
                            longitude,
                            bright_ti4: data.bright_ti4 ? parseFloat(data.bright_ti4) : null,
                            bright_ti5: data.bright_ti5 ? parseFloat(data.bright_ti5) : null,
                            scan: data.scan ? parseFloat(data.scan) : null,
                            track: data.track ? parseFloat(data.track) : null,
                            frp: data.frp ? parseFloat(data.frp) : 0,
                            // Önceden yazdığımız frontend (index.html) kodları bozulmasın diye lat/lng takma adlarını da koruyoruz:
                            lat: latitude,
                            lng: longitude
                        });
                    }
                })
                .on('end', resolve)
                .on('error', reject);
        });

        console.log(`Başarıyla ${results.length} veri noktası çekildi.`);
        res.json(results);

    } catch (error) {
        console.error('Veri çekme hatası:', error.message);
        res.status(500).json({ error: 'Veri alınamadı' });
    }
};

app.get('/api/model-bilgi', (req, res) => {
    try {
        const info = modelInfo();
        if (info === null) {
            return res.status(503).json({ error: 'Model dosyaları bulunamadı' });
        }
        res.json(info);
    } catch (error) {
        console.error('Model bilgisi hatası:', error.message);
        res.status(500).json({ error: 'Model bilgisi alınamadı' });
    }
});

app.post('/api/analyze', (req, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const date = typeof req.body?.date === 'string' ? req.body.date : undefined;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return res.status(400).json({ error: 'lat ve lng sayı olmalıdır' });
    }

    try {
        const result = analyze(lat, lng, date);
        res.status(result.status).json(result.body);
    } catch (error) {
        console.error('Model analiz hatası:', error.message);
        res.status(500).json({ error: 'Model analizi yapılamadı' });
    }
});

app.get('/api/yanginlar', getYanginlar);

app.listen(PORT, () => {
    console.log(`Sunucu aktif: http://localhost:${PORT}`);
});
