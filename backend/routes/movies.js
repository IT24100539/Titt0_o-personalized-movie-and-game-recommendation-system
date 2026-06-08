const express = require('express');
const router = express.Router();
const Movie = require('../models/Movie');
const { attachUserRatings } = require('../utils/attachRatings');
const { GENRE_NAMES } = require('../utils/movieLensParser');

router.get('/genres', (req, res) => {
  res.json(GENRE_NAMES.filter((g) => g !== 'Unknown'));
});

router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 24));
    const skip = (page - 1) * limit;
    const userId = req.query.userId;

    const filter = {};
    if (req.query.genre) {
      filter.genres = req.query.genre;
    }
    if (req.query.search) {
      filter.title = { $regex: req.query.search, $options: 'i' };
    }

    const [items, total] = await Promise.all([
      Movie.find(filter).sort({ title: 1 }).skip(skip).limit(limit).lean(),
      Movie.countDocuments(filter),
    ]);

    const withRatings = await attachUserRatings(items, userId, 'movie', 'movieId');

    res.json({
      items: withRatings,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      platform: 'netflix',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/featured/list', async (req, res) => {
  try {
    const userId = req.query.userId;
    const limit = Math.min(24, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const filter = {};
    if (req.query.genre) filter.genres = req.query.genre;

    const items = await Movie.find(filter)
      .sort({ communityRating: -1, year: -1 })
      .limit(limit)
      .lean();

    const withRatings = await attachUserRatings(items, userId, 'movie', 'movieId');
    res.json(withRatings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/featured', async (req, res) => {
  try {
    const userId = req.query.userId;
    const filter = { image: { $ne: '' } };
    if (req.query.genre) filter.genres = req.query.genre;

    const items = await Movie.find(filter)
      .sort({ communityRating: -1 })
      .limit(1)
      .lean();

    if (!items.length) {
      const fallback = await Movie.findOne().lean();
      return res.json(fallback ? { ...fallback, userRating: 0 } : null);
    }

    const [withRatings] = await attachUserRatings(items, userId, 'movie', 'movieId');
    res.json(withRatings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/rows', async (req, res) => {
  try {
    const userId = req.query.userId;
    const genres = ['Action', 'Comedy', 'Drama', 'Sci-Fi', 'Horror', 'Romance', 'Thriller'];

    const rows = await Promise.all(
      genres.map(async (genre) => {
        const items = await Movie.find({ genres: genre })
          .sort({ communityRating: -1 })
          .limit(12)
          .lean();

        const withRatings = await attachUserRatings(items, userId, 'movie', 'movieId');
        return { genre, items: withRatings };
      })
    );

    res.json(rows.filter((r) => r.items.length > 0));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
