const mongoose = require('mongoose');

const movieSchema = new mongoose.Schema({
  movieId: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  genre: { type: String, default: 'Unknown' },
  genres: [{ type: String }],
  year: { type: Number },
  platform: { type: String, default: 'netflix' },
  image: { type: String, default: '' },
  communityRating: { type: Number, default: 0 },
});

module.exports = mongoose.model('Movie', movieSchema);
