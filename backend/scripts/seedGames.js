const mongoose = require('mongoose');
const axios = require('axios');
const Game = require('../models/Game');
require('dotenv').config();

const API_KEY = process.env.RAWG_API_KEY;
const PAGES = 25;
const PAGE_SIZE = 40;
const REQUEST_DELAY_MS = 400;
const REQUEST_TIMEOUT = 45000;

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

function mapStore(game) {
  const stores = game.stores?.map((s) => s.store?.slug) || [];
  if (stores.includes('epic-games')) return 'epic';
  return 'steam';
}

function mapGameToDocument(game) {
  const year = game.released ? new Date(game.released).getFullYear() : null;
  const genres = game.genres?.map((g) => g.name) || ['Action'];

  return {
    gameId: String(game.id),
    title: game.name,
    genre: genres.join(', '),
    genres,
    year: Number.isFinite(year) ? year : undefined,
    platform: 'games',
    image: pickBestCoverImage(game),
    communityRating: game.rating ? Math.round(game.rating * 10) / 10 : 0,
    metacritic: game.metacritic || undefined,
    store: mapStore(game),
    source: 'rawg',
  };
}

async function fetchAllGames() {
  const allGames = [];
  const seen = new Set();

  for (let page = 1; page <= PAGES; page += 1) {
    try {
      const { data } = await axios.get('https://api.rawg.io/api/games', {
        params: {
          key: API_KEY,
          page,
          page_size: PAGE_SIZE,
          ordering: '-added',
        },
        timeout: REQUEST_TIMEOUT,
      });

      const results = data.results || [];
      if (results.length === 0) break;

      for (const game of results) {
        if (!seen.has(game.id)) {
          seen.add(game.id);
          allGames.push(game);
        }
      }

      console.log(`  Page ${page}/${PAGES} — ${allGames.length} unique games`);
      await sleep(REQUEST_DELAY_MS);
    } catch (err) {
      console.warn(`  Page ${page} failed: ${err.message}`);
      if (err.response?.status === 429) {
        console.log('  Rate limited — waiting 5s...');
        await sleep(5000);
        page -= 1;
      }
    }
  }

  return allGames;
}

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('Connected to MongoDB for game seeding...');

    if (!API_KEY) {
      console.error('RAWG_API_KEY is not set in .env');
      process.exit(1);
    }

    try {
      console.log('Clearing old RAWG game records...');
      await Game.deleteMany({ source: { $ne: 'fitgirl' } });

      console.log(`Fetching up to ${PAGES * PAGE_SIZE} games from RAWG API...`);
      const games = await fetchAllGames();

      const documents = games.map(mapGameToDocument);
      const missingCovers = documents.filter((g) => !g.image);

      if (missingCovers.length > 0) {
        console.log(`Fetching detail for ${missingCovers.length} games missing covers...`);
        for (let i = 0; i < missingCovers.length; i += 1) {
          const doc = missingCovers[i];
          try {
            const { data } = await axios.get(`https://api.rawg.io/api/games/${doc.gameId}`, {
              params: { key: API_KEY },
              timeout: REQUEST_TIMEOUT,
            });
            doc.image = pickBestCoverImage(data);
            await sleep(REQUEST_DELAY_MS);
          } catch {
            /* keep empty image */
          }
          process.stdout.write(`\r  Covers: ${i + 1}/${missingCovers.length}`);
        }
        console.log('');
      }

      console.log(`Inserting ${documents.length} games into MongoDB...`);
      await Game.insertMany(documents);

      const withCovers = documents.filter((g) => g.image).length;
      console.log(`Success! Seeded ${documents.length} games (${withCovers} with cover art).`);
    } catch (error) {
      console.error('Error during game seeding:', error.message);
      process.exitCode = 1;
    } finally {
      await mongoose.connection.close();
      process.exit();
    }
  })
  .catch((err) => {
    console.error('Database connection failed:', err);
    process.exit(1);
  });
