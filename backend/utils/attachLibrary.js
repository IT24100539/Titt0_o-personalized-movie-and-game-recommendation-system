const GameLibrary = require('../models/GameLibrary');

async function attachLibraryFlags(items, userId, idField = 'gameId') {
  if (!userId || !items?.length) {
    return items.map((item) => ({ ...item, liked: false, saved: false }));
  }

  const ids = items.map((item) => String(item[idField]));
  const entries = await GameLibrary.find({
    userId: String(userId),
    gameId: { $in: ids },
  }).lean();

  const byId = Object.fromEntries(entries.map((e) => [e.gameId, e]));

  return items.map((item) => {
    const entry = byId[String(item[idField])];
    return {
      ...item,
      liked: Boolean(entry?.liked),
      saved: Boolean(entry?.saved),
    };
  });
}

module.exports = { attachLibraryFlags };
