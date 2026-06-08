const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { triggerRetrain } = require('../services/mlService');

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    console.log('Exporting ratings and triggering ML retrain…');
    const result = await triggerRetrain();
    console.log('Retrain complete:', JSON.stringify(result, null, 2));
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch((err) => {
    console.error('Retrain failed:', err.message);
    process.exit(1);
  });
