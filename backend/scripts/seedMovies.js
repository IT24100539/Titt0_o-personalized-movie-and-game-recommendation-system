const path = require('path');
const mongoose = require('mongoose');
const Movie = require('../models/Movie');
const { loadMoviesFromDataset } = require('../utils/movieLensParser');
const { enrichMoviesWithPosters } = require('../utils/posterFetcher');
require('dotenv').config();

const dataPath = path.join(__dirname, '../../colab-ml/ml-100k/u.item');

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('Seed database connection opened...');

    try {
      const movies = await loadMoviesFromDataset(dataPath);
      console.log(`Parsed ${movies.length} movies from MovieLens u.item`);
      console.log('Fetching poster URLs from TMDb / OMDb (all titles)...');

      const enriched = await enrichMoviesWithPosters(movies, {
        tmdbKey: process.env.TMDB_API_KEY,
        omdbKey: process.env.OMDB_API_KEY,
        concurrency: 5,
        delayMs: 120,
        onProgress: (done, total, found) => {
          process.stdout.write(`\r  Posters: ${done}/${total} (${found} found)`);
        },
      });

      console.log('\nClearing old movie records...');
      await Movie.deleteMany({});

      console.log('Inserting movies into MongoDB...');
      await Movie.insertMany(enriched);

      const withPosters = enriched.filter((m) => m.image).length;
      console.log(`Success! Seeded ${enriched.length} movies (${withPosters} with cover art).`);

      if (!process.env.TMDB_API_KEY && !process.env.OMDB_API_KEY) {
        console.log('\nTip: Add TMDB_API_KEY to backend/.env then run: npm run enrich:posters');
      }
    } catch (error) {
      console.error('Error seeding movies:', error);
      process.exitCode = 1;
    } finally {
      await mongoose.connection.close();
      process.exit();
    }
  })
  .catch((err) => {
    console.error('Initial MongoDB connection error:', err);
    process.exit(1);
  });
