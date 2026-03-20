#!/usr/bin/env node
/**
 * Downloads the OSM tiles needed for the screenshot test area and saves them
 * to server/fixtures/tiles/{z}/{x}/{y}.png.
 *
 * Run once (or whenever the map centre / zoom changes):
 *   node scripts/fetch-tiles.js
 */

'use strict';

const https = require('https');
const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, '../server/fixtures/tiles');

// Screenshot area: zoom 15, centre [51.5068, -0.1278], viewport ~955×720
const Z = 15;
const LAT = 51.5068;
const LNG = -0.1278;

function latLngToTile(lat, lng, z) {
  const n = Math.pow(2, z);
  const x = Math.floor((lng + 180) / 360 * n);
  const y = Math.floor(
    (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n
  );
  return { x, y };
}

const { x: cx, y: cy } = latLngToTile(LAT, LNG, Z);

// 9 wide × 7 tall grid centred on the viewport centre tile
const DX = 4, DY = 3;
const tiles = [];
for (let dy = -DY; dy <= DY; dy++) {
  for (let dx = -DX; dx <= DX; dx++) {
    tiles.push({ z: Z, x: cx + dx, y: cy + dy });
  }
}

function fetchTile(z, x, y) {
  return new Promise((resolve, reject) => {
    const dest = path.join(OUT_DIR, String(z), String(x), `${y}.png`);
    if (fs.existsSync(dest)) {
      process.stdout.write(`  skip  ${z}/${x}/${y}\n`);
      return resolve();
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const url = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    const req = https.get(url, {
      headers: {
        'User-Agent': 'iitc-kuku-plugin-tester/1.0 (tile prefetch script)',
        'Accept': 'image/png',
      },
    }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      const out = fs.createWriteStream(dest);
      res.pipe(out);
      out.on('finish', () => {
        process.stdout.write(`  saved ${z}/${x}/${y}\n`);
        resolve();
      });
      out.on('error', reject);
    });
    req.on('error', reject);
  });
}

// Fetch sequentially to avoid hammering OSM
(async () => {
  console.log(`Fetching ${tiles.length} tiles into ${OUT_DIR} …`);
  for (const { z, x, y } of tiles) {
    try {
      await fetchTile(z, x, y);
      // Polite delay between requests
      await new Promise(r => setTimeout(r, 100));
    } catch (err) {
      console.error(`  ERROR ${z}/${x}/${y}: ${err.message}`);
    }
  }
  console.log('Done.');
})();
