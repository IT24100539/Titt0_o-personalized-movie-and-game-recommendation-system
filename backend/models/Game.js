const mongoose = require('mongoose');

const gameSchema = new mongoose.Schema({
  gameId: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  genre: { type: String, default: 'Unknown' },
  genres: [{ type: String }],
  year: { type: Number },
  platform: { type: String, default: 'steam' },
  image: { type: String, default: '' },
  communityRating: { type: Number, default: 0 },
  metacritic: { type: Number },
  source: { type: String, default: 'rawg' },
  store: { type: String, default: 'steam' },
});

module.exports = mongoose.model('Game', gameSchema);
