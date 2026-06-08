const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Rating = require('../models/Rating');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const DATA_PATH = path.join(__dirname, '../../colab-ml/ml-100k/u.data');

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    const content = fs.readFileSync(DATA_PATH, 'utf8');
    const ratings = [];

    for (const line of content.split('\n')) {
      const parts = line.trim().split('\t');
      if (parts.length < 4) continue;

      const [userId, itemId, rating, timestamp] = parts;
      ratings.push({
        userId,
        itemId,
        itemType: 'movie',
        rating: Number(rating),
        timestamp: new Date(Number(timestamp) * 1000),
      });
    }

    console.log(`Parsed ${ratings.length} ratings from u.data`);
    await Rating.deleteMany({ itemType: 'movie' });
    await Rating.insertMany(ratings, { ordered: false });
    console.log('Ratings seeded into MongoDB');
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
