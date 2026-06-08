const fs = require('fs');
const path = require('path');
const Rating = require('../models/Rating');

const BASE_DATA_PATH = path.join(__dirname, '../../colab-ml/ml-100k/u.data');
const BACKUP_DATA_PATH = path.join(__dirname, '../../colab-ml/ml-100k/u.data.original');

function parseDataLine(line) {
  const parts = line.trim().split('\t');
  if (parts.length < 4) return null;
  const [userId, itemId, rating, timestamp] = parts;
  return { userId, itemId, rating, timestamp };
}

function formatDataLine({ userId, itemId, rating, timestamp }) {
  return `${userId}\t${itemId}\t${rating}\t${timestamp}`;
}

async function exportRatingsToDataFile(outputPath = BASE_DATA_PATH) {
  if (!fs.existsSync(BACKUP_DATA_PATH) && fs.existsSync(BASE_DATA_PATH)) {
    fs.copyFileSync(BASE_DATA_PATH, BACKUP_DATA_PATH);
  }

  const ratingsMap = new Map();

  if (fs.existsSync(BACKUP_DATA_PATH)) {
    const original = fs.readFileSync(BACKUP_DATA_PATH, 'utf8');
    for (const line of original.split('\n')) {
      const entry = parseDataLine(line);
      if (entry) {
        ratingsMap.set(`${entry.userId}:${entry.itemId}`, entry);
      }
    }
  } else if (fs.existsSync(BASE_DATA_PATH)) {
    const original = fs.readFileSync(BASE_DATA_PATH, 'utf8');
    for (const line of original.split('\n')) {
      const entry = parseDataLine(line);
      if (entry) {
        ratingsMap.set(`${entry.userId}:${entry.itemId}`, entry);
      }
    }
  }

  const mongoRatings = await Rating.find({ itemType: 'movie' });

  for (const doc of mongoRatings) {
    const key = `${doc.userId}:${doc.itemId}`;
    const existing = ratingsMap.get(key);
    const timestamp = existing
      ? existing.timestamp
      : String(Math.floor(doc.timestamp.getTime() / 1000));

    ratingsMap.set(key, {
      userId: doc.userId,
      itemId: doc.itemId,
      rating: String(doc.rating),
      timestamp,
    });
  }

  const lines = Array.from(ratingsMap.values())
    .sort((a, b) => {
      const userDiff = Number(a.userId) - Number(b.userId);
      if (userDiff !== 0) return userDiff;
      return Number(a.itemId) - Number(b.itemId);
    })
    .map(formatDataLine);

  fs.writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8');

  return {
    totalRatings: lines.length,
    mongoOverrides: mongoRatings.length,
    outputPath,
  };
}

module.exports = { exportRatingsToDataFile, BASE_DATA_PATH };
