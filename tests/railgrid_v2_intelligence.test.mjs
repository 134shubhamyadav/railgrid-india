import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

process.env.VERCEL = '1';

const { app } = await import('../server.ts');
const { computeStationPlatformCongestion } = await import('../server/services/stationCongestionService.ts');
const { StationCongestionCard } = await import('../src/components/StationCongestionCard.tsx');

async function requestJson(server, path) {
  const port = server.address().port;
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    headers: { Connection: 'close' }
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}

test('RailGrid 2.0 API v1 discovery advertises changes, reconciliation, topology, and history', async () => {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  try {
    const { status, body } = await requestJson(server, '/api/v1');
    assert.equal(status, 200);
    assert.ok(body.endpoints.changes);
    assert.ok(body.endpoints.reconciliation);
    assert.ok(body.endpoints.topology);
    assert.ok(body.endpoints.history);
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('GET /api/v1/changes returns verified events with date/category filtering and rejects bad dates', async () => {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  try {
    const all = await requestJson(server, '/api/v1/changes?limit=10');
    assert.equal(all.status, 200);
    assert.ok(all.body.pagination.total >= 600);
    assert.equal(all.body.data.length, 10);
    assert.ok(all.body.summary.by_category.TRAIN_ADDED >= 500);
    assert.ok(all.body.summary.by_category.STATION_RENAMED >= 10);

    const recent = await requestJson(server, '/api/v1/changes?since=2027-01-01&category=TRAIN_ADDED&limit=5');
    assert.equal(recent.status, 200);
    assert.ok(recent.body.pagination.total >= 500);
    assert.ok(recent.body.data.every((e) => e.detected_at >= '2027-01-01' && e.category === 'TRAIN_ADDED'));

    const bad = await requestJson(server, '/api/v1/changes?since=not-a-date');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'INVALID_DATE');
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('GET /api/v1/reconciliation enforces PROPOSAL_ONLY policy (zero auto-overwrites) and filters by issue', async () => {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  try {
    const res = await requestJson(server, '/api/v1/reconciliation?issue=missing_coords&limit=5');
    assert.equal(res.status, 200);
    assert.match(res.body.policy, /PROPOSAL_ONLY/);
    assert.equal(res.body.summary.auto_applied_count, 0);
    assert.equal(res.body.summary.by_issue.missing_coords, 139);
    assert.equal(res.body.summary.by_issue.missing_zone, 704);
    assert.equal(res.body.summary.by_issue.missing_division, 1050);
    assert.equal(res.body.summary.by_issue.coord_outlier, 1);
    assert.ok(res.body.data.every((p) => p.issue === 'missing_coords' && p.action_status === 'PROPOSED_REVIEW_REQUIRED'));

    const bad = await requestJson(server, '/api/v1/reconciliation?issue=fake_issue');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'INVALID_ISSUE');
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('GET /api/v1/topology strictly separates ODbL physical tracks from CC BY timetable sections', async () => {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  try {
    const { status, body } = await requestJson(server, '/api/v1/topology');
    assert.equal(status, 200);
    const t = body.data;
    assert.equal(t.physical_track_layer.license, 'ODbL 1.0');
    assert.equal(t.physical_track_layer.physical_track_verified, true);
    assert.equal(t.physical_track_layer.polygon_clipped_to_india_border, false);
    assert.equal(t.physical_track_layer.segment_count, 44807);

    assert.equal(t.timetable_link_layer.license, 'CC BY 4.0');
    assert.equal(t.timetable_link_layer.physical_track_verified, false);
    assert.equal(t.timetable_link_layer.undirected_section_count, 18558);
    assert.ok(Array.isArray(t.timetable_link_layer.top_junction_hubs));
    assert.ok(t.timetable_link_layer.top_junction_hubs.length > 0);
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('GET /api/v1/history serves 2,233 retained historical trains and station renamings', async () => {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  try {
    const all = await requestJson(server, '/api/v1/history?kind=all&limit=10');
    assert.equal(all.status, 200);
    assert.equal(all.body.summary.historical_trains_total, 2233);
    assert.ok(all.body.summary.station_renamings_total > 0);
    assert.ok(all.body.data.every((t) => t.train_status === 'HISTORICAL'));
    assert.ok(Array.isArray(all.body.station_renamings));

    const renames = await requestJson(server, '/api/v1/history?kind=renamings');
    assert.equal(renames.status, 200);
    assert.ok(renames.body.data.length > 0);

    const bad = await requestJson(server, '/api/v1/history?kind=invalid');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'INVALID_KIND');
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('Scheduled Station Activity Index copy clearly distinguishes timetable movement from live occupancy', () => {
  const metrics = computeStationPlatformCongestion(
    [{ arrival: '08:10', departure: '08:15', halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' }],
    [{ passing_time: '08:40' }]
  );
  assert.match(metrics.methodology_note, /Scheduled Station Activity Index/);
  assert.match(metrics.methodology_note, /not actual platform occupancy/i);

  const html = renderToStaticMarkup(
    React.createElement(StationCongestionCard, { stationCode: 'NDLS', congestion: metrics })
  );
  assert.match(html, /Scheduled Station Activity Index/);
  assert.doesNotMatch(html, /text-emerald-400/);
});
