import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

process.env.VERCEL = '1';
process.env.API_V1_RATE_LIMIT = '500';

const { app } = await import('../server.ts');
const { computeStationPlatformCongestion } = await import('../server/services/stationCongestionService.ts');
const { createLogger } = await import('../server/utils/logger.ts');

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

test('Health and readiness endpoints (/health, /healthz, /api/health, /api/v1/health) respond 200 with dataset counts', async () => {
  for (const endpoint of ['/health', '/healthz', '/api/health', '/api/v1/health']) {
    const res = await fetch(`${baseUrl}${endpoint}`);
    assert.equal(res.status, 200, `${endpoint} should return 200`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'), `${endpoint} must emit X-Request-Id`);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.ok(body.counts.stations >= 9000);
    assert.ok(body.counts.trains >= 5000);
  }
});

test('X-Request-Id header echoes valid caller IDs and rejects invalid ones with fresh UUID', async () => {
  const validId = 'ci-probe-req-12345';
  const res1 = await fetch(`${baseUrl}/health`, {
    headers: { 'X-Request-Id': validId }
  });
  assert.equal(res1.headers.get('x-request-id'), validId);

  const res2 = await fetch(`${baseUrl}/health`, {
    headers: { 'X-Request-Id': 'invalid<script>' }
  });
  const echoed = res2.headers.get('x-request-id');
  assert.ok(echoed && echoed !== 'invalid<script>');
  assert.match(echoed, /^[0-9a-f-]{36}$/i);
});

test('Input validation rejects malformed parameters, out-of-bounds coordinates, and bad artifact paths', async () => {
  const badNearby = await fetch(`${baseUrl}/api/stations/nearby?lat=250&lng=77`);
  assert.equal(badNearby.status, 400);

  const nanNearby = await fetch(`${baseUrl}/api/stations/nearby?lat=abc&lng=77`);
  assert.equal(nanNearby.status, 400);

  const badStation = await fetch(`${baseUrl}/api/stations/NDLS$`);
  assert.equal(badStation.status, 400);

  const badTrain = await fetch(`${baseUrl}/api/trains/12951$`);
  assert.equal(badTrain.status, 400);

  const badGps = await fetch(`${baseUrl}/api/live/gps-snap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trainNumber: '12951', latitude: 95, longitude: 77 })
  });
  assert.equal(badGps.status, 400);

  const badExport = await fetch(`${baseUrl}/api/export/..secret..%21`);
  assert.equal(badExport.status, 400);
});

test('.env.example documents and uncomments every runtime process.env variable referenced in source', () => {
  const envExample = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
  const definedVars = new Set(
    envExample
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => line.split('=')[0].trim())
  );

  const dirsToScan = [
    path.join(process.cwd(), 'server.ts'),
    path.join(process.cwd(), 'server'),
    path.join(process.cwd(), 'scripts')
  ];

  const referencedVars = new Set();
  const collectFiles = (targetPath) => {
    const stat = fs.statSync(targetPath);
    if (stat.isFile()) {
      const text = fs.readFileSync(targetPath, 'utf8');
      for (const m of text.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
        referencedVars.add(m[1]);
      }
    } else if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(targetPath)) {
        collectFiles(path.join(targetPath, entry));
      }
    }
  };
  for (const p of dirsToScan) collectFiles(p);

  for (const envVar of referencedVars) {
    assert.ok(definedVars.has(envVar), `Missing uncommented variable ${envVar} in .env.example`);
  }
});

test('computeStationPlatformCongestion accurately calculates index, tier, peak/quiet windows, and concurrent platforms', () => {
  const empty = computeStationPlatformCongestion([], [], 0);
  assert.equal(empty.congestion_index, 0);
  assert.equal(empty.congestion_tier, 'LOW');
  assert.equal(empty.hourly_bins.length, 24);
  assert.equal(empty.estimated_concurrent_platforms_peak, 0);

  const busyHalts = Array.from({ length: 45 }, (_, i) => ({
    arrival: i < 20 ? '08:15' : '18:30',
    departure: i < 20 ? '08:25' : '18:45',
    halt_duration_minutes: 10,
    stop_type: i % 5 === 0 ? 'ORIGIN' : 'SCHEDULED_HALT'
  }));
  const passing = Array.from({ length: 12 }, () => ({ passing_time: '18:40' }));

  const busy = computeStationPlatformCongestion(busyHalts, passing, 12);
  assert.ok(busy.congestion_index >= 50 && busy.congestion_index <= 100);
  assert.equal(busy.peak_hour, 18);
  assert.equal(busy.morning_peak_trains, 20);
  assert.equal(busy.evening_peak_trains, 25);
  assert.ok(busy.estimated_concurrent_platforms_peak >= 4);
});

test('createLogger exposes all structured logging methods cleanly', () => {
  const logger = createLogger('unit-test');
  assert.equal(typeof logger.debug, 'function');
  assert.equal(typeof logger.info, 'function');
  assert.equal(typeof logger.warn, 'function');
  assert.equal(typeof logger.error, 'function');
});
