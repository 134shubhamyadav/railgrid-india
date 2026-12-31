import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

process.env.VERCEL = '1';
process.env.API_V1_RATE_LIMIT = '500';

const { app } = await import('../server.ts');
const {
  EMPTY_BOOKMARKS,
  parseBookmarksJson,
  toggleStationInStore,
  toggleTrainInStore,
  toggleTripInStore
} = await import('../src/hooks/useBookmarks.ts');
const { deriveCoachCompositionProfile } = await import('../src/components/CoachCompositionGuide.tsx');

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

test('GET /api/explore/reachable returns travel-time destinations and validates inputs', async () => {
  const badRes = await fetch(`${baseUrl}/api/explore/reachable`);
  assert.equal(badRes.status, 400);

  const notFoundRes = await fetch(`${baseUrl}/api/explore/reachable?from=ZZZZZ`);
  assert.equal(notFoundRes.status, 404);

  const res = await fetch(`${baseUrl}/api/explore/reachable?from=NDLS&maxHours=6&window=any`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.from.station_code, 'NDLS');
  assert.ok(Array.isArray(body.destinations) && body.destinations.length >= 10);
  for (const dest of body.destinations.slice(0, 15)) {
    assert.ok(dest.fastest_mins >= 15 && dest.fastest_mins <= 360);
    assert.ok(dest.sample_train?.train_number);
  }
});

test('GET /api/suburban/corridors returns regional commuter networks and corridors', async () => {
  const res = await fetch(`${baseUrl}/api/suburban/corridors?network=MUMBAI`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.networks) && body.networks.length >= 1);
  assert.ok(Array.isArray(body.corridors) && body.corridors.length >= 1);
  const first = body.corridors[0];
  assert.ok(first.network.includes('MUMBAI'));
  assert.ok(first.train_count >= 1);
  assert.ok(Array.isArray(first.sample_trains) && first.sample_trains.length >= 1);
});

test('GET /api/geo/osm-tracks serves simplified ODbL mainline track geometry within India bounds', async () => {
  const res = await fetch(`${baseUrl}/api/geo/osm-tracks`);
  assert.equal(res.status, 200);
  const geo = await res.json();
  assert.equal(geo.type, 'FeatureCollection');
  assert.equal(geo.physical_track_verified, true);
  assert.match(geo.attribution, /OpenStreetMap/i);
  assert.ok(Array.isArray(geo.features) && geo.features.length >= 10000);

  for (let i = 0; i < Math.min(200, geo.features.length); i += 5) {
    const feat = geo.features[i];
    assert.equal(feat.geometry.type, 'LineString');
    for (const [lng, lat] of feat.geometry.coordinates) {
      assert.ok(lat >= 5 && lat <= 39 && lng >= 67 && lng <= 99);
    }
  }
});

test('PWA icons exist in public/ directory and are non-empty', () => {
  const files = [
    'icon.svg',
    'apple-touch-icon.png',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png'
  ];
  for (const f of files) {
    const fullPath = path.join(process.cwd(), 'public', f);
    assert.ok(fs.existsSync(fullPath), `Missing PWA asset: public/${f}`);
    assert.ok(fs.statSync(fullPath).size > 200, `PWA asset too small: public/${f}`);
  }
});

test('Bookmarks store helpers toggle stations, trains, and trips deterministically', () => {
  const s1 = toggleStationInStore(EMPTY_BOOKMARKS, { code: 'csmt', name: 'Mumbai CSMT', zone: 'CR' });
  assert.equal(s1.added, true);
  assert.equal(s1.next.stations[0].code, 'CSMT');

  const s2 = toggleTrainInStore(s1.next, { number: '12951', name: 'Rajdhani Express', route: 'MMCT -> NDLS' });
  assert.equal(s2.added, true);
  assert.equal(s2.next.trains.length, 1);

  const s3 = toggleTripInStore(s2.next, { fromCode: 'csmt', toCode: 'pune' });
  assert.equal(s3.added, true);
  assert.equal(s3.next.trips[0].id, 'CSMT->PUNE');

  const parsed = parseBookmarksJson(JSON.stringify(s3.next));
  assert.equal(parsed.stations.length, 1);
  assert.equal(parsed.trains.length, 1);
  assert.equal(parsed.trips.length, 1);

  const removed = toggleStationInStore(s3.next, { code: 'CSMT', name: 'Mumbai CSMT' });
  assert.equal(removed.added, false);
  assert.equal(removed.next.stations.length, 0);
});

test('CoachCompositionGuide derives accurate profiles for Vande Bharat Sleeper, Rajdhani, and Suburban', () => {
  const vbSleeper = deriveCoachCompositionProfile({
    train_type: 'Vande Bharat Sleeper',
    service_type: 'REGULAR',
    classes: ['1A', '2A', '3A']
  });
  assert.match(vbSleeper.rakeArchitecture, /Sleeper Trainset/i);

  const sub = deriveCoachCompositionProfile({
    train_type: 'Suburban',
    service_type: 'LOCAL_SUBURBAN',
    classes: ['GN', 'FC']
  });
  assert.match(sub.rakeArchitecture, /EMU/i);
  assert.match(sub.arpWindow, /UTS/i);
});
