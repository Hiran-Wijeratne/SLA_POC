const axios = require('axios');
const config = require('../../config');
const { getToken } = require('./tokenManager');
const { onemapBreaker } = require('./circuitBreaker');
const logger = require('../../utils/logger');

// OneMap routing API endpoint paths per mode
const ROUTE_ENDPOINTS = {
  walk: '/api/public/routingsvc/route',
  cycle: '/api/public/routingsvc/route',
  drive: '/api/public/routingsvc/route',
  transit: '/api/public/routingsvc/route',
};

// OneMap route type values
const ROUTE_TYPES = {
  walk: 'walk',
  cycle: 'cycle',
  drive: 'drive',
  transit: 'pt', // public transport
};

/**
 * Get a route between two points for a given transport mode.
 *
 * @param {number} fromLat
 * @param {number} fromLng
 * @param {number} toLat
 * @param {number} toLng
 * @param {string} mode - 'walk', 'cycle', or 'transit'
 */
async function getRoute(fromLat, fromLng, toLat, toLng, mode = 'walk') {
  if (!ROUTE_TYPES[mode]) {
    throw new Error(`Invalid route mode: ${mode}. Use walk, cycle, drive, or transit.`);
  }

  return onemapBreaker.call(async () => {
    const token = await getToken();

    const params = {
      start: `${fromLat},${fromLng}`,
      end: `${toLat},${toLng}`,
      routeType: ROUTE_TYPES[mode],
    };

    // Drive mode requires date/time for traffic-aware routing
    if (mode === 'drive') {
      const now = new Date();
      params.date = formatDate(now);
      params.time = formatTime(now);
    }

    // Public transport requires date/time and additional params
    if (mode === 'transit') {
      const now = new Date();
      params.date = formatDate(now);
      params.time = formatTime(now);
      params.mode = 'TRANSIT';
      params.maxWalkDistance = 1000;
      params.numItineraries = 3;
    }

    const endpoint = ROUTE_ENDPOINTS[mode];
    const url = `${config.onemap.baseUrl}${endpoint}`;

    logger.info(`OneMap Route: ${mode} from (${fromLat},${fromLng}) to (${toLat},${toLng})`);

    const response = await axios.get(url, {
      params,
      headers: { Authorization: token },
      timeout: 15000,
    });

    return formatRouteResponse(response.data, mode);
  });
}

/**
 * Format the raw OneMap response into a clean structure.
 */
function formatRouteResponse(data, mode) {
  if (mode === 'transit') {
    return formatTransitResponse(data);
  }

  return formatWalkCycleResponse(data, mode);
}

function formatWalkCycleResponse(data, mode) {
  // OneMap returns route_geometry, route_instructions, route_summary
  const summary = data.route_summary || {};
  const instructions = data.route_instructions || [];
  const geometry = data.route_geometry || '';

  return {
    mode,
    totalDistance: summary.total_distance || 0,
    totalDistanceFormatted: formatDistance(summary.total_distance || 0),
    totalTime: summary.total_time || 0,
    totalTimeFormatted: formatDuration(summary.total_time || 0),
    startName: summary.start_point || '',
    endName: summary.end_point || '',
    steps: instructions.map((step) => ({
      instruction: step[9] || '',
      road: step[1] || '',
      distance: step[2] || 0,
    })),
    geometry, // encoded polyline for map display
    raw: data, // keep raw response for debugging
  };
}

function formatTransitResponse(data) {
  const plan = data.plan || {};
  const itineraries = (plan.itineraries || []).map((itin) => ({
    duration: itin.duration,
    durationFormatted: formatDuration(Math.round(itin.duration)),
    startTime: new Date(itin.startTime).toISOString(),
    endTime: new Date(itin.endTime).toISOString(),
    walkDistance: Math.round(itin.walkDistance || 0),
    transfers: itin.transfers,
    legs: (itin.legs || []).map((leg) => ({
      mode: leg.mode,
      from: leg.from?.name || '',
      to: leg.to?.name || '',
      distance: Math.round(leg.distance || 0),
      duration: Math.round((leg.duration || 0) / 1000),
      route: leg.route || '',
      numStops: leg.numIntermediateStops || 0,
      geometry: leg.legGeometry?.points || '',
    })),
  }));

  return {
    mode: 'transit',
    itineraries,
    raw: data,
  };
}

function formatDistance(meters) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

function formatDuration(seconds) {
  if (seconds >= 3600) {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.round((seconds % 3600) / 60);
    return `${hrs}h ${mins}m`;
  }
  return `${Math.round(seconds / 60)} min`;
}

function formatDate(date) {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${mm}-${dd}-${yyyy}`;
}

function formatTime(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

module.exports = { getRoute };
