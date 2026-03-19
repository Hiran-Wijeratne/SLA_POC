const express = require('express');
const { getRoute } = require('../services/onemap/routing');
const { onemapLimiter } = require('../middleware/rateLimiter');
const { db } = require('../db');
const { properties } = require('../db/schema');
const { eq } = require('drizzle-orm');

const router = express.Router();

/**
 * GET /api/route?mode=walk&fromLat=...&fromLng=...&toLat=...&toLng=...
 */
router.get('/route', onemapLimiter, async (req, res, next) => {
  try {
    const { mode, fromLat, fromLng, toLat, toLng } = req.query;

    const validModes = ['walk', 'cycle', 'drive', 'transit'];
    if (!mode || !validModes.includes(mode)) {
      return res.status(400).json({ error: `"mode" must be one of: ${validModes.join(', ')}` });
    }

    const coords = { fromLat, fromLng, toLat, toLng };
    for (const [key, val] of Object.entries(coords)) {
      if (!val || isNaN(parseFloat(val))) {
        return res.status(400).json({ error: `"${key}" is required and must be a number.` });
      }
    }

    const result = await getRoute(
      parseFloat(fromLat), parseFloat(fromLng),
      parseFloat(toLat), parseFloat(toLng),
      mode
    );

    if (!req.query.debug) {
      delete result.raw;
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/route/to-property/:id?mode=walk&fromLat=...&fromLng=...
 */
router.get('/route/to-property/:id', onemapLimiter, async (req, res, next) => {
  try {
    const propertyId = parseInt(req.params.id);
    const [property] = await db.select().from(properties).where(eq(properties.id, propertyId));

    if (!property) {
      return res.status(404).json({ error: `Property ${propertyId} not found.` });
    }

    const { mode, fromLat, fromLng } = req.query;
    const validModes = ['walk', 'cycle', 'drive', 'transit'];

    if (!mode || !validModes.includes(mode)) {
      return res.status(400).json({ error: `"mode" must be one of: ${validModes.join(', ')}` });
    }

    if (!fromLat || !fromLng || isNaN(parseFloat(fromLat)) || isNaN(parseFloat(fromLng))) {
      return res.status(400).json({ error: '"fromLat" and "fromLng" are required numbers.' });
    }

    const result = await getRoute(
      parseFloat(fromLat), parseFloat(fromLng),
      property.lat, property.lng,
      mode
    );

    if (!req.query.debug) {
      delete result.raw;
    }

    res.json({ property: { id: property.id, name: property.name }, route: result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
