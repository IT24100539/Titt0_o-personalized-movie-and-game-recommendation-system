/**
 * Incrementally fetch missing movie posters without full reseed.
 * Usage: npm run enrich:posters
 */
const mongoose = require('mongoose');
const Movie = require('../models/Movie');
const { parseMovieTitle } = require('../utils/movieLensParser');
const { enrichMoviesWithPosters } = require('../utils/posterFetcher');
require('dotenv').config();

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    const missing = await Movie.find({
      $or: [{ image: '' }, { image: { $exists: false } }],
    }).lean();

    if (missing.length === 0) {
      console.log('All movies already have cover art.');
      process.exit(0);
    }

    console.log(`Enriching ${missing.length} movies missing posters...`);

    const toEnrich = missing.map((m) => {
      const { searchTitle, year } = parseMovieTitle(m.title);
      return { ...m, searchTitle, year: m.year || year };
    });

    const enriched = await enrichMoviesWithPosters(toEnrich, {
      tmdbKey: process.env.TMDB_API_KEY,
      omdbKey: process.env.OMDB_API_KEY,
      concurrency: 5,
      delayMs: 120,
      onProgress: (done, total, found) => {
        process.stdout.write(`\r  Progress: ${done}/${total} (${found} found)`);
      },
    });

    let updated = 0;
    for (const movie of enriched) {
      if (movie.image) {
        await Movie.updateOne(
          { movieId: movie.movieId },
          { $set: { image: movie.image, communityRating: movie.communityRating || 0 } }
        );
        updated += 1;
      }
    }

    console.log(`\nUpdated ${updated} movie posters.`);
    await mongoose.connection.close();
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
