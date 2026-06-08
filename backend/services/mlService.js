const axios = require('axios');
const mongoose = require('mongoose');
const { exportRatingsToDataFile } = require('./ratingExport');

let retrainInProgress = false;

async function getRecommendations(userId, type = 'movie') {
  const url = `${process.env.ML_API_URL}/recommend/${userId}?type=${type}`;

  const { data } = await axios.get(url, {
    headers: {
      'ngrok-skip-browser-warning': 'true',
    },
    timeout: 30000,
  });

  return data;
}

async function triggerRetrain() {
  if (retrainInProgress) {
    console.log('Retrain already in progress, skipping duplicate request');
    return { skipped: true };
  }

  retrainInProgress = true;

  try {
    if (mongoose.connection.readyState !== 1) {
      throw new Error('MongoDB is not connected');
    }

    const exportResult = await exportRatingsToDataFile();
    console.log(
      `Exported ${exportResult.totalRatings} ratings (${exportResult.mongoOverrides} from MongoDB) to ${exportResult.outputPath}`
    );

    const retrainUrl = `${process.env.ML_API_URL}/retrain`;
    const { data } = await axios.post(
      retrainUrl,
      {},
      {
        headers: {
          'ngrok-skip-browser-warning': 'true',
        },
        timeout: 120000,
      }
    );

    console.log('ML model retrained:', data);
    return { exportResult, retrain: data };
  } finally {
    retrainInProgress = false;
  }
}

module.exports = { getRecommendations, triggerRetrain };
