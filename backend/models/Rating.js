const mongoose = require('mongoose');

const ratingSchema = new mongoose.Schema({
  userId:   { type: String, required: true },
  itemId:   { type: String, required: true },
  itemType: { type: String, enum: ['movie','game'], required: true },
  rating:   { type: Number, min: 1, max: 5, required: true },
  timestamp:{ type: Date, default: Date.now }
});

ratingSchema.index({ userId: 1, itemId: 1, itemType: 1 }, { unique: true });

module.exports = mongoose.model('Rating', ratingSchema);