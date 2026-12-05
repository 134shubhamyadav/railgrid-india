#!/usr/bin/env node
/**
 * Production / Staging Deployment Smoke Test Suite
 * Verifies live HTTP availability, JSON schema contracts, security headers,
 * rate-limit headers, and dataset manifest availability on any deployed URL.
 *
 * Usage:
 *   npm run smoke:prod
 *   RAILGRID_BASE_URL=http://localhost:3000 node scripts/smoke_test_deployment.mjs
 */
import assert from 'node:assert/strict';

const BASE_URL = (process.env.RAILGRID_BASE_URL || 'https://railgridindia.vercel.app').replace(/\/+$/, '');

async function fetchJson(pathname) {
  const url = `${BASE_URL}${pathname}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response from ${url} (HTTP ${res.status}): ${text.slice(0, 160)}`);
  }
  return { res, json, url };
}

async function run() {
  const results = [];

  // 1. API v1 root & security/rate-limit headers
  {
    const { res, json } = await fetchJson('/api/v1');
    assert.equal(res.status, 200, 'GET /api/v1 must return 200');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('x-ratelimit-scope'), 'X-RateLimit-Scope header required');
    assert.equal(json.api_version, '1.0.0');
    results.push({ check: '/api/v1', status: 'PASS', rate_limit_scope: res.headers.get('x-ratelimit-scope') });
  }

  // 2. Station dossier
  {
    const { res, json } = await fetchJson('/api/v1/stations/CSMT');
    assert.equal(res.status, 200);
    assert.equal(json.data.station_code, 'CSMT');
    assert.ok(json.data.halting_train_count > 0);
    results.push({ check: '/api/v1/stations/CSMT', status: 'PASS', halting_trains: json.data.halting_train_count });
  }

  // 3. Zones (18 IR zones + KRCL = 19)
  {
    const { res, json } = await fetchJson('/api/v1/zones');
    assert.equal(res.status, 200);
    assert.equal(json.count, 19);
    results.push({ check: '/api/v1/zones', status: 'PASS', count: json.count });
  }

  // 4. Train route
  {
    const { res, json } = await fetchJson('/api/v1/trains/12951/route');
    assert.equal(res.status, 200);
    assert.ok(json.data.stop_count >= 2);
    results.push({ check: '/api/v1/trains/12951/route', status: 'PASS', stops: json.data.stop_count });
  }

  // 5. Manifest & quality report
  {
    const { res: mRes, json: mJson } = await fetchJson('/api/v1/manifest');
    assert.equal(mRes.status, 200);
    assert.ok(mJson.data.artifact_count >= 13);

    const { res: qRes, json: qJson } = await fetchJson('/api/v1/quality');
    assert.equal(qRes.status, 200);
    assert.equal(qJson.data.overall_status, 'PASSED');

    const { res: vRes, json: vJson } = await fetchJson('/api/v1/verification');
    assert.equal(vRes.status, 200);
    assert.ok(vJson.data.live_hub_roster_verification.hubs_succeeded >= 20);
    results.push({
      check: '/api/v1/manifest + /quality + /verification',
      status: 'PASS',
      artifacts: mJson.data.artifact_count,
      checks: `${qJson.data.checks_passed}/${qJson.data.checks_total}`,
      live_hubs_audited: vJson.data.live_hub_roster_verification.hubs_succeeded
    });
  }

  // 6. Legacy frontend geo endpoint
  {
    const { res, json } = await fetchJson('/api/stations/geo');
    assert.equal(res.status, 200);
    assert.ok(json.count >= 9700);
    results.push({ check: '/api/stations/geo', status: 'PASS', geocoded_points: json.count });
  }

  console.log(JSON.stringify({ target: BASE_URL, status: 'PASSED', checks: results }, null, 2));
}

run().catch((err) => {
  console.error(JSON.stringify({ target: BASE_URL, status: 'FAILED', error: err.message }, null, 2));
  process.exit(1);
});
