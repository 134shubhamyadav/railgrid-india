import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const expectedDatasetVersion = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'datasets', 'manifest.json'), 'utf8')
).dataset_version;

// Ensure importing server.ts does NOT start port 3000 or attempt disk writes during unit tests
process.env.VERCEL = '1';
process.env.API_V1_RATE_LIMIT = '500';

const { app } = await import('../server.ts');
const { extractTrustedClientIp } = await import('../server/routes/apiV1Router.ts');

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

test('GET /api/v1 returns discovery index with security and rate-limit headers', async () => {
  const res = await fetch(`${baseUrl}/api/v1`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-api-version'), '1.0.0');
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.equal(res.headers.get('x-ratelimit-scope'), 'process-local');
  assert.ok(Number(res.headers.get('x-ratelimit-limit')) >= 10);
  assert.equal(res.headers.get('x-powered-by'), null);

  const body = await res.json();
  assert.equal(body.api_version, '1.0.0');
  assert.match(body.dataset_version, /^\d{4}\.\d{2}\.\d{2}$/);
  assert.equal(body.dataset_version, expectedDatasetVersion);
  assert.ok(body.endpoints.stations);
});

test('GET /api/v1/stations supports pagination, zone filtering, and geocoded validation', async () => {
  const res = await fetch(`${baseUrl}/api/v1/stations?zone=CR&geocoded=true&limit=10&page=1`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.pagination.limit, 10);
  assert.equal(body.data.length, 10);
  for (const st of body.data) {
    assert.equal(st.railway_zone_code, 'CR');
    assert.equal(typeof st.latitude, 'number');
    assert.equal(typeof st.longitude, 'number');
  }

  const bad = await fetch(`${baseUrl}/api/v1/stations?geocoded=maybe`);
  assert.equal(bad.status, 400);
  const badBody = await bad.json();
  assert.equal(badBody.error.code, 'INVALID_PARAMETER');
});

test('GET /api/v1/stations/search and /api/v1/stations/:code handle valid & invalid queries', async () => {
  const missingQ = await fetch(`${baseUrl}/api/v1/stations/search`);
  assert.equal(missingQ.status, 400);

  const searchRes = await fetch(`${baseUrl}/api/v1/stations/search?q=CSMT&limit=5`);
  assert.equal(searchRes.status, 200);
  const searchBody = await searchRes.json();
  assert.ok(searchBody.count >= 1);
  assert.equal(searchBody.data[0].station_code, 'CSMT');

  const detailRes = await fetch(`${baseUrl}/api/v1/stations/CSMT`);
  assert.equal(detailRes.status, 200);
  const detail = await detailRes.json();
  assert.equal(detail.data.station_code, 'CSMT');
  assert.ok(detail.data.halting_train_count > 0);

  const notFound = await fetch(`${baseUrl}/api/v1/stations/ZZZZZZ`);
  assert.equal(notFound.status, 404);
  assert.equal((await notFound.json()).error.code, 'STATION_NOT_FOUND');
});

test('GET /api/v1/stations/search reads both old and new codes and names from station_alias_registry.json', async () => {
  const cases = [
    { q: 'Mughalsarai', expectTop: 'DDU', mustInclude: ['DDU', 'MGS'] },
    { q: 'Mughal Sarai', expectTop: 'DDU', mustInclude: ['DDU', 'MGS'] },
    { q: 'MGS', expectTop: 'MGS', mustInclude: ['MGS', 'DDU'] },
    { q: 'DDU', expectTop: 'DDU', mustInclude: ['DDU', 'MGS'] },
    { q: 'Bengaluru', expectTop: 'SBC', mustInclude: ['SBC', 'SMVB', 'BNC', 'BNCE'] },
    { q: 'Bangalore', expectTop: 'SBC', mustInclude: ['SBC', 'SMVB', 'BNC', 'BNCE'] },
    { q: 'KSR Bengaluru', expectTop: 'SBC', mustInclude: ['SBC'] },
    { q: 'Allahabad', expectTop: 'PRYJ', mustInclude: ['PRYJ', 'ALD'] },
    { q: 'Prayagraj', expectTop: 'PRYJ', mustInclude: ['PRYJ', 'ALD'] },
    { q: 'Manduadih', expectTop: 'BNRS', mustInclude: ['BNRS', 'MUV', 'BSBS'] },
    { q: 'Banaras', expectTop: 'BNRS', mustInclude: ['BNRS', 'MUV', 'BSBS'] },
    { q: 'Osmanabad', expectTop: 'DRSV', mustInclude: ['DRSV', 'UMD'] },
    { q: 'Dharashiv', expectTop: 'DRSV', mustInclude: ['DRSV', 'UMD'] },
    { q: 'Pratapgarh', expectTop: 'MBDP', mustInclude: ['MBDP', 'PBH'] },
    { q: 'Aurangabad', expectTop: 'CPSN', mustInclude: ['CPSN', 'AWB'] },
    { q: 'Chhatrapati Sambhajinagar', expectTop: 'CPSN', mustInclude: ['CPSN', 'AWB'] },
    { q: 'Habibganj', expectTop: 'RKMP', mustInclude: ['RKMP', 'HBJ'] },
    { q: 'Rani Kamalapati', expectTop: 'RKMP', mustInclude: ['RKMP', 'HBJ'] },
    { q: 'Hoshangabad', expectTop: 'NDPM', mustInclude: ['NDPM', 'HBD'] },
    { q: 'Narmadapuram', expectTop: 'NDPM', mustInclude: ['NDPM', 'HBD'] },
    { q: 'Gulbarga', expectTop: 'KLBG', mustInclude: ['KLBG', 'GR'] },
    { q: 'Kalaburagi', expectTop: 'KLBG', mustInclude: ['KLBG', 'GR'] },
    { q: 'Thrissur', expectTop: 'TCR', mustInclude: ['TCR'] },
    { q: 'Trichur', expectTop: 'TCR', mustInclude: ['TCR'] },
    { q: 'Ahmednagar', expectTop: 'ANG', mustInclude: ['ANG'] },
    { q: 'Gurugram', expectTop: 'GGN', mustInclude: ['GGN'] },
    { q: 'Elphinstone Road', expectTop: 'PBHD', mustInclude: ['PBHD', 'EPR'] },
    { q: 'Thiruvananthapuram', expectTop: 'TVC', mustInclude: ['TVC', 'TVCN'] },
    { q: 'Kochuveli', expectTop: 'TVCN', mustInclude: ['TVCN', 'KCVL'] },
    { q: 'Ooty', expectTop: 'UAM', mustInclude: ['UAM'] }
  ];

  for (const tc of cases) {
    const res = await fetch(`${baseUrl}/api/v1/stations/search?q=${encodeURIComponent(tc.q)}&limit=10`);
    assert.equal(res.status, 200, `Query failed for "${tc.q}"`);
    const body = await res.json();
    const codes = body.data.map((s) => s.station_code);
    assert.equal(codes[0], tc.expectTop, `Expected top match "${tc.expectTop}" for "${tc.q}", got: ${codes.slice(0, 5).join(', ')}`);
    for (const must of tc.mustInclude) {
      assert.ok(codes.includes(must), `Expected "${must}" in results for "${tc.q}", got: ${codes.join(', ')}`);
    }
  }

  // Punctuation-only queries must NOT match every station via empty normalized substring
  const punctRes = await fetch(`${baseUrl}/api/v1/stations/search?q=${encodeURIComponent('!@#$%^&*()')}&limit=10`);
  assert.equal(punctRes.status, 200);
  const punctBody = await punctRes.json();
  assert.equal(punctBody.count, 0);

  // Physically co-located Banaras codes (MUV/BSBS/BNRS) must return the active trains on BNRS
  for (const banarasCode of ['MUV', 'BSBS', 'BNRS']) {
    const routeRes = await fetch(`${baseUrl}/api/v1/routes?from=${banarasCode}&to=NDLS`);
    assert.equal(routeRes.status, 200);
    const routeBody = await routeRes.json();
    assert.ok(routeBody.count >= 4, `Expected >=4 direct trains from ${banarasCode} to NDLS, got ${routeBody.count}`);
  }

  // Physically co-located renamed pairs expose symmetric code_aliases while keeping BYPL != SMVB separate
  for (const [legacy, modern] of [['HBD', 'NDPM'], ['GR', 'KLBG'], ['KCVL', 'TVCN']]) {
    const stRes = await fetch(`${baseUrl}/api/v1/stations/${legacy}`);
    assert.equal(stRes.status, 200);
    const stBody = await stRes.json();
    assert.ok(stBody.data.code_aliases.includes(modern), `Expected ${legacy} code_aliases to include ${modern}`);
  }
  const byplRes = await fetch(`${baseUrl}/api/v1/stations/BYPL`);
  assert.equal(byplRes.status, 200);
  const byplBody = await byplRes.json();
  assert.ok(!byplBody.data.code_aliases.includes('SMVB'), 'BYPL must stay strictly separate from SMVB');

  // Unknown station codes on /api/journey/search must return 404 STATION_NOT_FOUND (not empty 200)
  const badJourneyRes = await fetch(`${baseUrl}/api/journey/search?from=ZZZZ&to=NDLS`);
  assert.equal(badJourneyRes.status, 404);
  const badJourneyBody = await badJourneyRes.json();
  assert.equal(badJourneyBody.code, 'STATION_NOT_FOUND');
});

test('GET /api/v1/trains, /trains/:number, and /trains/:number/route return valid structured schedules', async () => {
  const listRes = await fetch(`${baseUrl}/api/v1/trains?status=ACTIVE&day=Mon&limit=5`);
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.equal(listBody.data.length, 5);
  for (const t of listBody.data) {
    assert.equal(t.train_status, 'ACTIVE');
    assert.ok(t.operating_days.includes('Monday'));
  }

  const firstNum = listBody.data[0].train_number;
  const trainRes = await fetch(`${baseUrl}/api/v1/trains/${firstNum}`);
  assert.equal(trainRes.status, 200);
  const trainBody = await trainRes.json();
  assert.equal(trainBody.data.train_number, firstNum);
  assert.ok(trainBody.meta.fare_disclaimer.includes('NOT guaranteed live IRCTC'));

  const routeRes = await fetch(`${baseUrl}/api/v1/trains/${firstNum}/route`);
  assert.equal(routeRes.status, 200);
  const routeBody = await routeRes.json();
  assert.ok(routeBody.data.stop_count >= 2);
  assert.equal(routeBody.data.stops[0].stop_sequence, 1);

  const badDay = await fetch(`${baseUrl}/api/v1/trains?day=Funday`);
  assert.equal(badDay.status, 400);
});

test('GET /api/v1/zones, /divisions, and /routes work accurately', async () => {
  const zonesRes = await fetch(`${baseUrl}/api/v1/zones`);
  assert.equal(zonesRes.status, 200);
  const zonesBody = await zonesRes.json();
  assert.equal(zonesBody.count, 19);

  const divsRes = await fetch(`${baseUrl}/api/v1/divisions?zone=CR`);
  assert.equal(divsRes.status, 200);
  const divsBody = await divsRes.json();
  assert.ok(divsBody.count >= 4);
  for (const d of divsBody.data) assert.equal(d.zone_code, 'CR');

  const odRes = await fetch(`${baseUrl}/api/v1/routes?from=CSMT&to=PUNE&status=ACTIVE`);
  assert.equal(odRes.status, 200);
  const odBody = await odRes.json();
  assert.ok(odBody.count >= 1);

  const partialOd = await fetch(`${baseUrl}/api/v1/routes?from=CSMT`);
  assert.equal(partialOd.status, 400);
});

test('GET /api/v1/manifest, /quality, /data-sources, /openapi.yaml, and allowlisted dataset download', async () => {
  const manRes = await fetch(`${baseUrl}/api/v1/manifest`);
  assert.equal(manRes.status, 200);
  const manBody = await manRes.json();
  assert.equal(manBody.data.dataset_version, expectedDatasetVersion);
  assert.ok(manBody.data.artifact_count >= 10);

  const qualRes = await fetch(`${baseUrl}/api/v1/quality`);
  assert.equal(qualRes.status, 200);
  const qualBody = await qualRes.json();
  assert.equal(qualBody.data.overall_status, 'PASSED');
  assert.equal(qualBody.data.checks_passed, qualBody.data.checks_total);

  const verRes = await fetch(`${baseUrl}/api/v1/verification`);
  assert.equal(verRes.status, 200);
  const verBody = await verRes.json();
  assert.ok(verBody.data.live_hub_roster_verification.distinct_live_trains_observed > 1000);
  assert.ok(verBody.data.station_coordinate_verification_wikidata_cc0.matched_in_wikidata > 200);

  const srcRes = await fetch(`${baseUrl}/api/v1/data-sources`);
  assert.equal(srcRes.status, 200);

  const specRes = await fetch(`${baseUrl}/api/v1/openapi.yaml`);
  assert.equal(specRes.status, 200);
  const specTxt = await specRes.text();
  assert.ok(specTxt.includes('openapi: 3.1.0'));

  const dlRes = await fetch(`${baseUrl}/api/v1/datasets/railway_zones_json`);
  assert.equal(dlRes.status, 200);
  assert.ok(dlRes.headers.get('x-content-sha256'));

  // Security: Reject path traversal or unknown artifact IDs
  const traversal = await fetch(`${baseUrl}/api/v1/datasets/..%2Fpackage.json`);
  assert.equal(traversal.status, 404);
});

test('POST /api/v1/stations is rejected as read-only (405)', async () => {
  const res = await fetch(`${baseUrl}/api/v1/stations`, { method: 'POST' });
  assert.equal(res.status, 405);
  const body = await res.json();
  assert.equal(body.error.code, 'METHOD_NOT_ALLOWED');
});

test('extractTrustedClientIp ignores spoofed leftmost X-Forwarded-For and respects Vercel/trusted proxy headers', () => {
  const prevVercel = process.env.VERCEL;
  const prevHops = process.env.TRUST_PROXY_HOPS;
  try {
    // 1. Direct server (no VERCEL, TRUST_PROXY_HOPS=0): ignore client-spoofed X-Forwarded-For completely
    delete process.env.VERCEL;
    delete process.env.TRUST_PROXY_HOPS;
    const directIp = extractTrustedClientIp({
      headers: { 'x-forwarded-for': '203.0.113.99, 10.0.0.1' },
      socket: { remoteAddress: '::ffff:198.51.100.7' }
    });
    assert.equal(directIp, '198.51.100.7');

    // 2. Behind 1 trusted proxy: pick rightmost hop appended by proxy, NOT client-spoofed leftmost IP
    process.env.TRUST_PROXY_HOPS = '1';
    const proxyIp = extractTrustedClientIp({
      headers: { 'x-forwarded-for': '1.1.1.1, 198.51.100.25' },
      socket: { remoteAddress: '10.0.0.2' }
    });
    assert.equal(proxyIp, '198.51.100.25');

    // 3. On Vercel: prefer platform-managed x-vercel-forwarded-for over spoofable x-forwarded-for
    process.env.VERCEL = '1';
    const vercelIp = extractTrustedClientIp({
      headers: { 'x-forwarded-for': '1.2.3.4', 'x-vercel-forwarded-for': '198.51.100.42' },
      socket: { remoteAddress: '10.0.0.3' }
    });
    assert.equal(vercelIp, '198.51.100.42');
  } finally {
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
    else delete process.env.VERCEL;
    if (prevHops !== undefined) process.env.TRUST_PROXY_HOPS = prevHops;
    else delete process.env.TRUST_PROXY_HOPS;
  }
});

test('Backward compatibility: legacy /api/overview and /api/stations/geo still return 200', async () => {
  const [ov, geo] = await Promise.all([
    fetch(`${baseUrl}/api/overview`),
    fetch(`${baseUrl}/api/stations/geo`)
  ]);
  assert.equal(ov.status, 200);
  assert.equal(geo.status, 200);
  const [ovBody, geoBody] = await Promise.all([ov.json(), geo.json()]);
  assert.ok(geoBody.count >= 9742);
  assert.equal(geoBody.count, ovBody.quality_report.stations.valid_coordinates);
});
