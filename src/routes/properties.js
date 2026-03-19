const express = require('express');
const { db } = require('../db');
const { properties } = require('../db/schema');
const { eq } = require('drizzle-orm');

const router = express.Router();

/**
 * GET /api/properties
 * List all properties, optionally filtered by region.
 */
router.get('/properties', async (req, res, next) => {
  try {
    const { region } = req.query;

    let result = await db.select().from(properties).orderBy(properties.id);

    if (region) {
      result = result.filter(
        (p) => p.region.toLowerCase() === region.toLowerCase()
      );
    }

    res.json({ total: result.length, properties: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/properties/:id
 * Get a single property.
 */
router.get('/properties/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    const [property] = await db.select().from(properties).where(eq(properties.id, id));

    if (!property) {
      return res.status(404).json({ error: `Property ${id} not found.` });
    }

    res.json(property);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
