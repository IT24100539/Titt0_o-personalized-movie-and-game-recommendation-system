const mongoose = require('mongoose');
const axios = require('axios');
const Game = require('../models/Game');
const { parseFitgirlMarkdown, defaultMarkdownPath } = require('../utils/parseFitgirlMarkdown');
require('dotenv').config();

const API_KEY = process.env.RAWG_API_KEY;
const REQUEST_DELAY_MS = 350;
const REQUEST_TIMEOUT = 30000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pickBestCoverImage(game) {
  if (game.background_image) {
    return game.background_image.replace('/media/', '/media/resize/1280/-/');
  }
  const screenshot = game.short_screenshots?.[0]?.image;
  if (screenshot) {
    return screenshot.replace('/media/', '/media/resize/1280/-/');
  }
  return '';
}

function searchNameFromTitle(title) {
  return title
    .replace(/\s[–-]\s*v[\d.].*$/i, '')
    .replace(/\s[–-]\s*Build\s+\d.*$/i, '')
    .replace(/\s[–-]\s*Deluxe Edition.*$/i, '')
    .replace(/\s[–-]\s*Complete.*$/i, '')
    .replace(/\s\(.*\)$/i, '')
    .replace(/\s\[HV\].*$/i, '')
    .trim();
}

async function fetchCoverFromRawg(title) {
  if (!API_KEY) return '';

  const query = searchNameFromTitle(title);
  try {
    const { data } = await axios.get('https://api.rawg.io/api/games', {
      params: { key: API_KEY, search: query, page_size: 1 },
      timeout: REQUEST_TIMEOUT,
    });
    const game = data.results?.[0];
    return game ? pickBestCoverImage(game) : '';
  } catch {
    return '';
  }
}

function gameFallbackPoster(title, gameId) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="215">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1b2838"/><stop offset="100%" stop-color="#171a21"/>
    </linearGradient></defs>
    <rect fill="url(#g)" width="460" height="215"/>
    <text x="230" y="100" font-size="12" fill="#66c0f4" text-anchor="middle" font-family="sans-serif">FITGIRL REPACK</text>
    <text x="230" y="125" font-size="14" fill="#c7d5e0" text-anchor="middle" font-family="sans-serif">${searchNameFromTitle(title).slice(0, 40).replace(/&/g, '&amp;')}</text>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    const mdPath = defaultMarkdownPath();
    console.log(`Parsing FitGirl catalog from: ${mdPath}`);

    const parsed = parseFitgirlMarkdown(mdPath);
    console.log(`Found ${parsed.length} FitGirl repack titles`);

    let added = 0;
    let updated = 0;

    for (let i = 0; i < parsed.length; i += 1) {
      const entry = parsed[i];
      const searchName = searchNameFromTitle(entry.title);

      let image = await fetchCoverFromRawg(entry.title);
      if (!image) {
        image = gameFallbackPoster(entry.title, entry.gameId);
      }

      const genres = ['Action', 'Adventure'];
      const doc = {
        gameId: entry.gameId,
        title: entry.title,
        genre: 'Action, Adventure',
        genres,
        platform: 'games',
        image,
        communityRating: 3.5 + Math.random() * 1.5,
        source: 'fitgirl',
        store: 'fitgirl',
      };

      const result = await Game.updateOne(
        { gameId: entry.gameId },
        { $set: doc },
        { upsert: true }
      );

      if (result.upsertedCount) added += 1;
      else if (result.modifiedCount) updated += 1;

      process.stdout.write(`\r  Importing: ${i + 1}/${parsed.length}`);
      if (API_KEY) await sleep(REQUEST_DELAY_MS);
    }

    console.log(`\nDone! ${added} added, ${updated} updated FitGirl games.`);

    const total = await Game.countDocuments();
    console.log(`Total games in catalog: ${total}`);

    await mongoose.connection.close();
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
