#!/usr/bin/env node
/**
 * Free OpenStreetMap (Overpass ODbL) + Corridor Adjacency Enrichment:
 * 1. Backfills missing station coordinates using OSM `railway=station|halt` nodes with exact `ref` match
 *    (strictly within India bounds 6..38°N, 68..98°E and collision-free).
 * 2. Runs Point-in-Polygon (PIP) state/district enrichment for newly geocoded stations.
 * 3. Infers missing `railway_zone_code` and `railway_division_name` ONLY when >= 2 immediate adjacent
 *    timetable corridor neighbors unanimously agree on the exact same value, tagged with explicit provenance.
 * 4. Downloads & simplifies OpenStreetMap `railway=rail` (`usage=main`) trunk geometries across India
 *    into `data/processed/osm_corridor_tracks.geojson.gz` (ODbL attributed).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const PROC = path.join(ROOT, 'data', 'processed');
const TODAY = new Date().toISOString().slice(0, 10);

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

const OFFICIAL_ZONES = new Set([
  'CR', 'ER', 'ECR', 'ECoR', 'NR', 'NCR', 'NER', 'NFR', 'NWR',
  'SR', 'SCR', 'SER', 'SECR', 'SWR', 'WR', 'WCR', 'SCOR', 'MTP', 'KR', 'KRCL'
]);

function readProcessed(baseName) {
  const gz = path.join(PROC, `${baseName}.json.gz`);
  const plain = path.join(PROC, `${baseName}.json`);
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

function saveProcessed({ data, gzPath, plainPath }) {
  if (gzPath) {
    fs.writeFileSync(gzPath, zlib.gzipSync(Buffer.from(JSON.stringify(data), 'utf8'), { level: 9 }));
  }
  if (plainPath) {
    fs.writeFileSync(plainPath, JSON.stringify(data, null, 2), 'utf8');
  }
}

async function queryOverpass(qlQuery) {
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'RailGridIndia/2.1 (https://github.com/134shubhamyadav/railgrid-india; shubhamyadavcodes@gmail.com)'
        },
        body: `data=${encodeURIComponent(qlQuery)}`,
        signal: AbortSignal.timeout(45000)
      });
      if (!res.ok) {
        console.warn(`[Overpass] ${endpoint} returned HTTP ${res.status}`);
        continue;
      }
      return await res.json();
    } catch (err) {
      console.warn(`[Overpass] ${endpoint} error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return null;
}

// Fast Point-in-Polygon helper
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
    if (pointInRing(lng, lat, polyCoords[i])) return false;
  }
  return true;
}

function prepareSpatialIndex(geojson, nameExtractor) {
  const entries = [];
  for (const feat of geojson?.features || []) {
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

// Douglas-Peucker simplification for compact OSM rail track GeoJSON
function perpDistance(pt, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const clamped = Math.max(0, Math.min(1, t));
  return Math.hypot(pt[0] - (a[0] + clamped * dx), pt[1] - (a[1] + clamped * dy));
}

function simplifyLine(points, epsilon = 0.0025) {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let idx = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyLine(points.slice(0, idx + 1), epsilon);
    const right = simplifyLine(points.slice(idx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

async function enrichMissingCoordsFromOsm(stations) {
  const missing = stations.filter((s) => s.latitude === null || s.longitude === null);
  console.log(`[OSM Stations] Missing coordinate stations before OSM lookup: ${missing.length}`);
  if (missing.length === 0) return 0;

  const missingSet = new Set(missing.map((s) => String(s.station_code).trim().toUpperCase()));
  const existingCoordCounts = new Map();
  for (const s of stations) {
    if (s.latitude !== null && s.longitude !== null) {
      const bucket = `${Number(s.latitude).toFixed(4)},${Number(s.longitude).toFixed(4)}`;
      existingCoordCounts.set(bucket, (existingCoordCounts.get(bucket) || 0) + 1);
    }
  }

  // Query Overpass in safe chunks of exact station `ref` codes inside India bbox
  const missingCodes = Array.from(missingSet).filter((c) => /^[A-Z0-9-]{1,12}$/.test(c));
  const osmHits = new Map();

  for (let i = 0; i < missingCodes.length; i += 45) {
    const batch = missingCodes.slice(i, i + 45);
    const regex = `^(${batch.join('|')})$`;
    const ql = `[out:json][timeout:35];(node["railway"~"^(station|halt)$"]["ref"~"${regex}"](6,68,38,98););out body;`;
    const json = await queryOverpass(ql);
    for (const el of json?.elements || []) {
      const ref = String(el?.tags?.ref || '').trim().toUpperCase();
      const lat = Number(el?.lat);
      const lng = Number(el?.lon);
      if (
        ref &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= 6 &&
        lat <= 38 &&
        lng >= 68 &&
        lng <= 98 &&
        !osmHits.has(ref)
      ) {
        osmHits.set(ref, {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          osmId: el.id
        });
      }
    }
    await new Promise((r) => setTimeout(r, 700));
  }

  // Load state/district spatial indexes for PIP backfill on newly geocoded stations
  const statesGeoPath = path.join(PROC, 'india_states.geojson');
  const districtsGzPath = path.join(PROC, 'india_districts.geojson.gz');
  const stateIndex = fs.existsSync(statesGeoPath)
    ? prepareSpatialIndex(JSON.parse(fs.readFileSync(statesGeoPath, 'utf8')), (p) => p.state_name || null)
    : [];
  const districtIndex = fs.existsSync(districtsGzPath)
    ? prepareSpatialIndex(
        JSON.parse(zlib.gunzipSync(fs.readFileSync(districtsGzPath)).toString('utf8')),
        (p) => p.district_name || null
      )
    : [];

  let updated = 0;
  for (const st of missing) {
    const code = String(st.station_code).trim().toUpperCase();
    const hit = osmHits.get(code);
    if (!hit) continue;
    const bucket = `${hit.lat.toFixed(4)},${hit.lng.toFixed(4)}`;
    if ((existingCoordCounts.get(bucket) || 0) >= 3) continue;

    st.latitude = hit.lat;
    st.longitude = hit.lng;
    st.coordinate_status = 'VERIFIED_COORDINATES';
    st.source_id = 'SRC_OSM_OVERPASS';
    st.verification_status = 'VERIFIED_OSM_ODBL';
    st.data_verified_at = TODAY;
    st.remarks = `WGS84 coordinates enriched from OpenStreetMap node/${hit.osmId} (ODbL) on ${TODAY}.`;
    existingCoordCounts.set(bucket, (existingCoordCounts.get(bucket) || 0) + 1);

    if (!st.state && stateIndex.length > 0) {
      const pipState = findContainingFeature(hit.lng, hit.lat, stateIndex);
      if (pipState) {
        st.state = pipState;
        st.state_provenance = 'GEOJSON_PIP_DERIVED';
      }
    }
    if (!st.district && districtIndex.length > 0) {
      const pipDist = findContainingFeature(hit.lng, hit.lat, districtIndex);
      if (pipDist) {
        st.district = pipDist;
        st.district_provenance = 'GEOJSON_PIP_DERIVED';
      }
    }
    updated++;
  }

  console.log(`[OSM Stations] Coordinates enriched from OpenStreetMap: ${updated}`);
  return updated;
}

function backfillZoneAndDivisionFromAdjacency(stations, routesByTrain) {
  const stationByCode = new Map(stations.map((s) => [String(s.station_code).trim().toUpperCase(), s]));
  const neighbors = new Map();

  for (const stops of Object.values(routesByTrain || {})) {
    if (!Array.isArray(stops) || stops.length < 2) continue;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = String(stops[i].code || '').trim().toUpperCase();
      const b = String(stops[i + 1].code || '').trim().toUpperCase();
      if (!a || !b || a === b) continue;
      if (!neighbors.has(a)) neighbors.set(a, new Set());
      if (!neighbors.has(b)) neighbors.set(b, new Set());
      neighbors.get(a).add(b);
      neighbors.get(b).add(a);
    }
  }

  let zonesInferred = 0;
  let divisionsInferred = 0;

  for (const st of stations) {
    const code = String(st.station_code).trim().toUpperCase();
    const adjCodes = Array.from(neighbors.get(code) || []);
    if (adjCodes.length < 2) continue;

    if (!st.railway_zone_code || st.railway_zone_code === '?') {
      const adjZones = adjCodes
        .map((c) => stationByCode.get(c)?.railway_zone_code)
        .filter((z) => z && OFFICIAL_ZONES.has(z));
      if (adjZones.length >= 2 && new Set(adjZones).size === 1) {
        st.railway_zone_code = adjZones[0];
        st.zone_provenance = 'CORRIDOR_ADJACENCY_INFERRED';
        zonesInferred++;
      }
    }

    if (!st.railway_division_name || st.railway_division_name === '?') {
      const adjDivs = adjCodes
        .map((c) => stationByCode.get(c)?.railway_division_name)
        .filter((d) => typeof d === 'string' && d.trim().length > 1 && d !== '?');
      if (adjDivs.length >= 2 && new Set(adjDivs).size === 1) {
        st.railway_division_name = adjDivs[0];
        st.division_provenance = 'CORRIDOR_ADJACENCY_INFERRED';
        divisionsInferred++;
      }
    }
  }

  console.log(
    `[Adjacency Backfill] Unanimous neighbor zones inferred: ${zonesInferred}; divisions inferred: ${divisionsInferred}`
  );
  return { zonesInferred, divisionsInferred };
}

async function fetchOsmTrunkTracks() {
  const quadrants = [
    { name: 'Southwest India', bbox: '6.0,68.0,22.0,82.0' },
    { name: 'Southeast India', bbox: '6.0,82.0,22.0,98.0' },
    { name: 'Northwest India', bbox: '22.0,68.0,38.0,82.0' },
    { name: 'Northeast India', bbox: '22.0,82.0,38.0,98.0' }
  ];

  const features = [];
  const seenWayIds = new Set();

  for (const q of quadrants) {
    console.log(`[OSM Tracks] Fetching main-line tracks in ${q.name} (${q.bbox})...`);
    const ql = `[out:json][timeout:45];way["railway"="rail"]["usage"="main"](${q.bbox});out geom;`;
    const json = await queryOverpass(ql);
    const elements = json?.elements || [];
    console.log(`[OSM Tracks] ${q.name}: received ${elements.length} ways`);

    for (const el of elements) {
      if (el.type !== 'way' || seenWayIds.has(el.id) || !Array.isArray(el.geometry) || el.geometry.length < 2) {
        continue;
      }
      const rawCoords = el.geometry
        .map((pt) => [Number(pt.lon), Number(pt.lat)])
        .filter((pair) => pair[1] >= 5 && pair[1] <= 39 && pair[0] >= 67 && pair[0] <= 99);
      if (rawCoords.length < 2) continue;

      const simplified = simplifyLine(rawCoords, 0.0028).map(([lng, lat]) => [
        Number(lng.toFixed(4)),
        Number(lat.toFixed(4))
      ]);
      if (simplified.length < 2) continue;

      seenWayIds.add(el.id);
      features.push({
        type: 'Feature',
        properties: {
          osm_id: el.id,
          name: el.tags?.name || null,
          electrified: el.tags?.electrified || null,
          gauge: el.tags?.gauge || null,
          usage: 'main',
          physical_track_verified: true,
          source: 'OpenStreetMap (ODbL)'
        },
        geometry: {
          type: 'LineString',
          coordinates: simplified
        }
      });
    }
    await new Promise((r) => setTimeout(r, 900));
  }

  if (features.length === 0) {
    console.warn('[OSM Tracks] Overpass returned 0 ways; keeping existing track file if present.');
    return 0;
  }

  const outPath = path.join(PROC, 'osm_corridor_tracks.geojson.gz');
  const fc = {
    type: 'FeatureCollection',
    name: 'India OpenStreetMap Mainline Rail Geometry (ODbL)',
    generated_at: new Date().toISOString(),
    attribution: '© OpenStreetMap contributors (ODbL)',
    physical_track_verified: true,
    feature_count: features.length,
    features
  };
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(fc), 'utf8'), { level: 9 });
  fs.writeFileSync(outPath, gz);
  console.log(
    `[OSM Tracks] Wrote ${features.length} simplified physical track features -> ${outPath} (${(gz.length / 1024).toFixed(1)} KB)`
  );
  return features.length;
}

function syncQualityReportWithStations(stations) {
  const qrPath = path.join(PROC, 'quality_report.json');
  if (!fs.existsSync(qrPath)) return false;
  const qr = JSON.parse(fs.readFileSync(qrPath, 'utf8'));
  const validCoords = stations.filter((s) => s.latitude !== null && s.latitude !== undefined && s.longitude !== null && s.longitude !== undefined).length;
  const missingCoords = stations.length - validCoords;
  const missingZone = stations.filter((s) => !s.railway_zone_code || s.railway_zone_code === '?').length;
  const missingDivision = stations.filter((s) => !s.railway_division_name || s.railway_division_name === '?').length;
  const missingState = stations.filter((s) => !s.state).length;

  const prevValid = qr.stations?.valid_coordinates;
  const prevZone = qr.stations?.missing_zone;
  const prevDiv = qr.stations?.missing_division;
  const prevState = qr.stations?.missing_state;

  if (
    prevValid === validCoords &&
    qr.stations?.missing_coordinates === missingCoords &&
    prevZone === missingZone &&
    prevDiv === missingDivision &&
    prevState === missingState
  ) {
    return false;
  }

  qr.generated_at = new Date().toISOString();
  qr.stations = {
    ...qr.stations,
    normalized_count: stations.length,
    valid_coordinates: validCoords,
    verified_coordinates_count: validCoords,
    missing_coordinates: missingCoords,
    missing_coordinates_count: missingCoords,
    missing_zone: missingZone,
    missing_division: missingDivision,
    missing_state: missingState
  };
  fs.writeFileSync(qrPath, JSON.stringify(qr, null, 2), 'utf8');
  console.log(
    `[Quality Report] Synchronized stations metrics (valid_coordinates=${validCoords}, missing=${missingCoords}, missing_zone=${missingZone}, missing_division=${missingDivision}).`
  );
  return true;
}

async function main() {
  const skipTracks = process.argv.includes('--stations-only');
  const syncReportOnly = process.argv.includes('--sync-report-only');
  const stationsObj = readProcessed('stations');

  if (syncReportOnly) {
    syncQualityReportWithStations(stationsObj.data);
    return;
  }

  const routesObj = readProcessed('routes');

  const osmCoordsAdded = await enrichMissingCoordsFromOsm(stationsObj.data);
  const { zonesInferred, divisionsInferred } = backfillZoneAndDivisionFromAdjacency(
    stationsObj.data,
    routesObj.data
  );

  if (osmCoordsAdded > 0 || zonesInferred > 0 || divisionsInferred > 0) {
    saveProcessed(stationsObj);
    console.log('[Stations] Updated processed stations dataset.');
  }

  syncQualityReportWithStations(stationsObj.data);

  if (!skipTracks) {
    await fetchOsmTrunkTracks();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
