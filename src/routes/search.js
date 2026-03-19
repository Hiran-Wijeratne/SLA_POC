const express = require('express');
const { search, reverseGeocode } = require('../services/onemap/search');
const { onemapLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

/**
 * GET /api/search?q=National Gallery Singapore&page=1
 * Search for a location using OneMap.
 */
router.get('/search', onemapLimiter, async (req, res, next) => {
  try {
    const { q, page } = req.query;

    if (!q || q.trim().length === 0) {
      return res.status(400).json({ error: 'Query parameter "q" is required.' });
    }

    const results = await search(q.trim(), { pageNum: parseInt(page) || 1 });
    res.json(results);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reverse-geocode?lat=1.2897&lng=103.8517
 * Get address from GPS coordinates.
 */
router.get('/reverse-geocode', onemapLimiter, async (req, res, next) => {
  try {
    const { lat, lng } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({ error: 'Both "lat" and "lng" query parameters are required.' });
    }

    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);

    if (isNaN(parsedLat) || isNaN(parsedLng)) {
      return res.status(400).json({ error: '"lat" and "lng" must be valid numbers.' });
    }

    const results = await reverseGeocode(parsedLat, parsedLng);
    res.json({ location: { lat: parsedLat, lng: parsedLng }, results });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
