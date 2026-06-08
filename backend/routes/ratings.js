const express = require('express');
const router = express.Router();
const Rating = require('../models/Rating');
const { triggerRetrain } = require('../services/mlService');

router.get('/', (req, res) => {
  res.json({ message: 'Ratings API — use POST / or GET /user/:userId' });
});

router.get('/user/:userId', async (req, res) => {
  try {
    const filter = { userId: String(req.params.userId) };
    if (req.query.type) {
      filter.itemType = req.query.type;
    }
    const ratings = await Rating.find(filter).select('itemId itemType rating -_id');
    res.json(ratings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { userId, itemId, rating } = req.body;
    const itemType = req.body.itemType || 'movie';

    if (!userId || !itemId || rating == null) {
      return res.status(400).json({
        error: 'userId, itemId, and rating are required',
      });
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
    }

    if (!['movie', 'game'].includes(itemType)) {
      return res.status(400).json({ error: 'itemType must be "movie" or "game"' });
    }

    const saved = await Rating.findOneAndUpdate(
      { userId: String(userId), itemId: String(itemId), itemType },
      { rating: numericRating, timestamp: new Date() },
      { upsert: true, new: true, runValidators: true }
    );

    // Movie ratings feed the collaborative-filtering model; game ratings are stored for future use.
    if (itemType === 'movie') {
      triggerRetrain().catch((err) => {
        console.error('Background retrain failed:', err.message);
      });
    }

    res.status(201).json({
      ...saved.toObject(),
      retrainTriggered: itemType === 'movie',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
