const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config');
const { apiLimiter } = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');
const logger = require('./utils/logger');

// Route imports
const searchRoutes = require('./routes/search');
const routeRoutes = require('./routes/route');
const checkinRoutes = require('./routes/checkin');
const propertyRoutes = require('./routes/properties');
const stressTestRoutes = require('./routes/stressTest');

const app = express();

// Security middleware — disable CSP for prototype (OneMap tiles, CDN scripts, API calls)
app.use(helmet({
  contentSecurityPolicy: false,
}));
app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'public')));

// Rate limiting on API routes
app.use('/api', apiLimiter);

// API Routes
app.use('/api', searchRoutes);
app.use('/api', routeRoutes);
app.use('/api', checkinRoutes);
app.use('/api', propertyRoutes);
app.use('/api', stressTestRoutes);

// API overview (JSON)
app.get('/api', (req, res) => {
  res.json({
    name: 'SLA25 OneMap Prototype API',
    version: '2.0.0',
    endpoints: {
      'GET  /api/health': 'Health check + OneMap service status',
      'GET  /api/properties': 'List all properties (?region=Central)',
      'GET  /api/properties/:id': 'Get a single property',
      'GET  /api/search?q=...': 'Search OneMap by keyword',
      'GET  /api/reverse-geocode?lat=...&lng=...': 'Reverse geocode coordinates',
      'GET  /api/route?mode=walk|cycle|transit&fromLat=...&fromLng=...&toLat=...&toLng=...': 'Get route',
      'GET  /api/route/to-property/:id?mode=walk&fromLat=...&fromLng=...': 'Route to property',
      'POST /api/checkin/gps': 'GPS check-in { propertyId, lat, lng, sessionId }',
      'POST /api/checkin/qr': 'QR check-in { qrCode }',
      'GET  /api/checkin/log': 'View check-in log',
      'GET  /api/checkin/distances?lat=...&lng=...': 'Distances to all properties',
      'GET  /api/stress-test?count=10': 'Burst stress test (max 30)',
      'GET  /api/continuous-route-test?intervalSec=5&durationSec=60&mode=walk': 'Continuous route test',
      'GET  /api/stress-test/history': 'Past stress test results',
    },
  });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
app.listen(config.port, () => {
  logger.info(`SLA25 Prototype running on http://localhost:${config.port}`);
  logger.info(`Frontend: http://localhost:${config.port}`);
  logger.info(`API docs: http://localhost:${config.port}/api`);
});

module.exports = app;
