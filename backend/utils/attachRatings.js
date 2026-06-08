const Rating = require('../models/Rating');

async function attachUserRatings(items, userId, itemType, idField) {
  if (!userId || !items.length) {
    return items.map((item) => ({ ...item, userRating: 0 }));
  }

  const ids = items.map((item) => String(item[idField]));
  const ratings = await Rating.find({
    userId: String(userId),
    itemType,
    itemId: { $in: ids },
  }).lean();

  const ratingMap = Object.fromEntries(ratings.map((r) => [r.itemId, r.rating]));

  return items.map((item) => ({
    ...item,
    userRating: ratingMap[String(item[idField])] || 0,
  }));
}

module.exports = { attachUserRatings };
