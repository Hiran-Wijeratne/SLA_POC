/* ========================================
   SLA25 Trail Explorer — Frontend
   ======================================== */

let map;
let userMarker = null;
let userCircle = null;
let routeLayer = null;
let radiusCircle = null;
let searchMarkers = [];
let destinationMarker = null;
let propertyMarkers = {};
let allProperties = [];
let selectedProperty = null;
let routeDestination = null; // {lat, lng, name}
let currentRouteMode = 'walk';
let currentRouteData = {};  // keyed by mode
let userLat = null;
let userLng = null;
let watchId = null;
let visitedProperties = new Set();
let searchDebounce = null;

// ---- Boot ----
document.addEventListener('DOMContentLoaded', () => {
  initMap();
  loadProperties();
  initSearch();
  initRegionFilter();
  startGPS();
  initSimulateButton();
  initCheckinSimButtons();
});

// ---- Map ----
function initMap() {
  map = L.map('map', {
    center: [1.3521, 103.8198],
    zoom: 12,
    zoomControl: false,
  });

  L.tileLayer('https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png', {
    detectRetina: true,
    maxZoom: 19,
    minZoom: 11,
    attribution: '<img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" style="height:20px;width:20px;"/> OneMap | Map data &copy; contributors',
  }).addTo(map);

  // Click on map to set destination
  map.on('click', (e) => {
    setDestination(e.latlng.lat, e.latlng.lng, `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`);
  });
}

// ---- GPS ----
function startGPS() {
  if (!navigator.geolocation) {
    setGPSStatus('Geolocation not supported', 'error');
    return;
  }

  setGPSStatus('Requesting location...', '');

  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      userLat = pos.coords.latitude;
      userLng = pos.coords.longitude;
      const acc = Math.round(pos.coords.accuracy);

      setGPSStatus(`${userLat.toFixed(6)}, ${userLng.toFixed(6)}  (~${acc}m)`, 'active');

      if (!userMarker) {
        const icon = L.divIcon({ className: 'user-marker', iconSize: [14, 14], iconAnchor: [7, 7] });
        userMarker = L.marker([userLat, userLng], { icon, zIndexOffset: 2000 })
          .bindTooltip('You are here', { direction: 'top', offset: [0, -10] })
          .addTo(map);
        userCircle = L.circle([userLat, userLng], {
          radius: pos.coords.accuracy,
          color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.07, weight: 1,
        }).addTo(map);
        map.flyTo([userLat, userLng], 15, { duration: 1.2 });
      } else {
        userMarker.setLatLng([userLat, userLng]);
        userCircle.setLatLng([userLat, userLng]).setRadius(pos.coords.accuracy);
      }

      refreshDistances();

      // Continuously recalculate route from current position to destination
      if (routeDestination) {
        currentRouteData = {}; // clear cache so route is recalculated from new position
        fetchRoute(currentRouteMode);
      }
    },
    (err) => {
      setGPSStatus(`GPS error: ${err.message}`, 'error');
    },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
  );
}

function setGPSStatus(text, state) {
  document.getElementById('gps-status-text').textContent = text;
  const dot = document.getElementById('gps-dot');
  dot.className = 'gps-dot';
  if (state === 'active') dot.classList.add('active');
  if (state === 'error') dot.classList.add('error');
}

function flyToUser() {
  if (userLat != null) {
    map.flyTo([userLat, userLng], 16, { duration: 0.8 });
  } else {
    toast('Waiting for GPS signal...', 'info');
  }
}

function refreshDistances() {
  renderPropertyList();
  if (selectedProperty) {
    const d = haversine(userLat, userLng, selectedProperty.lat, selectedProperty.lng);
    document.getElementById('distance-text').textContent = formatDist(d) + ' away';
    document.getElementById('detail-distance').classList.remove('hidden');
  }
}

// ---- Nearest Property ----
function goToNearest() {
  if (userLat == null) { toast('Waiting for GPS signal...', 'info'); return; }
  if (allProperties.length === 0) { toast('Properties not loaded yet', 'info'); return; }

  let nearest = null;
  let minDist = Infinity;
  allProperties.forEach((p) => {
    const d = haversine(userLat, userLng, p.lat, p.lng);
    if (d < minDist) { minDist = d; nearest = p; }
  });

  if (nearest) {
    selectProperty(nearest);
    toast(`Nearest: ${nearest.name} (${formatDist(minDist)})`, 'success');
  }
}

// ---- Properties ----
async function loadProperties() {
  try {
    const res = await fetch('/api/properties');
    const data = await res.json();
    allProperties = data.properties || [];
    renderPropertyList();
    renderPropertyMarkers();
    document.getElementById('prop-count').textContent = `(${allProperties.length})`;
  } catch (err) {
    toast('Failed to load properties', 'error');
  }
}

function getFilteredProperties() {
  const btn = document.querySelector('.region-btn.active');
  const region = btn ? btn.dataset.region : 'all';
  if (region === 'all') return allProperties;
  return allProperties.filter((p) => p.region === region);
}

function renderPropertyList() {
  const list = document.getElementById('property-list');
  const filtered = getFilteredProperties();
  list.innerHTML = '';

  // Sort by distance if we have user location
  const sorted = [...filtered];
  if (userLat != null) {
    sorted.forEach((p) => { p._dist = haversine(userLat, userLng, p.lat, p.lng); });
    sorted.sort((a, b) => a._dist - b._dist);
  }

  sorted.forEach((p) => {
    const isActive = selectedProperty && selectedProperty.id === p.id;
    const isVisited = visitedProperties.has(p.id);
    const card = document.createElement('div');
    card.className = `prop-card${isActive ? ' active' : ''}${isVisited ? ' visited' : ''}`;
    card.onclick = () => selectProperty(p);

    let distHtml = '';
    if (p._dist != null) {
      distHtml = `<span class="prop-card-distance">${formatDist(p._dist)}</span>`;
    }

    card.innerHTML = `
      <div class="prop-card-name">${p.name}</div>
      <div class="prop-card-address">${p.address}</div>
      <div class="prop-card-meta">
        <span class="region-tag">${p.region}</span>
        ${distHtml}
        ${isVisited ? '<span style="color:var(--success)">&#10003; Visited</span>' : ''}
      </div>`;
    list.appendChild(card);
  });
}

function renderPropertyMarkers() {
  // Remove old
  Object.values(propertyMarkers).forEach((m) => map.removeLayer(m));
  propertyMarkers = {};

  const filtered = getFilteredProperties();
  filtered.forEach((p) => {
    const isVisited = visitedProperties.has(p.id);
    const icon = L.divIcon({
      className: isVisited ? 'marker-visited' : 'marker-unvisited',
      iconSize: [14, 14], iconAnchor: [7, 7],
    });
    const m = L.marker([p.lat, p.lng], { icon })
      .addTo(map)
      .bindTooltip(p.name, { direction: 'top', offset: [0, -8] });
    m.on('click', () => selectProperty(p));
    propertyMarkers[p.id] = m;
  });
}

function selectProperty(prop) {
  // Clean up previous selection without nulling selectedProperty
  document.getElementById('detail-panel').classList.add('hidden');
  if (radiusCircle) { map.removeLayer(radiusCircle); radiusCircle = null; }

  selectedProperty = prop;

  // Highlight marker
  Object.entries(propertyMarkers).forEach(([id, m]) => {
    const pid = parseInt(id);
    const vis = visitedProperties.has(pid);
    const sel = pid === prop.id;
    m.setIcon(L.divIcon({
      className: sel ? 'marker-selected' : vis ? 'marker-visited' : 'marker-unvisited',
      iconSize: sel ? [18, 18] : [14, 14],
      iconAnchor: sel ? [9, 9] : [7, 7],
    }));
  });

  // Show radius
  if (radiusCircle) map.removeLayer(radiusCircle);
  radiusCircle = L.circle([prop.lat, prop.lng], {
    radius: prop.checkinRadius,
    color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.08,
    weight: 2, dashArray: '6 4',
  }).addTo(map);

  // Fly to
  map.flyTo([prop.lat, prop.lng], 16, { duration: 0.8 });

  // Show panel
  const panel = document.getElementById('detail-panel');
  panel.classList.remove('hidden');
  document.getElementById('detail-image').src = prop.imageUrl || '';
  document.getElementById('detail-region').textContent = prop.region;
  document.getElementById('detail-name').textContent = prop.name;
  document.getElementById('detail-address').textContent = prop.address;
  document.getElementById('detail-description').textContent = prop.description || '';

  if (userLat != null) {
    const d = haversine(userLat, userLng, prop.lat, prop.lng);
    document.getElementById('distance-text').textContent = formatDist(d) + ' away';
    document.getElementById('detail-distance').classList.remove('hidden');
  } else {
    document.getElementById('detail-distance').classList.add('hidden');
  }

  document.getElementById('checkin-result').textContent = '';
  document.getElementById('checkin-result').className = '';

  renderPropertyList();
}

function closeDetail() {
  document.getElementById('detail-panel').classList.add('hidden');
  if (radiusCircle) { map.removeLayer(radiusCircle); radiusCircle = null; }
  selectedProperty = null;
  // Reset markers
  Object.entries(propertyMarkers).forEach(([id, m]) => {
    const vis = visitedProperties.has(parseInt(id));
    m.setIcon(L.divIcon({
      className: vis ? 'marker-visited' : 'marker-unvisited',
      iconSize: [14, 14], iconAnchor: [7, 7],
    }));
  });
  renderPropertyList();
}

// ---- Region Filter ----
function initRegionFilter() {
  document.querySelectorAll('.region-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.region-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderPropertyList();
      renderPropertyMarkers(); // re-draw markers for filtered set
    });
  });
}

// ---- Search ----
function initSearch() {
  const input = document.getElementById('search-input');
  input.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    const q = input.value.trim();
    if (q.length < 2) { hideSearchResults(); return; }
    document.getElementById('search-clear').classList.remove('hidden');
    searchDebounce = setTimeout(() => searchOneMap(q), 350);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') clearSearch();
  });
}

async function searchOneMap(query) {
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    showSearchResults(data.results || []);
  } catch (err) {
    toast('Search failed: ' + err.message, 'error');
  }
}

let lastSearchResults = [];

function showSearchResults(results) {
  const el = document.getElementById('search-results');
  lastSearchResults = results;

  if (results.length === 0) {
    el.innerHTML = '<div class="search-result-item"><span class="text-muted">No results found</span></div>';
    el.classList.remove('hidden');
    return;
  }

  el.innerHTML = results.slice(0, 8).map((r, i) => `
    <div class="search-result-item" data-idx="${i}">
      <div class="search-result-name">${r.name || r.building || r.address}</div>
      <div class="search-result-addr">${r.address}</div>
    </div>
  `).join('');

  el.querySelectorAll('.search-result-item').forEach((item) => {
    item.addEventListener('click', () => {
      const idx = parseInt(item.dataset.idx);
      pickSearchResult(lastSearchResults[idx]);
    });
  });

  el.classList.remove('hidden');
}

function hideSearchResults() {
  document.getElementById('search-results').classList.add('hidden');
}

function pickSearchResult(r) {
  hideSearchResults();
  document.getElementById('search-input').value = r.name || r.address;

  clearSearchMarkers();
  const icon = L.divIcon({ className: 'marker-search', iconSize: [16, 16], iconAnchor: [8, 16] });
  const m = L.marker([r.lat, r.lng], { icon }).addTo(map);

  const popupContent = document.createElement('div');
  popupContent.innerHTML = `<strong>${escapeHtml(r.name || r.building)}</strong><br>${escapeHtml(r.address)}`;
  const btn = document.createElement('button');
  btn.textContent = 'Get Directions Here';
  btn.style.cssText = 'margin-top:8px;padding:6px 12px;cursor:pointer;border-radius:4px;border:1px solid #ccc;background:#1a56db;color:white;font-weight:600;';
  btn.addEventListener('click', () => {
    map.closePopup();
    setDestination(r.lat, r.lng, r.name || r.address);
  });
  popupContent.appendChild(document.createElement('br'));
  popupContent.appendChild(btn);

  m.bindPopup(popupContent).openPopup();
  searchMarkers.push(m);
  map.flyTo([r.lat, r.lng], 17, { duration: 0.8 });

  setDestination(r.lat, r.lng, r.name || r.address);
}

function clearSearch() {
  document.getElementById('search-input').value = '';
  document.getElementById('search-clear').classList.add('hidden');
  hideSearchResults();
  clearSearchMarkers();
}

function clearSearchMarkers() {
  searchMarkers.forEach((m) => map.removeLayer(m));
  searchMarkers = [];
}

// ---- Routing ----
function setDestination(lat, lng, name) {
  routeDestination = { lat, lng, name: name || 'Selected location' };
  currentRouteData = {};

  // Show destination marker
  if (destinationMarker) map.removeLayer(destinationMarker);
  const icon = L.divIcon({ className: 'marker-destination', iconSize: [16, 16], iconAnchor: [8, 8] });
  destinationMarker = L.marker([lat, lng], { icon })
    .addTo(map)
    .bindTooltip(routeDestination.name, { direction: 'top', offset: [0, -10] });

  // Always show route bar
  document.getElementById('route-bar').classList.remove('hidden');

  if (userLat == null) {
    // Show waiting state in route bar — route will auto-fetch when GPS arrives
    document.getElementById('route-bar-distance').textContent = '';
    document.getElementById('route-bar-time').textContent = 'Waiting for GPS signal...';
    document.getElementById('route-bar-transit-detail').classList.add('hidden');
    document.getElementById('route-bar-steps').classList.add('hidden');
    toast('Route will calculate once GPS is available', 'info');
    return;
  }

  fetchRoute(currentRouteMode);
}

function routeToSelected() {
  if (!selectedProperty) return;
  const prop = selectedProperty;
  // Hide detail panel and clean up radius, but keep selectedProperty intact
  document.getElementById('detail-panel').classList.add('hidden');
  if (radiusCircle) { map.removeLayer(radiusCircle); radiusCircle = null; }
  setDestination(prop.lat, prop.lng, prop.name);
}

function switchRouteMode(mode) {
  currentRouteMode = mode;
  document.querySelectorAll('.rmode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  document.getElementById('route-bar-steps').classList.add('hidden');

  // Use cached data if available, otherwise fetch
  if (currentRouteData[mode]) {
    displayRoute(currentRouteData[mode], mode);
  } else {
    fetchRoute(mode);
  }
}

async function fetchRoute(mode) {
  if (!routeDestination || userLat == null) return;

  // Loading state — update text of existing spans instead of replacing innerHTML
  document.getElementById('route-bar-distance').textContent = '...';
  document.getElementById('route-bar-time').textContent = 'Calculating...';
  document.getElementById('route-bar-transit-detail').classList.add('hidden');
  document.getElementById('route-bar-steps').classList.add('hidden');

  try {
    const url = `/api/route?mode=${mode}&fromLat=${userLat}&fromLng=${userLng}&toLat=${routeDestination.lat}&toLng=${routeDestination.lng}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Route failed');

    currentRouteData[mode] = data;
    displayRoute(data, mode);
  } catch (err) {
    document.getElementById('route-bar-distance').textContent = 'Error';
    document.getElementById('route-bar-time').textContent = err.message;
  }
}

function displayRoute(data, mode) {
  // Draw on map
  if (routeLayer) map.removeLayer(routeLayer);

  if (mode === 'transit' && data.itineraries) {
    displayTransitRoute(data);
  } else {
    displayWalkCycleRoute(data, mode);
  }
}

function displayWalkCycleRoute(data, mode) {
  const distEl = document.getElementById('route-bar-distance');
  const timeEl = document.getElementById('route-bar-time');
  const modeLabels = { walk: 'Walking', cycle: 'Cycling', drive: 'Driving' };
  const modeColors = { walk: '#3b82f6', cycle: '#16a34a', drive: '#f59e0b' };

  distEl.textContent = `${data.totalDistanceFormatted || 'N/A'}`;
  timeEl.textContent = `${data.totalTimeFormatted || 'N/A'} (${modeLabels[mode] || mode})`;

  document.getElementById('route-bar-transit-detail').classList.add('hidden');
  if (transitLayerGroup) { map.removeLayer(transitLayerGroup); transitLayerGroup = null; }

  // Draw polyline
  if (data.geometry) {
    try {
      const coords = decodePolyline(data.geometry);
      routeLayer = L.polyline(coords, {
        color: modeColors[mode] || '#3b82f6',
        weight: 5, opacity: 0.85,
      }).addTo(map);
      map.fitBounds(routeLayer.getBounds(), { padding: [80, 80] });
    } catch (e) { /* ignore decode errors */ }
  }

  // Steps
  const stepsEl = document.getElementById('route-bar-steps');
  if (data.steps && data.steps.length > 0) {
    stepsEl.innerHTML = data.steps.map((s) =>
      `<div class="route-step">${s.instruction} — <strong>${s.road}</strong> (${s.distance}m)</div>`
    ).join('');
  } else {
    stepsEl.innerHTML = '<div class="text-muted">No step-by-step data available.</div>';
  }
}

let transitLayerGroup = null;

function displayTransitRoute(data) {
  const distEl = document.getElementById('route-bar-distance');
  const timeEl = document.getElementById('route-bar-time');
  const transitEl = document.getElementById('route-bar-transit-detail');
  const stepsEl = document.getElementById('route-bar-steps');

  if (!data.itineraries || data.itineraries.length === 0) {
    distEl.textContent = 'No route found';
    timeEl.textContent = '';
    transitEl.classList.add('hidden');
    return;
  }

  // Show summary for first itinerary
  distEl.textContent = `${data.itineraries.length} options`;
  timeEl.textContent = `${data.itineraries[0].durationFormatted} - ${data.itineraries[data.itineraries.length - 1].durationFormatted}`;

  // Build clickable itinerary cards
  transitEl.classList.remove('hidden');
  transitEl.innerHTML = '';

  data.itineraries.forEach((itin, idx) => {
    const card = document.createElement('div');
    card.className = 'transit-option' + (idx === 0 ? ' active' : '');
    card.dataset.idx = idx;

    // Build summary line: e.g. "NS → DT  31 min  1 transfer"
    const modeChain = itin.legs
      .filter((l) => l.mode !== 'WALK')
      .map((l) => {
        const cls = l.mode === 'BUS' ? 'bus' : 'rail';
        return `<span class="transit-mode-badge ${cls}">${l.mode === 'BUS' ? l.route : l.route || l.mode}</span>`;
      })
      .join(' <span style="color:var(--text-muted)">→</span> ');

    card.innerHTML = `
      <div class="transit-option-header">
        <div class="transit-option-modes">${modeChain}</div>
        <div class="transit-option-time">${itin.durationFormatted}</div>
      </div>
      <div class="transit-option-detail">
        ${itin.transfers} transfer${itin.transfers !== 1 ? 's' : ''} · ${Math.round(itin.walkDistance)}m walk
      </div>
      <div class="transit-option-legs">
        ${itin.legs.map((leg) => {
          const cls = leg.mode === 'BUS' ? 'bus' : leg.mode === 'WALK' ? 'walk' : 'rail';
          const dur = leg.duration > 60 ? Math.round(leg.duration / 60) + ' min' : leg.duration + 's';
          return `<div class="transit-leg">
            <span class="transit-mode-badge ${cls}">${leg.mode}</span>
            ${leg.route ? '<strong>' + leg.route + '</strong>' : ''}
            <span>${leg.from} → ${leg.to}</span>
            <span class="transit-leg-dur">${dur}</span>
          </div>`;
        }).join('')}
      </div>
    `;

    card.addEventListener('click', () => {
      // Highlight active
      transitEl.querySelectorAll('.transit-option').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
      // Draw this itinerary
      drawTransitItinerary(itin);
      // Update top summary
      distEl.textContent = `Option ${idx + 1} of ${data.itineraries.length}`;
      timeEl.textContent = `${itin.durationFormatted} (${itin.transfers} transfer${itin.transfers !== 1 ? 's' : ''})`;
    });

    transitEl.appendChild(card);
  });

  // Draw first itinerary on map by default
  drawTransitItinerary(data.itineraries[0]);

  // Steps
  stepsEl.innerHTML = data.itineraries[0].legs.map((leg) => {
    const dur = leg.duration > 60 ? Math.round(leg.duration / 60) + ' min' : leg.duration + 's';
    return `<div class="route-step"><strong>${leg.mode}</strong>${leg.route ? ' ' + leg.route : ''}: ${leg.from} → ${leg.to} (${dur})</div>`;
  }).join('');
}

function drawTransitItinerary(itin) {
  // Clear old
  if (routeLayer) { map.removeLayer(routeLayer); routeLayer = null; }
  if (transitLayerGroup) { map.removeLayer(transitLayerGroup); }

  const layers = [];
  const allCoords = [];

  const MODE_COLORS = {
    WALK: '#94a3b8',
    BUS: '#16a34a',
    SUBWAY: '#dc2626',
    RAIL: '#dc2626',
    TRAM: '#f59e0b',
  };

  itin.legs.forEach((leg) => {
    if (!leg.geometry) return;
    try {
      const coords = decodePolyline(leg.geometry);
      if (coords.length === 0) return;
      allCoords.push(...coords);

      const color = MODE_COLORS[leg.mode] || '#3b82f6';
      const isDashed = leg.mode === 'WALK';

      const line = L.polyline(coords, {
        color,
        weight: isDashed ? 4 : 6,
        opacity: 0.85,
        dashArray: isDashed ? '8 6' : null,
      });
      layers.push(line);

      // Add circle markers at stops
      const start = coords[0];
      const end = coords[coords.length - 1];
      layers.push(L.circleMarker(start, { radius: 5, color, fillColor: 'white', fillOpacity: 1, weight: 2 }));
      layers.push(L.circleMarker(end, { radius: 5, color, fillColor: 'white', fillOpacity: 1, weight: 2 }));
    } catch (e) { /* skip bad geometry */ }
  });

  if (layers.length > 0) {
    transitLayerGroup = L.layerGroup(layers).addTo(map);
    if (allCoords.length > 0) {
      map.fitBounds(L.latLngBounds(allCoords), { padding: [60, 60] });
    }
  }
}

function toggleRouteSteps() {
  const el = document.getElementById('route-bar-steps');
  el.classList.toggle('hidden');
}

function clearRoute() {
  document.getElementById('route-bar').classList.add('hidden');
  document.getElementById('route-bar-steps').classList.add('hidden');
  document.getElementById('route-bar-transit-detail').classList.add('hidden');
  if (routeLayer) { map.removeLayer(routeLayer); routeLayer = null; }
  if (transitLayerGroup) { map.removeLayer(transitLayerGroup); transitLayerGroup = null; }
  if (destinationMarker) { map.removeLayer(destinationMarker); destinationMarker = null; }
  routeDestination = null;
  currentRouteData = {};
}

function openOnemapNav() {
  if (!routeDestination) return;
  const url = `https://www.onemap.gov.sg/main/v2/?lat=${routeDestination.lat}&lng=${routeDestination.lng}&z=17`;
  window.open(url, '_blank');
}

// ---- Check-In ----
async function gpsCheckin() {
  if (!selectedProperty) return;
  if (userLat == null) { toast('Waiting for GPS signal...', 'error'); return; }

  const btn = document.getElementById('btn-checkin');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Checking in...';

  try {
    const res = await fetch('/api/checkin/gps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        propertyId: selectedProperty.id,
        lat: userLat,
        lng: userLng,
        sessionId: getSessionId(),
      }),
    });

    const data = await res.json();
    const cr = document.getElementById('checkin-result');

    if (data.success) {
      cr.className = 'success';
      cr.innerHTML = `<strong>&#10003; ${data.message}</strong><br>Distance: ${data.distance}`;
      visitedProperties.add(selectedProperty.id);
      renderPropertyMarkers();
      renderPropertyList();
      toast(`Checked in to ${selectedProperty.name}!`, 'success');
    } else {
      cr.className = 'fail';
      cr.innerHTML = `<strong>&#10007; ${data.message}</strong><br>You are ${data.distance} away (need within ${data.requiredRadius})`;
    }
  } catch (err) {
    toast('Check-in error: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '&#128205; GPS Check-In';
  }
}

// ---- Stress Test ----
function openStressModal() { document.getElementById('stress-modal').classList.remove('hidden'); }
function closeStressModal() { document.getElementById('stress-modal').classList.add('hidden'); }

function switchStressTab(tab) {
  document.querySelectorAll('.stress-tab').forEach((t) => t.classList.remove('active'));
  document.querySelectorAll('.stress-tab-content').forEach((c) => c.classList.add('hidden'));
  document.querySelector(`.stress-tab[onclick*="${tab}"]`).classList.add('active');
  document.getElementById(`tab-${tab}`).classList.remove('hidden');
  if (tab === 'history') loadStressHistory();
}

async function runBurstTest() {
  const count = parseInt(document.getElementById('burst-count').value) || 10;
  const btn = document.getElementById('btn-burst');
  const el = document.getElementById('burst-results');
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Running...';
  el.innerHTML = '<p class="text-muted">Firing ' + count + ' concurrent requests...</p>';

  try {
    const res = await fetch(`/api/stress-test?count=${count}`);
    const data = await res.json();
    const s = data.summary;
    const rate = Math.round((s.successful / s.totalCalls) * 100);
    el.innerHTML = `
      <div class="stress-summary">
        <div class="stress-stat"><div class="stress-stat-value info">${s.totalCalls}</div><div class="stress-stat-label">Total</div></div>
        <div class="stress-stat"><div class="stress-stat-value good">${s.successful}</div><div class="stress-stat-label">Success</div></div>
        <div class="stress-stat"><div class="stress-stat-value ${s.failed > 0 ? 'bad' : 'good'}">${s.failed}</div><div class="stress-stat-label">Failed</div></div>
        <div class="stress-stat"><div class="stress-stat-value info">${s.avgMs}ms</div><div class="stress-stat-label">Avg Time</div></div>
      </div>
      <div class="verdict ${s.failed === 0 ? 'pass' : 'fail'}">${s.failed === 0 ? 'PASS' : 'ISSUES'} — ${rate}% success in ${s.elapsedMs}ms</div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:6px">Token: ${data.tokenInfo.hasToken ? 'Valid' : 'None'} | Circuit: ${data.circuitBreaker.state}</div>
      <table class="result-table">
        <thead><tr><th>#</th><th>Type</th><th>Detail</th><th>Result</th></tr></thead>
        <tbody>${data.results.map((r, i) => `<tr><td>${i + 1}</td><td>${r.type}</td><td>${r.type === 'search' ? r.query : (r.from + ' → ' + r.to)}</td><td class="${r.success ? 'ok' : 'err'}">${r.success ? '&#10003;' : '&#10007; ' + (r.error || '').slice(0, 40)}</td></tr>`).join('')}</tbody>
      </table>`;
  } catch (err) {
    el.innerHTML = `<div class="verdict fail">Error: ${err.message}</div>`;
  } finally { btn.disabled = false; btn.textContent = 'Run Burst Test'; }
}

async function runContinuousTest() {
  const interval = parseInt(document.getElementById('cont-interval').value) || 5;
  const duration = parseInt(document.getElementById('cont-duration').value) || 30;
  const mode = document.getElementById('cont-mode').value;
  const btn = document.getElementById('btn-cont');
  const el = document.getElementById('cont-results');
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Running (' + duration + 's)...';
  el.innerHTML = '<p class="text-muted">Running continuous route test for ' + duration + 's...</p>';

  try {
    const res = await fetch(`/api/continuous-route-test?intervalSec=${interval}&durationSec=${duration}&mode=${mode}`);
    const data = await res.json();
    const s = data.summary;
    const vc = data.verdict.startsWith('PASS') ? 'pass' : data.verdict.startsWith('CAUTION') ? 'caution' : 'fail';
    el.innerHTML = `
      <div class="stress-summary">
        <div class="stress-stat"><div class="stress-stat-value good">${s.successful}</div><div class="stress-stat-label">Success</div></div>
        <div class="stress-stat"><div class="stress-stat-value ${s.failed > 0 ? 'bad' : 'good'}">${s.failed}</div><div class="stress-stat-label">Failed</div></div>
        <div class="stress-stat"><div class="stress-stat-value info">${s.avgResponseMs}ms</div><div class="stress-stat-label">Avg</div></div>
        <div class="stress-stat"><div class="stress-stat-value warn">${s.maxResponseMs}ms</div><div class="stress-stat-label">Max</div></div>
      </div>
      <div class="verdict ${vc}">${data.verdict}</div>
      <p class="text-muted" style="font-size:0.78rem;margin-bottom:6px">Mode: ${data.config.mode} | Rate: ${s.successRate}</p>
      <table class="result-table">
        <thead><tr><th>Step</th><th>Time</th><th>Resp</th><th>Distance</th><th>Status</th></tr></thead>
        <tbody>${data.updates.map((u) => `<tr><td>${u.step}</td><td>${u.time}</td><td>${u.responseMs}ms</td><td>${u.remainingDistance || '-'}</td><td class="${u.success ? 'ok' : 'err'}">${u.success ? '&#10003;' : '&#10007;'}</td></tr>`).join('')}</tbody>
      </table>`;
  } catch (err) {
    el.innerHTML = `<div class="verdict fail">Error: ${err.message}</div>`;
  } finally { btn.disabled = false; btn.textContent = 'Run Continuous Test'; }
}

async function loadStressHistory() {
  const el = document.getElementById('history-results');
  el.innerHTML = '<p class="text-muted">Loading...</p>';
  try {
    const res = await fetch('/api/stress-test/history');
    const data = await res.json();
    if (!data.logs || data.logs.length === 0) {
      el.innerHTML = '<p class="text-muted">No history yet.</p>'; return;
    }
    el.innerHTML = data.logs.map((l) => `
      <div class="history-card">
        <div class="history-card-header">
          <span class="history-card-type">${l.testType}</span>
          <span class="history-card-date">${new Date(l.createdAt).toLocaleString()}</span>
        </div>
        <div class="history-card-stats">
          <span>Calls: <strong>${l.totalCalls}</strong></span>
          <span style="color:var(--success)">Pass: ${l.successful}</span>
          <span style="color:${l.failed > 0 ? 'var(--danger)' : 'var(--success)'}">Fail: ${l.failed}</span>
          <span>Avg: ${l.avgResponseMs}ms</span>
        </div>
      </div>`).join('');
  } catch (err) {
    el.innerHTML = '<p class="text-muted">Error: ' + err.message + '</p>';
  }
}

// ---- Polyline decoder ----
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
    pts.push([lat / 1e5, lng / 1e5]);
  }
  return pts;
}

// ---- Helpers ----
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000, toRad = (d) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDist(m) {
  return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';
}

function getSessionId() {
  let s = localStorage.getItem('sla_session');
  if (!s) { s = 'sess-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8); localStorage.setItem('sla_session', s); }
  return s;
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s || '';
  return d.innerHTML;
}

function toast(msg, type) {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = 'toast ' + (type || 'info');
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.3s'; setTimeout(() => t.remove(), 300); }, 3500);
}

// ---- GPS Simulation Demo ----
function initSimulateButton() {
  const btn = document.getElementById('btn-simulate');
  if (!btn) return;
  const active = localStorage.getItem('gps_simulate') === 'true';
  if (active) {
    btn.innerHTML = '&#9209; Stop Simulation';
    btn.classList.add('active');
  }
}

function toggleGpsSimulation() {
  const active = localStorage.getItem('gps_simulate') === 'true';
  if (active) {
    localStorage.removeItem('gps_simulate');
  } else {
    localStorage.setItem('gps_simulate', 'true');
  }
  location.reload();
}

// ---- Check-In Simulation (Demo) ----
function simulateCheckin(distanceMeters) {
  // Find Old Hill Street Police Station from loaded properties
  const target = allProperties.find((p) => p.name === 'Old Hill Street Police Station');
  const propLat = target ? target.lat : 1.2914;
  const propLng = target ? target.lng : 103.8492;
  const propName = 'Old Hill Street Police Station';

  // Place the user north of the property at the given distance
  const offsetLat = distanceMeters / 111320;
  const simLat = propLat + offsetLat;
  const simLng = propLng;

  // Store in localStorage and refresh — geolocation override picks it up
  localStorage.setItem('gps_checkin_sim', JSON.stringify({
    lat: simLat,
    lng: simLng,
    distance: distanceMeters,
    propertyName: propName,
  }));
  // Clear bike simulation if active
  localStorage.removeItem('gps_simulate');
  location.reload();
}

function stopCheckinSim() {
  localStorage.removeItem('gps_checkin_sim');
  location.reload();
}

function initCheckinSimButtons() {
  const active = localStorage.getItem('gps_checkin_sim');
  const stopBtn = document.getElementById('btn-sim-stop');
  const farBtn = document.getElementById('btn-sim-far');
  const nearBtn = document.getElementById('btn-sim-near');
  if (active && stopBtn) {
    const sim = JSON.parse(active);
    stopBtn.style.display = 'block';
    // Highlight which distance is active
    if (sim.distance >= 200) { farBtn.classList.add('active'); }
    else { nearBtn.classList.add('active'); }
  }
}
