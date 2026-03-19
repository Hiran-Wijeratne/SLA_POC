const express = require('express');
const { search } = require('../services/onemap/search');
const { getRoute } = require('../services/onemap/routing');
const { getTokenInfo } = require('../services/onemap/tokenManager');
const { onemapBreaker } = require('../services/onemap/circuitBreaker');
const { db } = require('../db');
const { properties, stressTestLogs } = require('../db/schema');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * GET /api/stress-test?count=10
 * Fires multiple rapid OneMap API calls.
 */
router.get('/stress-test', async (req, res, next) => {
  try {
    const count = Math.min(parseInt(req.query.count) || 10, 30);
    const allProperties = await db.select().from(properties);

    if (allProperties.length === 0) {
      return res.status(400).json({ error: 'No properties in database. Run npm run db:seed first.' });
    }

    logger.info(`Stress test: firing ${count} OneMap calls...`);
    const startTime = Date.now();

    const tasks = [];
    for (let i = 0; i < count; i++) {
      const prop = allProperties[i % allProperties.length];

      if (i % 2 === 0) {
        tasks.push(
          search(prop.name)
            .then((r) => ({ type: 'search', query: prop.name, success: true, results: r.totalResults }))
            .catch((e) => ({ type: 'search', query: prop.name, success: false, error: e.message }))
        );
      } else {
        const fromProp = allProperties[(i + 1) % allProperties.length];
        tasks.push(
          getRoute(fromProp.lat, fromProp.lng, prop.lat, prop.lng, 'walk')
            .then((r) => ({ type: 'route', from: fromProp.name, to: prop.name, success: true, distance: r.totalDistanceFormatted }))
            .catch((e) => ({ type: 'route', from: fromProp.name, to: prop.name, success: false, error: e.message }))
        );
      }
    }

    const settled = await Promise.all(tasks);
    const elapsed = Date.now() - startTime;
    const successful = settled.filter((r) => r.success).length;
    const failed = settled.filter((r) => !r.success).length;

    // Persist to DB
    await db.insert(stressTestLogs).values({
      testType: 'burst',
      totalCalls: count,
      successful,
      failed,
      avgResponseMs: Math.round(elapsed / count),
      maxResponseMs: elapsed,
      minResponseMs: 0,
      durationMs: elapsed,
      details: settled,
    });

    res.json({
      summary: { totalCalls: count, successful, failed, elapsedMs: elapsed, avgMs: Math.round(elapsed / count) },
      tokenInfo: getTokenInfo(),
      circuitBreaker: onemapBreaker.getStatus(),
      results: settled,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/continuous-route-test?intervalSec=5&durationSec=60&mode=walk
 * Simulates continuous routing (live navigation test).
 */
router.get('/continuous-route-test', async (req, res, next) => {
  try {
    const intervalSec = Math.max(parseInt(req.query.intervalSec) || 5, 2);
    const durationSec = Math.min(parseInt(req.query.durationSec) || 60, 120);
    const mode = req.query.mode || 'walk';

    if (!['walk', 'cycle', 'transit'].includes(mode)) {
      return res.status(400).json({ error: 'mode must be walk, cycle, or transit' });
    }

    const start = { lat: 1.2840, lng: 103.8513 };
    const dest = { lat: 1.2914, lng: 103.8492 };
    const totalSteps = Math.floor(durationSec / intervalSec);
    const results = [];

    logger.info(`Continuous route test: ${totalSteps} updates over ${durationSec}s`);

    for (let i = 0; i < totalSteps; i++) {
      const progress = i / totalSteps;
      const currentLat = start.lat + (dest.lat - start.lat) * progress;
      const currentLng = start.lng + (dest.lng - start.lng) * progress;

      const callStart = Date.now();
      try {
        const route = await getRoute(currentLat, currentLng, dest.lat, dest.lng, mode);
        results.push({
          step: i + 1, time: `${i * intervalSec}s`,
          position: { lat: +currentLat.toFixed(6), lng: +currentLng.toFixed(6) },
          success: true, responseMs: Date.now() - callStart,
          remainingDistance: route.totalDistanceFormatted || null,
          remainingTime: route.totalTimeFormatted || null,
        });
      } catch (err) {
        results.push({
          step: i + 1, time: `${i * intervalSec}s`,
          position: { lat: +currentLat.toFixed(6), lng: +currentLng.toFixed(6) },
          success: false, responseMs: Date.now() - callStart, error: err.message,
        });
      }

      if (i < totalSteps - 1) {
        await new Promise((resolve) => setTimeout(resolve, intervalSec * 1000));
      }
    }

    const successful = results.filter((r) => r.success);
    const failed = results.filter((r) => !r.success);
    const responseTimes = successful.map((r) => r.responseMs);
    const avgResponseMs = responseTimes.length ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length) : 0;
    const maxResponseMs = responseTimes.length ? Math.max(...responseTimes) : 0;
    const minResponseMs = responseTimes.length ? Math.min(...responseTimes) : 0;
    const rateLimited = failed.filter((r) => r.error && r.error.includes('429'));

    // Persist to DB
    await db.insert(stressTestLogs).values({
      testType: 'continuous',
      totalCalls: totalSteps,
      successful: successful.length,
      failed: failed.length,
      avgResponseMs,
      maxResponseMs,
      minResponseMs,
      durationMs: durationSec * 1000,
      details: results,
    });

    res.json({
      test: 'continuous-routing',
      config: { mode, intervalSec, durationSec, totalUpdates: totalSteps },
      summary: {
        successful: successful.length, failed: failed.length, rateLimited: rateLimited.length,
        successRate: `${Math.round((successful.length / totalSteps) * 100)}%`,
        avgResponseMs, minResponseMs, maxResponseMs,
      },
      verdict: failed.length === 0
        ? 'PASS - OneMap supports continuous routing at this interval'
        : rateLimited.length > 0
          ? `CAUTION - ${rateLimited.length} rate-limited responses`
          : `FAIL - ${failed.length} errors during continuous routing`,
      tokenInfo: getTokenInfo(),
      circuitBreaker: onemapBreaker.getStatus(),
      updates: results,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/stress-test/history
 * View past stress test results from DB.
 */
router.get('/stress-test/history', async (req, res, next) => {
  try {
    const { desc } = require('drizzle-orm');
    const logs = await db.select().from(stressTestLogs).orderBy(desc(stressTestLogs.createdAt)).limit(20);
    res.json({ total: logs.length, logs });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/health
 */
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    tokenInfo: getTokenInfo(),
    circuitBreaker: onemapBreaker.getStatus(),
  });
});

module.exports = router;
