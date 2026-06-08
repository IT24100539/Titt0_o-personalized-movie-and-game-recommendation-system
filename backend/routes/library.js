const express = require('express');
const router = express.Router();
const GameLibrary = require('../models/GameLibrary');
const Game = require('../models/Game');
const { attachUserRatings } = require('../utils/attachRatings');
const { attachLibraryFlags } = require('../utils/attachLibrary');

router.get('/:userId', async (req, res) => {
  try {
    const userId = String(req.params.userId);
    const entries = await GameLibrary.find({ userId }).lean();

    res.json({
      liked: entries.filter((e) => e.liked).map((e) => e.gameId),
      saved: entries.filter((e) => e.saved).map((e) => e.gameId),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:userId/games', async (req, res) => {
  try {
    const userId = String(req.params.userId);
    const type = req.query.type;

    if (!['liked', 'saved'].includes(type)) {
      return res.status(400).json({ error: 'type must be liked or saved' });
    }

    const entries = await GameLibrary.find({ userId, [type]: true }).lean();
    const gameIds = entries.map((e) => e.gameId);

    if (!gameIds.length) {
      return res.json({ items: [], total: 0 });
    }

    const games = await Game.find({ gameId: { $in: gameIds } }).lean();
    const order = Object.fromEntries(gameIds.map((id, i) => [id, i]));
    games.sort((a, b) => (order[a.gameId] ?? 0) - (order[b.gameId] ?? 0));

    let withMeta = await attachUserRatings(games, userId, 'game', 'gameId');
    withMeta = await attachLibraryFlags(withMeta, userId, 'gameId');

    res.json({ items: withMeta, total: withMeta.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/toggle', async (req, res) => {
  try {
    const userId = String(req.body.userId);
    const gameId = String(req.body.gameId);
    const action = req.body.action;

    if (!userId || !gameId || !['like', 'save'].includes(action)) {
      return res.status(400).json({ error: 'userId, gameId, and action (like|save) required' });
    }

    const field = action === 'like' ? 'liked' : 'saved';
    const existing = await GameLibrary.findOne({ userId, gameId });

    let newValue;
    if (existing) {
      newValue = !existing[field];
      existing[field] = newValue;
      await existing.save();
    } else {
      newValue = true;
      await GameLibrary.create({ userId, gameId, [field]: true });
    }

    res.json({ gameId, [field]: newValue });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
