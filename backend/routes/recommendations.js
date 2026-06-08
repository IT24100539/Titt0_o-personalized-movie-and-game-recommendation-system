const express = require('express');
const router = express.Router();
const { getRecommendations } = require('../services/mlService');
const Movie = require('../models/Movie');
const Game = require('../models/Game');
const { attachUserRatings } = require('../utils/attachRatings');
const { attachLibraryFlags } = require('../utils/attachLibrary');

const REC_LIMIT = 20;

async function getCatalogFallback(itemType, limit = REC_LIMIT) {
  const Model = itemType === 'game' ? Game : Movie;
  return Model.find({ image: { $ne: '' } })
    .sort({ communityRating: -1 })
    .limit(limit)
    .lean();
}

function hydrateByIds(Model, idField, itemIds) {
  return Model.find({ [idField]: { $in: itemIds } }).lean().then((docs) => {
    const byId = Object.fromEntries(docs.map((d) => [String(d[idField]), d]));
    return itemIds.map((id) => byId[id]).filter(Boolean);
  });
}

router.get('/:userId', async (req, res) => {
  try {
    const itemType = req.query.type || 'movie';
    const userId = req.params.userId;
    const Model = itemType === 'game' ? Game : Movie;
    const idField = itemType === 'game' ? 'gameId' : 'movieId';

    let items = [];
    let source = 'ml';

    if (itemType === 'movie') {
      try {
        const recs = await getRecommendations(userId, itemType);
        const itemIds = recs.map((r) => String(r.movieId));
        if (itemIds.length > 0) {
          items = await hydrateByIds(Model, idField, itemIds);
        }
      } catch (mlErr) {
        console.warn('ML engine unavailable, using catalog fallback:', mlErr.message);
        source = 'catalog';
      }
    } else {
      source = 'catalog';
    }

    if (!items.length) {
      items = await getCatalogFallback(itemType, REC_LIMIT);
      source = 'catalog';
    }

    if (!items.length) {
      return res.status(503).json({
        error: `No ${itemType}s in database. Run: npm run seed:${itemType === 'game' ? 'games' : 'movies'}`,
      });
    }

    let withRatings = await attachUserRatings(items, userId, itemType, idField);
    if (itemType === 'game') {
      withRatings = await attachLibraryFlags(withRatings, userId, idField);
    }
    res.json({ items: withRatings, source, platform: itemType === 'game' ? 'games' : 'netflix' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
