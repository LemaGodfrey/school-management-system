require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const apiRoutes = require('./routes/api');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.get('/api/health', async (req, res) => {
  try {
    await require('./config/db').query('SELECT 1');
    res.json({ success: true, status: 'ok', service: 'School Management System API', database: 'connected' });
  } catch (_) {
    res.status(503).json({ success: false, status: 'degraded', service: 'School Management System API', database: 'disconnected' });
  }
});

app.use('/api', apiRoutes);
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'A record with that value already exists' });
  }
  if (error.code === 'ECONNREFUSED' || error.code === 'ER_ACCESS_DENIED_ERROR' || error.code === 'ER_BAD_DB_ERROR') {
    return res.status(503).json({ success: false, message: 'Database unavailable. Check MySQL and backend/.env configuration.' });
  }
  res.status(500).json({ success: false, message: 'Internal server error' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`School Management System running at http://localhost:${port}`);
});

module.exports = app;
