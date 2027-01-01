import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const PROC = path.join(ROOT, 'data', 'processed');
const REG = path.join(ROOT, 'datasets', 'registries');

const stations = JSON.parse(fs.readFileSync(path.join(PROC, 'stations.json'), 'utf8'));
const stByCode = new Map(stations.map((s) => [String(s.station_code).toUpperCase(), s]));
const trains = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PROC, 'trains.json.gz'))).toString('utf8'));
const routes = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PROC, 'routes.json.gz'))).toString('utf8'));
const ownershipReg = JSON.parse(fs.readFileSync(path.join(REG, 'station_ownership_registry.json'), 'utf8'));
const aliasReg = JSON.parse(fs.readFileSync(path.join(REG, 'station_alias_registry.json'), 'utf8'));

test('Stations match effective-dated ownership registry overrides', () => {
  for (const [code, ov] of Object.entries(ownershipReg.overrides)) {
    const st = stByCode.get(code);
    assert.ok(st, `Missing override station ${code}`);
    assert.equal(st.railway_zone_code, ov.zone_code, `Zone mismatch for ${code}`);
    assert.equal(st.railway_division_name, ov.division_name, `Division mismatch for ${code}`);
  }
});

test('State names normalized and ISO country codes tagged (IN/BD/NP)', () => {
  const legacy = new Set(['Orissa', 'Delhi NCT', 'Jammu and Kashmir']);
  let inCount = 0;
  let bdCount = 0;
  let npCount = 0;
  for (const st of stations) {
    assert.ok(!legacy.has(st.state), `Legacy state name remained on ${st.station_code}: ${st.state}`);
    if (st.country_code === 'IN') inCount++;
    else if (st.country_code === 'BD') bdCount++;
    else if (st.country_code === 'NP') npCount++;
    else assert.fail(`Unexpected country_code on ${st.station_code}: ${st.country_code}`);
  }
  assert.equal(inCount, 9912);
  assert.equal(bdCount, 2);
  assert.equal(npCount, 1);
});

test('Alias registry preserves all 13 legacy codes and keeps BYPL != SMVB distinct', () => {
  assert.equal(aliasReg.aliases.length, 13);
  for (const a of aliasReg.aliases) {
    const oldSt = stByCode.get(a.old_code);
    const canSt = stByCode.get(a.canonical_code);
    assert.ok(oldSt, `Legacy alias ${a.old_code} must not be deleted`);
    assert.ok(canSt, `Canonical station ${a.canonical_code} missing`);
    assert.equal(oldSt.canonical_station_code, a.canonical_code);
  }
  assert.ok(stByCode.has('BYPL'));
  assert.ok(stByCode.has('SMVB'));
  assert.notEqual(stByCode.get('BYPL').canonical_station_code, 'SMVB');
});

test('NZM station type fixed to TERMINAL and KTNA outlier flagged', () => {
  assert.equal(stByCode.get('NZM').station_type, 'TERMINAL');
  assert.equal(stByCode.get('KTNA').coordinate_status, 'OUTLIER_FLAGGED_WIKIDATA_9KM');
  assert.equal(stByCode.get('VSKP').railway_zone_code, 'SCoR');
  assert.equal(stByCode.get('RGDA').railway_zone_code, 'ECoR');
});

test('All trains carry validity metadata without fabricated end dates', () => {
  for (const t of trains) {
    assert.ok('valid_from' in t);
    assert.ok('valid_until' in t);
    assert.ok('validity_status' in t);
    assert.equal(t.valid_until, null);
  }
  assert.ok(trains.length >= 17632);
  assert.equal(trains.length, 18160);
});

test('route_traversal.json.gz and skipped_stations.json.gz match routes.json.gz 1:1', () => {
  const expectedStops = Object.values(routes).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
  const trav = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PROC, 'route_traversal.json.gz'))).toString('utf8'));
  const skipped = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PROC, 'skipped_stations.json.gz'))).toString('utf8'));
  let travStops = 0;
  let travPassing = 0;
  for (const nodes of Object.values(trav)) {
    for (const n of nodes) {
      if (n.status === 'PASSING_THROUGH') travPassing++;
      else travStops++;
    }
  }
  const skippedTotal = Object.values(skipped).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
  assert.equal(travStops, expectedStops);
  assert.equal(skippedTotal, travPassing);
  assert.ok(travPassing > 600000);
});

test('OSM track GeoJSON removes zero-length segments, preserves parallel tracks, and exposes honest headers', () => {
  const osm = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PROC, 'osm_corridor_tracks.geojson.gz'))).toString('utf8'));
  assert.equal(osm.physical_track_verified, true);
  assert.match(osm.attribution, /OpenStreetMap/i);
  assert.equal(osm.metadata.license, 'ODbL-1.0');
  assert.equal(osm.metadata.filter_method, 'bbox_4_quadrants_non_zero_length_NO_polygon_clipping');
  assert.equal(osm.features.length, 44807);
  for (const f of osm.features) {
    const c = f.geometry.coordinates;
    assert.ok(Array.isArray(c) && c.length >= 2);
    assert.ok(!c.every((pt) => pt[0] === c[0][0] && pt[1] === c[0][1]));
  }
  const byId = new Map();
  for (const f of osm.features) {
    const id = f.properties.osm_id;
    byId.set(id, (byId.get(id) || 0) + 1);
  }
  assert.equal(byId.get(379045206), 2);
  assert.equal(byId.get(585278943), 2);
});
