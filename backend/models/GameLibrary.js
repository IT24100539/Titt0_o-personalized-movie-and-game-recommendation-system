const mongoose = require('mongoose');

const gameLibrarySchema = new mongoose.Schema({
  userId: { type: String, required: true },
  gameId: { type: String, required: true },
  liked: { type: Boolean, default: false },
  saved: { type: Boolean, default: false },
}, { timestamps: true });

gameLibrarySchema.index({ userId: 1, gameId: 1 }, { unique: true });

module.exports = mongoose.model('GameLibrary', gameLibrarySchema);
