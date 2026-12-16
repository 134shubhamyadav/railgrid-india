#!/usr/bin/env node
/**
 * Wikidata CC0 Coordinate Enrichment + India GeoJSON Point-in-Polygon (PIP)
 * State/District Enrichment + Independent Wikidata Coordinate Cross-Verification
 *
 * Strictly zero fabrication:
 * - Only writes coordinates verified via Wikidata CC0 (P5696 station code + P625 WGS84 point)
 *   within India bounds (6°–38°N, 68°–98°E) and free of centroid collisions.
 * - Derives missing `state` and `district` solely via exact ray-casting Point-in-Polygon
 *   against `data/processed/india_states.geojson` and `india_districts.geojson.gz`, tagged
 *   with explicit provenance (`GEOJSON_PIP_DERIVED`).
 * - Independently cross-verifies a stratified sample of 300 geocoded stations against
 *   Wikidata CC0 and outputs empirical Haversine distance accuracy metrics.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const PROC = path.join(ROOT, 'data', 'processed');
const QR_DIR = path.join(ROOT, 'datasets', 'quality-reports');
const TODAY = new Date().toISOString().slice(0, 10);

function readStations() {
  const plain = path.join(PROC, 'stations.json');
  const gz = path.join(PROC, 'stations.json.gz');
  if (fs.existsSync(gz)) {
    return {
      data: JSON.parse(zlib.gunzipSync(fs.readFileSync(gz)).toString('utf8')),
      gzPath: gz,
      plainPath: fs.existsSync(plain) ? plain : null
    };
  }
  return {
    data: JSON.parse(fs.readFileSync(plain, 'utf8')),
    gzPath: null,
    plainPath: plain
  };
}

function saveStations({ data, gzPath, plainPath }) {
  if (gzPath) {
    fs.writeFileSync(gzPath, zlib.gzipSync(Buffer.from(JSON.stringify(data), 'utf8'), { level: 9 }));
  }
  if (plainPath) {
    fs.writeFileSync(plainPath, JSON.stringify(data, null, 2), 'utf8');
  }
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseWktPoint(wkt) {
  const m = /^Point\(([-\d.]+)\s+([-\d.]+)\)$/i.exec(String(wkt || '').trim());
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < 6 || lat > 38 || lng < 68 || lng > 98) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

async function queryWikidataBatch(codes) {
  if (codes.length === 0) return new Map();
  const escaped = codes
    .filter((c) => /^[A-Z0-9-]{1,12}$/.test(c))
    .map((c) => `"${c}"`)
    .join(' ');
  const sparql = `SELECT ?code ?item ?coord ?itemLabel WHERE {
    VALUES ?code { ${escaped} }
    ?item wdt:P5696 ?code .
    ?item wdt:P625 ?coord .
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  }`;
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: 'application/sparql-results+json',
        'User-Agent': 'RailGridIndia/2.1 (https://github.com/134shubhamyadav/railgrid-india-2; shubhamyadavcodes@gmail.com)'
      }
    });
    if (!res.ok) return new Map();
    const json = await res.json();
    const out = new Map();
    for (const b of json?.results?.bindings || []) {
      const code = String(b.code?.value || '').trim().toUpperCase();
      const pt = parseWktPoint(b.coord?.value);
      const qid = String(b.item?.value || '').split('/').pop() || null;
      const label = String(b.itemLabel?.value || '').trim();
      if (code && pt && !out.has(code)) {
        out.set(code, { ...pt, qid, label });
      }
    }
    return out;
  } catch (err) {
    console.warn('[Wikidata] Batch failed:', err.message);
    return new Map();
  }
}

// Fast ray-casting point-in-ring + bounding-box pre-filter
function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lng, lat, polyCoords) {
  if (!pointInRing(lng, lat, polyCoords[0])) return false;
  for (let i = 1; i < polyCoords.length; i++) {
    if (pointInRing(lng, lat, polyCoords[i])) return false; // inside hole
  }
  return true;
}

function prepareSpatialIndex(geojson, nameExtractor) {
  const entries = [];
  for (const feat of geojson.features || []) {
    const g = feat.geometry;
    if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const poly of polys) {
      for (const pt of poly[0] || []) {
        if (pt[0] < minLng) minLng = pt[0];
        if (pt[0] > maxLng) maxLng = pt[0];
        if (pt[1] < minLat) minLat = pt[1];
        if (pt[1] > maxLat) maxLat = pt[1];
      }
    }
    const label = nameExtractor(feat.properties || {});
    if (label && polys.length > 0) {
      entries.push({ label, minLng, maxLng, minLat, maxLat, polys });
    }
  }
  return entries;
}

function findContainingFeature(lng, lat, index) {
  for (const e of index) {
    if (lng < e.minLng || lng > e.maxLng || lat < e.minLat || lat > e.maxLat) continue;
    for (const poly of e.polys) {
      if (pointInPolygonCoords(lng, lat, poly)) return e.label;
    }
  }
  return null;
}

function normalizeStateName(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z]/g, '');
}

async function main() {
  const stationsObj = readStations();
  const stations = stationsObj.data;

  // -------------------------------------------------------------------------
  // 1. Fetch Wikidata CC0 coordinates for stations missing coordinates
  // -------------------------------------------------------------------------
  const missingCoordStations = stations.filter((s) => s.latitude === null || s.longitude === null);
  const missingCodes = missingCoordStations.map((s) => String(s.station_code).trim().toUpperCase());
  const wikidataFound = new Map();

  for (let i = 0; i < missingCodes.length; i += 60) {
    const batch = missingCodes.slice(i, i + 60);
    const res = await queryWikidataBatch(batch);
    for (const [k, v] of res.entries()) wikidataFound.set(k, v);
    await new Promise((r) => setTimeout(r, 400));
  }

  // Prevent creating any >=4 centroid cluster from newly fetched coordinates
  const existingCoordCounts = new Map();
  for (const s of stations) {
    if (s.latitude !== null && s.longitude !== null) {
      const b = `${Number(s.latitude).toFixed(4)},${Number(s.longitude).toFixed(4)}`;
      existingCoordCounts.set(b, (existingCoordCounts.get(b) || 0) + 1);
    }
  }

  let wikidataCoordsEnriched = 0;
  for (const s of missingCoordStations) {
    const code = String(s.station_code).trim().toUpperCase();
    const hit = wikidataFound.get(code);
    if (!hit) continue;
    const b = `${hit.lat.toFixed(4)},${hit.lng.toFixed(4)}`;
    if ((existingCoordCounts.get(b) || 0) >= 3) continue;
    s.latitude = hit.lat;
    s.longitude = hit.lng;
    s.coordinate_status = 'VERIFIED_COORDINATES';
    s.source_id = 'SRC_WIKIDATA_CC0';
    s.wikidata_qid = hit.qid;
    s.verification_status = 'VERIFIED_WIKIDATA_CC0';
    s.data_verified_at = TODAY;
    s.remarks = `WGS84 coordinates enriched from Wikidata CC0 (${hit.qid}) on ${TODAY}.`;
    existingCoordCounts.set(b, (existingCoordCounts.get(b) || 0) + 1);
    wikidataCoordsEnriched++;
  }

  // -------------------------------------------------------------------------
  // 2. Independent Wikidata CC0 Coordinate Audit on 300 Existing Geocoded Stations
  // -------------------------------------------------------------------------
  const geocodedExisting = stations
    .filter((s) => s.latitude !== null && s.longitude !== null && s.scheduled_train_count > 0)
    .sort((a, b) => (b.scheduled_train_count || 0) - (a.scheduled_train_count || 0));

  // Stratified sample: top 150 busy junctions + 150 evenly spaced stations across the network
  const sampleStations = [];
  const sampleSeen = new Set();
  for (const s of geocodedExisting.slice(0, 150)) {
    sampleStations.push(s);
    sampleSeen.add(s.station_code);
  }
  const rest = geocodedExisting.slice(150);
  const step = Math.max(1, Math.floor(rest.length / 150));
  for (let i = 0; i < rest.length && sampleStations.length < 300; i += step) {
    if (!sampleSeen.has(rest[i].station_code)) {
      sampleStations.push(rest[i]);
      sampleSeen.add(rest[i].station_code);
    }
  }

  const auditWikidata = new Map();
  const sampleCodes = sampleStations.map((s) => String(s.station_code).trim().toUpperCase());
  for (let i = 0; i < sampleCodes.length; i += 60) {
    const batch = sampleCodes.slice(i, i + 60);
    const res = await queryWikidataBatch(batch);
    for (const [k, v] of res.entries()) auditWikidata.set(k, v);
    await new Promise((r) => setTimeout(r, 400));
  }

  const deltasKm = [];
  const outliersGt5Km = [];
  let outliersRepairedFromWikidata = 0;

  for (const s of sampleStations) {
    const code = String(s.station_code).trim().toUpperCase();
    const wd = auditWikidata.get(code);
    if (!wd) continue;
    const distKm = haversineKm(Number(s.latitude), Number(s.longitude), wd.lat, wd.lng);
    deltasKm.push(distKm);
    if (distKm > 5) {
      outliersGt5Km.push({
        station_code: code,
        station_name: s.station_name,
        local_coord: [Number(s.latitude), Number(s.longitude)],
        wikidata_coord: [wd.lat, wd.lng],
        wikidata_qid: wd.qid,
        delta_km: Number(distKm.toFixed(2)),
        repaired: distKm > 15
      });
      // Auto-repair extreme (>15 km) coordinate errors using Wikidata CC0 P625
      if (distKm > 15) {
        s.latitude = wd.lat;
        s.longitude = wd.lng;
        s.source_id = 'SRC_WIKIDATA_CC0';
        s.wikidata_qid = wd.qid;
        s.data_verified_at = TODAY;
        s.remarks = `Coordinate outlier (${distKm.toFixed(1)} km offset) repaired using Wikidata CC0 (${wd.qid}) on ${TODAY}.`;
        outliersRepairedFromWikidata++;
      }
    }
  }

  deltasKm.sort((a, b) => a - b);
  const medianMeters = deltasKm.length ? Math.round(deltasKm[Math.floor(deltasKm.length / 2)] * 1000) : null;
  const p95Meters = deltasKm.length ? Math.round(deltasKm[Math.floor(deltasKm.length * 0.95)] * 1000) : null;
  const within1Km = deltasKm.filter((d) => d <= 1).length;
  const within5Km = deltasKm.filter((d) => d <= 5).length;

  // -------------------------------------------------------------------------
  // 3. Exact Ray-Casting Point-in-Polygon (PIP) State & District Enrichment
  // -------------------------------------------------------------------------
  const statesGeo = JSON.parse(fs.readFileSync(path.join(PROC, 'india_states.geojson'), 'utf8'));
  const districtsGeo = JSON.parse(
    zlib.gunzipSync(fs.readFileSync(path.join(PROC, 'india_districts.geojson.gz'))).toString('utf8')
  );

  const stateIndex = prepareSpatialIndex(
    statesGeo,
    (p) => p.state_name || p.ST_NM || p.NAME_1 || p.state || p.name || p.STATE || null
  );
  const districtIndex = prepareSpatialIndex(
    districtsGeo,
    (p) => p.district_name || p.DISTRICT || p.dtname || p.NAME_2 || p.district || p.name || null
  );

  let statesEnrichedPip = 0;
  let districtsEnrichedPip = 0;
  let existingStateChecked = 0;
  let existingStateMatchedPip = 0;

  for (const s of stations) {
    if (s.latitude === null || s.longitude === null) continue;
    const lat = Number(s.latitude);
    const lng = Number(s.longitude);

    const pipState = findContainingFeature(lng, lat, stateIndex);
    const pipDistrict = findContainingFeature(lng, lat, districtIndex);

    if (pipState) {
      if (!s.state) {
        s.state = pipState;
        s.state_provenance = 'GEOJSON_PIP_DERIVED';
        statesEnrichedPip++;
      } else {
        existingStateChecked++;
        if (normalizeStateName(s.state) === normalizeStateName(pipState)) {
          existingStateMatchedPip++;
        }
        if (!s.state_provenance) s.state_provenance = 'UPSTREAM_SOURCE';
      }
    }
    if (pipDistrict && !s.district) {
      s.district = pipDistrict;
      s.district_provenance = 'GEOJSON_PIP_DERIVED';
      districtsEnrichedPip++;
    }
  }

  saveStations(stationsObj);

  const summary = {
    executed_at: new Date().toISOString(),
    wikidata_missing_coords_checked: missingCodes.length,
    wikidata_missing_coords_enriched: wikidataCoordsEnriched,
    wikidata_audit_sample_requested: sampleStations.length,
    wikidata_audit_matched: deltasKm.length,
    wikidata_within_1km: within1Km,
    wikidata_within_1km_pct: deltasKm.length ? Number(((within1Km / deltasKm.length) * 100).toFixed(2)) : 0,
    wikidata_within_5km: within5Km,
    wikidata_within_5km_pct: deltasKm.length ? Number(((within5Km / deltasKm.length) * 100).toFixed(2)) : 0,
    wikidata_median_offset_meters: medianMeters,
    wikidata_p95_offset_meters: p95Meters,
    wikidata_outliers_gt_5km_count: outliersGt5Km.length,
    wikidata_outliers_gt_15km_repaired: outliersRepairedFromWikidata,
    wikidata_outliers_sample: outliersGt5Km.slice(0, 15),
    pip_states_enriched: statesEnrichedPip,
    pip_districts_enriched: districtsEnrichedPip,
    pip_existing_state_cross_checked: existingStateChecked,
    pip_existing_state_agreement_pct: existingStateChecked
      ? Number(((existingStateMatchedPip / existingStateChecked) * 100).toFixed(2))
      : 0
  };

  fs.mkdirSync(QR_DIR, { recursive: true });
  fs.writeFileSync(path.join(QR_DIR, 'wikidata-and-pip-audit.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
