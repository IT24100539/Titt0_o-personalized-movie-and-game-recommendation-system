const express = require('express');
const router = express.Router();
const Game = require('../models/Game');
const GameLibrary = require('../models/GameLibrary');
const { attachUserRatings } = require('../utils/attachRatings');
const { attachLibraryFlags } = require('../utils/attachLibrary');
const { GAME_GENRES } = require('../constants/gameGenres');

function buildSearchFilter(search) {
  if (!search?.trim()) return {};
  const terms = search.trim().split(/\s+/).filter(Boolean);
  if (terms.length === 1) {
    return { title: { $regex: terms[0], $options: 'i' } };
  }
  return {
    $and: terms.map((term) => ({ title: { $regex: term, $options: 'i' } })),
  };
}

async function enrichGames(items, userId) {
  let result = await attachUserRatings(items, userId, 'game', 'gameId');
  result = await attachLibraryFlags(result, userId, 'gameId');
  return result;
}

router.get('/genres', async (req, res) => {
  try {
    const dbGenres = await Game.distinct('genres');
    const merged = new Set([...GAME_GENRES, ...dbGenres.filter(Boolean)]);
    merged.delete('FitGirl Repack');
    res.json([...merged].sort());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stores', (req, res) => {
  res.json(['steam', 'epic', 'fitgirl']);
});

router.get('/search', async (req, res) => {
  try {
    const userId = req.query.userId;
    const q = req.query.q?.trim();
    if (!q) return res.json({ items: [], total: 0 });

    const filter = buildSearchFilter(q);
    const items = await Game.find(filter)
      .sort({ communityRating: -1, title: 1 })
      .limit(50)
      .lean();

    const withMeta = await enrichGames(items, userId);
    res.json({ items: withMeta, total: withMeta.length, query: q });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 24));
    const skip = (page - 1) * limit;
    const userId = req.query.userId;

    const filter = {};
    if (req.query.genre) filter.genres = req.query.genre;
    if (req.query.store === 'steam') {
      filter.$or = [{ store: 'steam' }, { store: { $exists: false }, source: { $ne: 'fitgirl' } }];
    } else if (req.query.store === 'fitgirl') {
      filter.$or = [{ store: 'fitgirl' }, { source: 'fitgirl' }];
    } else if (req.query.store) {
      filter.store = req.query.store;
    }
    if (req.query.search) Object.assign(filter, buildSearchFilter(req.query.search));

    if (req.query.view === 'liked' || req.query.view === 'saved') {
      if (!userId) return res.json({ items: [], page: 1, limit, total: 0, totalPages: 0 });
      const field = req.query.view === 'liked' ? 'liked' : 'saved';
      const entries = await GameLibrary.find({ userId: String(userId), [field]: true }).lean();
      const gameIds = entries.map((e) => e.gameId);
      filter.gameId = { $in: gameIds };
    }

    const [items, total] = await Promise.all([
      Game.find(filter).sort({ communityRating: -1, title: 1 }).skip(skip).limit(limit).lean(),
      Game.countDocuments(filter),
    ]);

    const withMeta = await enrichGames(items, userId);

    res.json({
      items: withMeta,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      platform: 'games',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/fitgirl', async (req, res) => {
  try {
    const userId = req.query.userId;
    const items = await Game.find({ source: 'fitgirl' })
      .sort({ title: 1 })
      .limit(200)
      .lean();

    const withMeta = await enrichGames(items, userId);
    res.json(withMeta);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/featured', async (req, res) => {
  try {
    const userId = req.query.userId;
    const items = await Game.find({ image: { $ne: '' } })
      .sort({ metacritic: -1, communityRating: -1 })
      .limit(1)
      .lean();

    if (!items.length) {
      const fallback = await Game.findOne().lean();
      if (!fallback) return res.json(null);
      const [withMeta] = await enrichGames([fallback], userId);
      return res.json(withMeta);
    }

    const [withMeta] = await enrichGames(items, userId);
    res.json(withMeta);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/rows', async (req, res) => {
  try {
    const userId = req.query.userId;
    const store = req.query.store;

    const baseFilter = { image: { $ne: '' } };
    if (store) baseFilter.store = store;

    const rows = await Promise.all(
      GAME_GENRES.map(async (genre) => {
        const items = await Game.find({ ...baseFilter, genres: genre })
          .sort({ communityRating: -1 })
          .limit(12)
          .lean();

        const withMeta = await enrichGames(items, userId);
        return { genre, items: withMeta };
      })
    );

    const storeFilter = (storeName) => {
      if (storeName === 'steam') {
        return { $or: [{ store: 'steam' }, { store: { $exists: false }, source: { $ne: 'fitgirl' } }] };
      }
      if (storeName === 'fitgirl') {
        return { $or: [{ store: 'fitgirl' }, { source: 'fitgirl' }] };
      }
      return { store: storeName };
    };

    const storeRows = await Promise.all(
      ['steam', 'epic', 'fitgirl'].map(async (storeName) => {
        const items = await Game.find({ ...baseFilter, ...storeFilter(storeName) })
          .sort({ communityRating: -1 })
          .limit(12)
          .lean();

        const withMeta = await enrichGames(items, userId);
        const labels = { steam: 'Steam Picks', epic: 'Epic Games', fitgirl: 'FitGirl Repacks' };
        return { genre: labels[storeName], items: withMeta, store: storeName };
      })
    );

    const combined = [
      ...storeRows.filter((r) => r.items.length > 0),
      ...rows.filter((r) => r.items.length > 0),
    ];

    res.json(combined);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
