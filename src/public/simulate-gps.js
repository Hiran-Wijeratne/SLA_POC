/* ========================================
   GPS Simulator — Bicycle Ride
   ========================================
   Paste into browser console OR load via:
   <script src="/simulate-gps.js"></script>  (before app.js)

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
    speedKmh: 15,         // cycling speed in km/h
    updateIntervalMs: 2000, // GPS update frequency
    accuracyMeters: 8,     // simulated GPS accuracy
    jitterMeters: 2,       // random position jitter for realism
  };

  // ---- Waypoints: a cycling route through Singapore ----
  // Default: Marina Bay → Gardens by the Bay → East Coast Park area
  // Override with gpsSimulator.setRoute([{lat, lng}, ...])
  let waypoints = [
    // Start: Merlion Park
    { lat: 1.28677, lng: 103.85441 },
    // Along Esplanade Drive
    { lat: 1.28900, lng: 103.85600 },
    { lat: 1.29000, lng: 103.85900 },
    // Towards Marina Barrage
    { lat: 1.28750, lng: 103.86200 },
    { lat: 1.28500, lng: 103.86500 },
    { lat: 1.28200, lng: 103.86800 },
    // Gardens by the Bay
    { lat: 1.28150, lng: 103.87100 },
    { lat: 1.28100, lng: 103.87400 },
    { lat: 1.28050, lng: 103.87700 },
    // Towards East Coast
    { lat: 1.28000, lng: 103.88000 },
    { lat: 1.27800, lng: 103.88400 },
    { lat: 1.27600, lng: 103.88800 },
    { lat: 1.27400, lng: 103.89200 },
    { lat: 1.27300, lng: 103.89600 },
    // East Coast Park
    { lat: 1.27200, lng: 103.90000 },
    { lat: 1.27100, lng: 103.90400 },
    { lat: 1.27000, lng: 103.90800 },
    { lat: 1.26900, lng: 103.91200 },
    { lat: 1.26850, lng: 103.91600 },
    { lat: 1.26800, lng: 103.92000 },
  ];

  // ---- Interpolation engine ----
  // Generates smooth intermediate points between waypoints based on speed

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
    // Add final point
    points.push(wps[wps.length - 1]);
    return points;
  }

  function addJitter(val, meters) {
    // ~1 meter ≈ 0.000009 degrees
    const deg = meters * 0.000009;
    return val + (Math.random() - 0.5) * 2 * deg;
  }

  // ---- Geolocation override ----
  let route = [];
  let currentIndex = 0;
  let paused = false;
  let intervalId = null;
  let watchCallbacks = new Map();
  let watchIdCounter = 1;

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
    if (paused) return;
    if (currentIndex >= route.length) {
      console.log(
        '%c[GPS Sim] 🏁 Route complete! Use gpsSimulator.reset() to restart.',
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
      `%c[GPS Sim] 📍 Point ${currentIndex + 1}/${route.length} (${pct}%) — ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`,
      'color: #3b82f6'
    );

    currentIndex++;
  }

  function startSimulation() {
    route = interpolateRoute(waypoints, CONFIG.speedKmh, CONFIG.updateIntervalMs);
    currentIndex = 0;
    paused = false;

    console.log(
      `%c[GPS Sim] 🚴 Starting bicycle simulation\n` +
        `  Speed: ${CONFIG.speedKmh} km/h\n` +
        `  Update interval: ${CONFIG.updateIntervalMs}ms\n` +
        `  Waypoints: ${waypoints.length}\n` +
        `  Interpolated points: ${route.length}\n` +
        `  Est. duration: ${Math.round((route.length * CONFIG.updateIntervalMs) / 1000)}s`,
      'color: #f59e0b; font-weight: bold'
    );

    if (intervalId) clearInterval(intervalId);
    intervalId = setInterval(tick, CONFIG.updateIntervalMs);
    // Emit first position immediately
    tick();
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
      } else if (waypoints.length > 0) {
        successCb(buildPosition(waypoints[0]));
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
      console.log('%c[GPS Sim] ⏸ Paused', 'color: #f59e0b');
    },
    resume() {
      paused = false;
      console.log('%c[GPS Sim] ▶ Resumed', 'color: #16a34a');
    },
    reset() {
      if (intervalId) clearInterval(intervalId);
      startSimulation();
    },
    setSpeed(kmh) {
      CONFIG.speedKmh = kmh;
      console.log(`%c[GPS Sim] 🚴 Speed set to ${kmh} km/h — reset to apply`, 'color: #3b82f6');
    },
    setRoute(newWaypoints) {
      waypoints = newWaypoints;
      console.log(`%c[GPS Sim] 🗺 Route updated (${newWaypoints.length} waypoints) — reset to apply`, 'color: #3b82f6');
    },
    jumpTo(index) {
      if (index >= 0 && index < route.length) {
        currentIndex = index;
        console.log(`%c[GPS Sim] ⏩ Jumped to point ${index}`, 'color: #3b82f6');
      }
    },
    getStatus() {
      return {
        currentIndex,
        totalPoints: route.length,
        paused,
        speedKmh: CONFIG.speedKmh,
        progress: route.length ? ((currentIndex / (route.length - 1)) * 100).toFixed(1) + '%' : '0%',
      };
    },
  };

  console.log(
    '%c[GPS Sim] ✅ GPS Simulator loaded!\n' +
      'Controls:\n' +
      '  gpsSimulator.pause()       — pause movement\n' +
      '  gpsSimulator.resume()      — resume movement\n' +
      '  gpsSimulator.reset()       — restart from beginning\n' +
      '  gpsSimulator.setSpeed(20)  — change speed (km/h)\n' +
      '  gpsSimulator.jumpTo(50)    — jump to point index\n' +
      '  gpsSimulator.getStatus()   — show current state',
    'color: #16a34a; font-weight: bold'
  );
})();
