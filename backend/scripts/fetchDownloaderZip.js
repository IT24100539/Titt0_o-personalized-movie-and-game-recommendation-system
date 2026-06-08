/**
 * Downloads Fitgirl-Easy-Downloader zip into frontend/public/downloads/
 * Run: node scripts/fetchDownloaderZip.js
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const ZIP_URL = 'https://github.com/JoyNath1337/Fitgirl-Easy-Downloader/archive/refs/heads/main.zip';
const OUT_DIR = path.join(__dirname, '../../frontend/public/downloads');
const OUT_FILE = path.join(OUT_DIR, 'Fitgirl-Easy-Downloader.zip');

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, { headers: { 'User-Agent': 'movie-game-recommender' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.unlinkSync(dest);
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    }).on('error', (err) => {
      file.close();
      if (fs.existsSync(dest)) fs.unlinkSync(dest);
      reject(err);
    });
  });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log(`Downloading from GitHub...`);
  await download(ZIP_URL, OUT_FILE);
  const size = fs.statSync(OUT_FILE).size;
  console.log(`Saved ${OUT_FILE} (${(size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error('Failed to fetch zip:', err.message);
  process.exit(1);
});
