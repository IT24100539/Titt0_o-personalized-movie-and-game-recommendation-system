/**
 * Seeds movies (MovieLens) + games (RAWG if key set) + FitGirl repacks.
 * Run: npm run seed:all
 */
const path = require('path');
const { execSync } = require('child_process');
const mongoose = require('mongoose');
const Movie = require('../models/Movie');
const Game = require('../models/Game');
const { loadMoviesFromDataset } = require('../utils/movieLensParser');
const { enrichMoviesWithPosters } = require('../utils/posterFetcher');
require('dotenv').config();

const backendDir = path.join(__dirname, '..');

async function seedMovies() {
  const dataPath = path.join(__dirname, '../../colab-ml/ml-100k/u.item');
  const movies = await loadMoviesFromDataset(dataPath);
  console.log(`\n[Movies] Parsed ${movies.length} titles from MovieLens`);

  const enriched = await enrichMoviesWithPosters(movies, {
    tmdbKey: process.env.TMDB_API_KEY,
    omdbKey: process.env.OMDB_API_KEY,
    concurrency: 5,
    delayMs: 120,
    onProgress: (done, total, found) => {
      process.stdout.write(`\r  Posters: ${done}/${total} (${found} from API)`);
    },
  });

  await Movie.deleteMany({});
  await Movie.insertMany(enriched);
  const withPosters = enriched.filter((m) => m.image).length;
  console.log(`\n[Movies] Seeded ${enriched.length} (${withPosters} with covers)`);
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is not set in backend/.env');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');

  try {
    await seedMovies();
  } finally {
    await mongoose.connection.close();
  }

  if (process.env.RAWG_API_KEY) {
    console.log('\n[Games] Seeding from RAWG API...');
    execSync('node scripts/seedGames.js', { stdio: 'inherit', cwd: backendDir });
  } else {
    console.log('\n[Games] RAWG_API_KEY not set — skipping RAWG (FitGirl still imports below)');
  }

  console.log('\n[FitGirl] Importing repacks with covers...');
  execSync('node scripts/seedFitgirlGames.js', { stdio: 'inherit', cwd: backendDir });

  await mongoose.connect(process.env.MONGO_URI);
  const [movieCount, gameCount] = await Promise.all([
    Movie.countDocuments(),
    Game.countDocuments(),
  ]);
  console.log(`\n✓ Catalog ready: ${movieCount} movies, ${gameCount} games`);
  await mongoose.connection.close();
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
