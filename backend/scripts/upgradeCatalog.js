/**
 * Upgrade existing catalog metadata (genres, year, platform) without wiping data.
 * Usage: npm run upgrade:catalog
 */
const path = require('path');
const mongoose = require('mongoose');
const Movie = require('../models/Movie');
const Game = require('../models/Game');
const { loadMoviesFromDataset } = require('../utils/movieLensParser');
const { generateFallbackPoster } = require('../utils/posterFetcher');
require('dotenv').config();

const dataPath = path.join(__dirname, '../../colab-ml/ml-100k/u.item');

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    const parsed = await loadMoviesFromDataset(dataPath);
    const existingMovies = await Movie.find({}, 'movieId image').lean();
    const imageMap = Object.fromEntries(existingMovies.map((m) => [m.movieId, m.image]));

    const ops = parsed.map((movie) => ({
      updateOne: {
        filter: { movieId: movie.movieId },
        update: {
          $set: {
            genre: movie.genre,
            genres: movie.genres,
            year: movie.year,
            platform: 'netflix',
            image: imageMap[movie.movieId] || generateFallbackPoster(movie.title, movie.movieId),
          },
        },
        upsert: true,
      },
    }));

    const movieResult = await Movie.bulkWrite(ops, { ordered: false });
    const gameResult = await Game.updateMany({}, { $set: { platform: 'steam' } });

    console.log(`Movies upserted/updated: ${movieResult.upsertedCount + movieResult.modifiedCount}`);
    console.log(`Tagged ${gameResult.modifiedCount} games as steam platform.`);

    await mongoose.connection.close();
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
