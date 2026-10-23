const express = require('express');
const axios = require('axios');
const csv = require('csv-parser');
const { Readable } = require('stream');
const path = require('path');
const fs = require('fs');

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
const PORT = 3000;

const MAP_KEY = process.env.FIRMS_MAP_KEY;
const DEFAULT_FIRE_BBOX = '26,35,45,42';

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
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
            west < -180 || east > 180 ||
            south < -90 || north > 90 ||
            west >= east || south >= north
        ) {
            return res.status(400).json({ error: 'bbox geçerli bir koordinat kutusu olmalıdır' });
        }

        bbox = coordinates.join(',');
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
                    // CSV'deki tüm kolonları tip dönüştürmeleriyle birlikte dinamik nesneye aktarır
                    results.push({
                        ...data, // Gelen bütün orijinal kolonları otomatik ekler
                        latitude: parseFloat(data.latitude),
                        longitude: parseFloat(data.longitude),
                        bright_ti4: data.bright_ti4 ? parseFloat(data.bright_ti4) : null,
                        bright_ti5: data.bright_ti5 ? parseFloat(data.bright_ti5) : null,
                        scan: data.scan ? parseFloat(data.scan) : null,
                        track: data.track ? parseFloat(data.track) : null,
                        frp: data.frp ? parseFloat(data.frp) : 0,
                        // Önceden yazdığımız frontend (index.html) kodları bozulmasın diye lat/lng takma adlarını da koruyoruz:
                        lat: parseFloat(data.latitude),
                        lng: parseFloat(data.longitude)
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

// Keep the existing frontend route and expose the requested route as well.
app.get(['/api/yanginlar', '/apin/yanginlar'], getYanginlar);

app.listen(PORT, () => {
    console.log(`Sunucu aktif: http://localhost:${PORT}`);
});
