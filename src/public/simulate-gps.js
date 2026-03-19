/* ========================================
   GPS Simulator — Real OneMap Route
   ========================================
   Fetches a REAL cycling route from OneMap API,
   then simulates riding along it.

   Controls (from console):
     gpsSimulator.pause()
     gpsSimulator.resume()
     gpsSimulator.setSpeed(20)   // km/h
     gpsSimulator.jumpTo(index)  // jump to waypoint
     gpsSimulator.reset()
   ======================================== */

(function () {
  'use strict';

  // ---- Configuration ----
  const CONFIG = {
    speedKmh: 15,          // cycling speed in km/h
    updateIntervalMs: 3000, // GPS update every 3s (= ~20 API calls/min for route recalc)
    accuracyMeters: 8,
    jitterMeters: 2,
    // Default route: Merlion Park → East Coast Park (real Singapore roads)
    from: { lat: 1.28677, lng: 103.85441, name: 'Merlion Park' },
    to:   { lat: 1.30109, lng: 103.88628, name: 'Kallang Leisure Park' },
    mode: 'cycle',
  };

  // ---- Polyline decoder (same as app.js) ----
  function decodePolyline(enc) {
    const pts = [];
    let i = 0, lat = 0, lng = 0;
    while (i < enc.length) {
      let b, shift = 0, result = 0;
      do { b = enc.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lat += (result & 1) ? ~(result >> 1) : (result >> 1);
      shift = 0; result = 0;
      do { b = enc.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lng += (result & 1) ? ~(result >> 1) : (result >> 1);
      pts.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return pts;
  }

  function haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Interpolate between decoded polyline points based on speed
  function interpolateRoute(wps, speedKmh, intervalMs) {
    const points = [];
    const metersPerTick = (speedKmh * 1000) / (3600000 / intervalMs);

    for (let i = 0; i < wps.length - 1; i++) {
      const from = wps[i];
      const to = wps[i + 1];
      const segDist = haversineDistance(from.lat, from.lng, to.lat, to.lng);
      const steps = Math.max(1, Math.round(segDist / metersPerTick));

      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        points.push({
          lat: from.lat + (to.lat - from.lat) * t,
          lng: from.lng + (to.lng - from.lng) * t,
        });
      }
    }
    points.push(wps[wps.length - 1]);
    return points;
  }

  function addJitter(val, meters) {
    const deg = meters * 0.000009;
    return val + (Math.random() - 0.5) * 2 * deg;
  }

  // ---- State ----
  let route = [];
  let currentIndex = 0;
  let paused = false;
  let intervalId = null;
  let watchCallbacks = new Map();
  let watchIdCounter = 1;
  let routeReady = false;

  function buildPosition(point) {
    return {
      coords: {
        latitude: addJitter(point.lat, CONFIG.jitterMeters),
        longitude: addJitter(point.lng, CONFIG.jitterMeters),
        accuracy: CONFIG.accuracyMeters + Math.random() * 4,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: (CONFIG.speedKmh * 1000) / 3600,
      },
      timestamp: Date.now(),
    };
  }

  function tick() {
    if (paused || !routeReady) return;
    if (currentIndex >= route.length) {
      console.log(
        '%c[GPS Sim] Route complete! Use gpsSimulator.reset() to restart.',
        'color: #16a34a; font-weight: bold'
      );
      clearInterval(intervalId);
      return;
    }

    const point = route[currentIndex];
    const pos = buildPosition(point);
    watchCallbacks.forEach((cb) => cb(pos));

    const pct = ((currentIndex / (route.length - 1)) * 100).toFixed(1);
    console.log(
      `%c[GPS Sim] Point ${currentIndex + 1}/${route.length} (${pct}%) — ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`,
      'color: #3b82f6'
    );

    currentIndex++;
  }

  // Fetch real route from OneMap API via our backend
  async function fetchRealRoute() {
    const { from, to, mode } = CONFIG;
    const url = `/api/route?mode=${mode}&fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}`;

    console.log(
      `%c[GPS Sim] Fetching real ${mode} route from OneMap API...\n` +
        `  From: ${from.name} (${from.lat}, ${from.lng})\n` +
        `  To:   ${to.name} (${to.lat}, ${to.lng})`,
      'color: #f59e0b; font-weight: bold'
    );

    try {
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Route fetch failed');

      if (!data.geometry) throw new Error('No route geometry returned');

      const decoded = decodePolyline(data.geometry);
      console.log(
        `%c[GPS Sim] OneMap returned route: ${data.totalDistanceFormatted}, ${data.totalTimeFormatted}, ${decoded.length} geometry points`,
        'color: #16a34a; font-weight: bold'
      );

      return decoded;
    } catch (err) {
      console.error('[GPS Sim] Failed to fetch route from OneMap:', err.message);
      console.log('%c[GPS Sim] Cannot start simulation without a real route.', 'color: #dc2626; font-weight: bold');
      return null;
    }
  }

  async function startSimulation() {
    routeReady = false;
    currentIndex = 0;
    paused = false;
    if (intervalId) clearInterval(intervalId);

    // Fetch real route from OneMap
    const decoded = await fetchRealRoute();
    if (!decoded || decoded.length === 0) return;

    // Interpolate for smooth movement at configured speed
    route = interpolateRoute(decoded, CONFIG.speedKmh, CONFIG.updateIntervalMs);
    routeReady = true;

    console.log(
      `%c[GPS Sim] Starting bicycle simulation on REAL OneMap route\n` +
        `  Speed: ${CONFIG.speedKmh} km/h\n` +
        `  Update interval: ${CONFIG.updateIntervalMs}ms (~${Math.round(60000 / CONFIG.updateIntervalMs)} API calls/min for route recalc)\n` +
        `  Route points: ${route.length}\n` +
        `  Est. duration: ${Math.round((route.length * CONFIG.updateIntervalMs) / 1000)}s`,
      'color: #f59e0b; font-weight: bold'
    );

    intervalId = setInterval(tick, CONFIG.updateIntervalMs);
    tick(); // emit first position immediately
  }

  // Override navigator.geolocation
  const fakeGeolocation = {
    watchPosition(successCb, errorCb, options) {
      const id = watchIdCounter++;
      watchCallbacks.set(id, successCb);

      // Start simulation on first watch
      if (watchCallbacks.size === 1 && !intervalId) {
        startSimulation();
      }

      return id;
    },
    clearWatch(id) {
      watchCallbacks.delete(id);
    },
    getCurrentPosition(successCb, errorCb, options) {
      if (route.length > 0 && currentIndex > 0) {
        successCb(buildPosition(route[currentIndex - 1]));
      } else {
        successCb(buildPosition(CONFIG.from));
      }
    },
  };

  Object.defineProperty(navigator, 'geolocation', {
    value: fakeGeolocation,
    writable: false,
    configurable: true,
  });

  // ---- Public API ----
  window.gpsSimulator = {
    pause() {
      paused = true;
      console.log('%c[GPS Sim] Paused', 'color: #f59e0b');
    },
    resume() {
      paused = false;
      console.log('%c[GPS Sim] Resumed', 'color: #16a34a');
    },
    reset() {
      if (intervalId) clearInterval(intervalId);
      startSimulation();
    },
    setSpeed(kmh) {
      CONFIG.speedKmh = kmh;
      console.log(`%c[GPS Sim] Speed set to ${kmh} km/h — call reset() to apply`, 'color: #3b82f6');
    },
    setTrip(fromLat, fromLng, fromName, toLat, toLng, toName, mode) {
      CONFIG.from = { lat: fromLat, lng: fromLng, name: fromName || 'Start' };
      CONFIG.to = { lat: toLat, lng: toLng, name: toName || 'End' };
      CONFIG.mode = mode || 'cycle';
      console.log(`%c[GPS Sim] Trip set: ${CONFIG.from.name} -> ${CONFIG.to.name} (${CONFIG.mode}) — call reset() to apply`, 'color: #3b82f6');
    },
    jumpTo(index) {
      if (index >= 0 && index < route.length) {
        currentIndex = index;
        console.log(`%c[GPS Sim] Jumped to point ${index}`, 'color: #3b82f6');
      }
    },
    getStatus() {
      return {
        currentIndex,
        totalPoints: route.length,
        paused,
        routeReady,
        speedKmh: CONFIG.speedKmh,
        from: CONFIG.from,
        to: CONFIG.to,
        mode: CONFIG.mode,
        progress: route.length ? ((currentIndex / (route.length - 1)) * 100).toFixed(1) + '%' : '0%',
      };
    },
  };

  console.log(
    '%c[GPS Sim] GPS Simulator loaded — will fetch real route from OneMap API\n' +
      'Controls:\n' +
      '  gpsSimulator.pause()                           — pause movement\n' +
      '  gpsSimulator.resume()                          — resume movement\n' +
      '  gpsSimulator.reset()                           — restart ride\n' +
      '  gpsSimulator.setSpeed(20)                      — change speed (km/h)\n' +
      '  gpsSimulator.setTrip(fLat,fLng,fName,tLat,tLng,tName,mode) — new trip\n' +
      '  gpsSimulator.getStatus()                       — show current state',
    'color: #16a34a; font-weight: bold'
  );
})();
