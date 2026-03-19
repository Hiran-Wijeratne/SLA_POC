const express = require('express');
const { isWithinRadius, haversineDistance } = require('../utils/geo');
const { db } = require('../db');
const { properties, checkins } = require('../db/schema');
const { eq, desc } = require('drizzle-orm');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * POST /api/checkin/gps
 * GPS check-in. Body: { propertyId, lat, lng, sessionId }
 */
router.post('/checkin/gps', async (req, res, next) => {
  try {
    const { propertyId, lat, lng, sessionId = 'demo-user' } = req.body;

    if (!propertyId || lat == null || lng == null) {
      return res.status(400).json({ error: 'propertyId, lat, and lng are required.' });
    }

    const [property] = await db.select().from(properties).where(eq(properties.id, propertyId));
    if (!property) {
      return res.status(404).json({ error: `Property ${propertyId} not found.` });
    }

    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);

    if (isNaN(parsedLat) || isNaN(parsedLng)) {
      return res.status(400).json({ error: 'lat and lng must be valid numbers.' });
    }

    const check = isWithinRadius(
      parsedLat, parsedLng,
      property.lat, property.lng,
      property.checkinRadius
    );

    // Persist to DB
    await db.insert(checkins).values({
      propertyId: property.id,
      sessionId,
      method: 'GPS',
      lat: parsedLat,
      lng: parsedLng,
      distance: check.distance,
      success: check.within,
    });

    logger.info(`GPS Check-in: property=${property.name}, distance=${check.distance}m, success=${check.within}`);

    if (!check.within) {
      return res.status(403).json({
        success: false,
        message: `Too far from ${property.name}.`,
        distance: `${check.distance}m`,
        requiredRadius: `${check.radius}m`,
        overshoot: `${check.distance - check.radius}m too far`,
      });
    }

    res.json({
      success: true,
      message: `Checked in to ${property.name}!`,
      distance: `${check.distance}m`,
      radius: `${check.radius}m`,
      property: { id: property.id, name: property.name, region: property.region },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/checkin/qr
 * QR check-in. Body: { qrCode, sessionId }
 */
router.post('/checkin/qr', async (req, res, next) => {
  try {
    const { qrCode, sessionId = 'demo-user' } = req.body;

    if (!qrCode || typeof qrCode !== 'string') {
      return res.status(400).json({ error: 'qrCode is required.' });
    }

    const match = qrCode.match(/^SLA-PROP-(\d+)$/);
    if (!match) {
      await db.insert(checkins).values({
        sessionId,
        method: 'QR',
        success: false,
      });
      return res.status(400).json({ success: false, error: 'Invalid QR code format.' });
    }

    const propertyId = parseInt(match[1]);
    const [property] = await db.select().from(properties).where(eq(properties.id, propertyId));

    if (!property) {
      await db.insert(checkins).values({
        propertyId,
        sessionId,
        method: 'QR',
        success: false,
      });
      return res.status(404).json({ success: false, error: 'QR code does not match any property.' });
    }

    await db.insert(checkins).values({
      propertyId: property.id,
      sessionId,
      method: 'QR',
      success: true,
    });

    logger.info(`QR Check-in: property=${property.name}`);

    res.json({
      success: true,
      message: `Checked in to ${property.name} via QR code!`,
      property: { id: property.id, name: property.name, region: property.region },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/checkin/log
 * View all check-in attempts from the database.
 */
router.get('/checkin/log', async (req, res, next) => {
  try {
    const entries = await db.select().from(checkins).orderBy(desc(checkins.createdAt)).limit(100);
    const successful = entries.filter((e) => e.success).length;
    const failed = entries.filter((e) => !e.success).length;

    res.json({ total: entries.length, successful, failed, entries });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/checkin/distances?lat=...&lng=...
 * Distances from a point to all properties.
 */
router.get('/checkin/distances', async (req, res, next) => {
  try {
    const { lat, lng } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({ error: '"lat" and "lng" are required.' });
    }

    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);

    if (isNaN(parsedLat) || isNaN(parsedLng)) {
      return res.status(400).json({ error: '"lat" and "lng" must be valid numbers.' });
    }

    const allProperties = await db.select().from(properties);

    const distances = allProperties.map((p) => {
      const distance = Math.round(haversineDistance(parsedLat, parsedLng, p.lat, p.lng));
      return {
        id: p.id,
        name: p.name,
        distance: `${distance}m`,
        distanceMeters: distance,
        withinRadius: distance <= p.checkinRadius,
        checkinRadius: `${p.checkinRadius}m`,
      };
    });

    distances.sort((a, b) => a.distanceMeters - b.distanceMeters);

    res.json({ userLocation: { lat: parsedLat, lng: parsedLng }, properties: distances });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
