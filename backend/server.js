const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error(err));

app.use('/api/movies',      require('./routes/movies'));
app.use('/api/games',       require('./routes/games'));
app.use('/api/library',     require('./routes/library'));
app.use('/api/ratings',     require('./routes/ratings'));
app.use('/api/recommend',   require('./routes/recommendations'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));