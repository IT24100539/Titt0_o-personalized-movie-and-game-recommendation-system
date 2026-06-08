const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { exportRatingsToDataFile } = require('../services/ratingExport');

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    const result = await exportRatingsToDataFile();
    console.log('Export complete:', result);
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch((err) => {
    console.error('Export failed:', err.message);
    process.exit(1);
  });
