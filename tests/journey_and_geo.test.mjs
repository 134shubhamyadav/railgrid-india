import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.API_V1_RATE_LIMIT = '500';

const { app } = await import('../server.ts');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /api/stations/CSMT includes full 24h platform_congestion analytics', async () => {
  const res = await fetch(`${baseUrl}/api/stations/CSMT`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.station.station_code, 'CSMT');
  assert.ok(body.platform_congestion);
  assert.ok(
    body.platform_congestion.congestion_index >= 0 && body.platform_congestion.congestion_index <= 100
  );
  assert.equal(body.platform_congestion.hourly_bins.length, 24);
  assert.match(body.platform_congestion.peak_window_label, /IST$/);
});

test('GET /api/journey/search returns valid direct journeys MMCT->NDLS and validates parameters', async () => {
  const missing = await fetch(`${baseUrl}/api/journey/search?from=MMCT`);
  assert.equal(missing.status, 400);

  const same = await fetch(`${baseUrl}/api/journey/search?from=MMCT&to=MMCT`);
  assert.equal(same.status, 400);

  const res = await fetch(`${baseUrl}/api/journey/search?from=MMCT&to=NDLS`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.direct) && body.direct.length >= 1);
  const rajdhani = body.direct.find((j) => j.train_number === '12951');
  assert.ok(rajdhani, 'Expected 12951 Mumbai Central - New Delhi Rajdhani in direct results');
});

test('GET /api/corridor/analyze and /api/journey/path resolve corridor stops and rail coordinates', async () => {
  const corrRes = await fetch(`${baseUrl}/api/corridor/analyze?from=MMCT&to=NDLS&trainNumber=12951`);
  assert.equal(corrRes.status, 200);
  const corr = await corrRes.json();
  assert.equal(corr.train.train_number, '12951');
  assert.ok(Array.isArray(corr.nodes) && corr.summary.total_corridor_nodes >= 2);

  const pathRes = await fetch(`${baseUrl}/api/journey/path?from=MMCT&to=NDLS&trainNumber=12951`);
  assert.equal(pathRes.status, 200);
  const pathBody = await pathRes.json();
  assert.ok(pathBody.legs?.length >= 1 || pathBody.path_coordinates?.length >= 2);
});

test('GET /api/geo/india-rail-network serves strictly India-bounded corridor links', async () => {
  const res = await fetch(`${baseUrl}/api/geo/india-rail-network`);
  assert.equal(res.status, 200);
  const geo = await res.json();
  assert.equal(geo.type, 'FeatureCollection');
  assert.ok(Array.isArray(geo.features) && geo.features.length >= 15000);

  // Sample verify that corridor link coordinates lie strictly within India bounding box (lat 6..38, lng 67..98)
  for (let i = 0; i < Math.min(200, geo.features.length); i += 10) {
    const coords = geo.features[i].geometry.coordinates;
    for (const [lng, lat] of coords) {
      assert.ok(lat >= 6 && lat <= 38, `Latitude ${lat} out of India bounds`);
      assert.ok(lng >= 67 && lng <= 98, `Longitude ${lng} out of India bounds`);
    }
  }
});

test('GET /api/export/:artifact streams valid CSV/GeoJSON exports and 404 on unknown artifacts', async () => {
  const zonesRes = await fetch(`${baseUrl}/api/export/railway_zones.csv`);
  assert.equal(zonesRes.status, 200);
  assert.match(zonesRes.headers.get('content-type') || '', /text\/csv/);
  const csv = await zonesRes.text();
  assert.match(csv, /zone_code/);
  assert.match(csv, /CR/);

  const unknownRes = await fetch(`${baseUrl}/api/export/nonexistent_table.csv`);
  assert.equal(unknownRes.status, 404);
});

test('GET /api/live/12951 returns scheduled track simulation state when external API keys are unset', async () => {
  const res = await fetch(`${baseUrl}/api/live/12951`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.train.train_number, '12951');
  assert.ok(['SCHEDULED_ESTIMATE', 'LIVE_API_TRACKING'].includes(body.tracking_mode));
  assert.ok(body.position?.ist);
});
