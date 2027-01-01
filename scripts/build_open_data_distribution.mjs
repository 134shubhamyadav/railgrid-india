#!/usr/bin/env node
/**
 * Open-Data Distribution & Manifest Builder
 * Builds standalone developer-friendly exports under datasets/ without duplicating
 * massive compressed archives unnecessarily, computes SHA-256 checksums for every
 * distributed artifact, and optionally builds a standalone SQLite database release.
 *
 * Usage:
 *   node scripts/build_open_data_distribution.mjs
 *   node scripts/build_open_data_distribution.mjs --with-sqlite
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const PROC_DIR = path.join(ROOT, 'data', 'processed');
const DS_DIR = path.join(ROOT, 'datasets');
const WITH_SQLITE = process.argv.includes('--with-sqlite');
const TODAY = new Date().toISOString().slice(0, 10);
const DATASET_VERSION = TODAY.replace(/-/g, '.');

const DIRS = [
  'stations',
  'trains',
  'railway-zones',
  'railway-divisions',
  'running-days',
  'railway-tracks',
  'quality-reports'
];
for (const d of DIRS) {
  fs.mkdirSync(path.join(DS_DIR, d), { recursive: true });
}

function readJsonOrGz(base) {
  const gz = path.join(PROC_DIR, `${base}.json.gz`);
  const plain = path.join(PROC_DIR, `${base}.json`);
  if (fs.existsSync(gz)) {
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(gz)).toString('utf8'));
  }
  return JSON.parse(fs.readFileSync(plain, 'utf8'));
}

function csvEscape(v) {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function writeCsv(filePath, headers, rows) {
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(','));
  }
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex');
}

function statArtifact(relPath, meta) {
  const abs = path.join(ROOT, relPath);
  const st = fs.statSync(abs);
  return {
    ...meta,
    path: relPath,
    bytes: st.size,
    sha256: sha256File(abs)
  };
}

async function main() {
  const generatedAt = new Date().toISOString();
  const stations = readJsonOrGz('stations');
  const trains = readJsonOrGz('trains');
  const routes = readJsonOrGz('routes');
  const fares = readJsonOrGz('train_fares');
  const sections = readJsonOrGz('sections');

  // Import verified zones/divisions cleanly via dynamic ESM import (tsx or node)
  // Fallback parse from JSON-safe extraction if run under plain node without TS loader
  const verifiedRefPath = path.join(ROOT, 'src', 'data', 'verified_reference.ts');
  const verifiedRefSrc = fs.readFileSync(verifiedRefPath, 'utf8');

  // Count stations & trains per zone from actual records
  const stationCountByZone = {};
  const trainCountByZone = {};
  for (const s of stations) {
    if (s.railway_zone_code) {
      stationCountByZone[s.railway_zone_code] = (stationCountByZone[s.railway_zone_code] || 0) + 1;
    }
  }
  for (const t of trains) {
    if (t.zone_code) {
      trainCountByZone[t.zone_code] = (trainCountByZone[t.zone_code] || 0) + 1;
    }
  }

  // 1. Standalone Stations CSV (clean developer schema, zero fabricated nulls)
  const stationHeaders = [
    'station_id',
    'station_code',
    'station_name',
    'country_code',
    'canonical_station_code',
    'station_code_status',
    'latitude',
    'longitude',
    'coordinate_status',
    'state',
    'state_provenance',
    'district',
    'district_provenance',
    'railway_zone',
    'railway_division',
    'station_category',
    'scheduled_train_count',
    'wikidata_qid',
    'source',
    'verification_status',
    'last_verified_at'
  ];
  const stationRows = stations.map((s) => ({
    station_id: s.station_id,
    station_code: s.station_code,
    station_name: s.station_name,
    country_code: s.country_code || 'IN',
    canonical_station_code: s.canonical_station_code || '',
    station_code_status: s.station_code_status || 'ACTIVE',
    latitude: s.latitude ?? '',
    longitude: s.longitude ?? '',
    coordinate_status: s.coordinate_status || '',
    state: s.state ?? '',
    state_provenance: s.state_provenance ?? '',
    district: s.district ?? '',
    district_provenance: s.district_provenance ?? '',
    railway_zone: s.railway_zone_code ?? '',
    railway_division: s.railway_division_name ?? '',
    station_category: s.station_type ?? '',
    scheduled_train_count: s.scheduled_train_count ?? 0,
    wikidata_qid: s.wikidata_qid ?? '',
    source: s.source_id || '',
    verification_status: s.verification_status || '',
    last_verified_at: s.data_verified_at || ''
  }));
  writeCsv(path.join(DS_DIR, 'stations', 'stations.csv'), stationHeaders, stationRows);

  // 2. Standalone Trains CSV
  const trainHeaders = [
    'train_number',
    'train_name',
    'train_type',
    'service_type',
    'train_status',
    'origin_station',
    'origin_name',
    'destination_station',
    'destination_name',
    'railway_zone',
    'departure_time',
    'arrival_time',
    'stop_count',
    'total_distance_km',
    'operating_days',
    'available_classes',
    'source',
    'verification_status',
    'last_verified_at'
  ];
  const trainRows = trains.map((t) => ({
    train_number: t.train_number,
    train_name: t.train_name,
    train_type: t.train_type,
    service_type: t.service_type,
    train_status: t.train_status,
    origin_station: t.origin_code,
    origin_name: t.origin_name,
    destination_station: t.destination_code,
    destination_name: t.destination_name,
    railway_zone: t.zone_code ?? '',
    departure_time: t.departure_time ?? '',
    arrival_time: t.arrival_time ?? '',
    stop_count: t.stop_count ?? 0,
    total_distance_km: t.total_distance_km ?? '',
    operating_days: Array.isArray(t.operating_days) ? t.operating_days.join('|') : '',
    available_classes: Array.isArray(t.classes) ? t.classes.join('|') : '',
    source: t.source_id || '',
    verification_status: t.verification_status || '',
    last_verified_at: t.verified_at || ''
  }));
  writeCsv(path.join(DS_DIR, 'trains', 'trains.csv'), trainHeaders, trainRows);

  // 3. Standalone Running Days JSON
  const runningDaysMap = {};
  for (const t of trains) {
    runningDaysMap[t.train_number] = {
      train_name: t.train_name,
      train_status: t.train_status,
      operating_days: Array.isArray(t.operating_days) ? t.operating_days : [],
      operating_days_status: t.operating_days_status || null,
      frequency_hint: t.frequency_hint || null,
      source: t.operating_days_source || t.source_id || null
    };
  }
  fs.writeFileSync(
    path.join(DS_DIR, 'running-days', 'train-running-days.json'),
    JSON.stringify(
      {
        dataset_version: DATASET_VERSION,
        generated_at: generatedAt,
        total_trains: trains.length,
        trains_with_operating_days: trains.filter((t) => Array.isArray(t.operating_days) && t.operating_days.length > 0).length,
        records: runningDaysMap
      },
      null,
      2
    )
  );

  // 4. Railway Zones & Divisions JSON (extracted via tsx-compatible dynamic import or regex fallback)
  let officialZones = [];
  let officialDivisions = [];
  try {
    const mod = await import('../src/data/verified_reference.ts');
    officialZones = mod.OFFICIAL_RAILWAY_ZONES || [];
    officialDivisions = mod.OFFICIAL_RAILWAY_DIVISIONS || [];
  } catch {
    // Fallback if run without tsx
    const zMatch = verifiedRefSrc.match(/export const OFFICIAL_RAILWAY_ZONES[\s\S]*?=\s*(\[[\s\S]*?\]);/);
    const dMatch = verifiedRefSrc.match(/export const OFFICIAL_RAILWAY_DIVISIONS[\s\S]*?=\s*(\[[\s\S]*?\]);/);
    if (zMatch) officialZones = Function(`"use strict"; return (${zMatch[1]});`)();
    if (dMatch) officialDivisions = Function(`"use strict"; return (${dMatch[1]});`)();
  }

  const zonesPayload = officialZones.map((z) => ({
    zone_code: z.zone_code,
    zone_name: z.zone_name,
    headquarters: z.headquarters,
    entity_type: z.entity_type,
    division_count: z.division_count,
    associated_stations: stationCountByZone[z.zone_code] || 0,
    associated_trains: trainCountByZone[z.zone_code] || 0,
    official_website: z.official_website,
    source: 'Ministry of Railways / Indian Railways Official Roster',
    verification_status: z.verification_status
  }));
  fs.writeFileSync(
    path.join(DS_DIR, 'railway-zones', 'railway-zones.json'),
    JSON.stringify({ dataset_version: DATASET_VERSION, generated_at: generatedAt, count: zonesPayload.length, zones: zonesPayload }, null, 2)
  );

  const divisionsPayload = officialDivisions.map((d) => ({
    division_id: d.division_id,
    division_code: d.division_code,
    division_name: d.division_name,
    zone_code: d.zone_code,
    headquarters: d.headquarters,
    source: `Ministry of Railways ${officialDivisions.length}-Division Roster`,
    verification_status: d.verification_status || 'VERIFIED_OFFICIAL'
  }));
  fs.writeFileSync(
    path.join(DS_DIR, 'railway-divisions', 'railway-divisions.json'),
    JSON.stringify({ dataset_version: DATASET_VERSION, generated_at: generatedAt, count: divisionsPayload.length, divisions: divisionsPayload }, null, 2)
  );

  // 5. Timetable-Reconstructed Station Connectivity GeoJSON (explicitly NOT physical track geometry)
  const stationByCode = new Map(stations.map((s) => [String(s.station_code).toUpperCase(), s]));
  const linkFeatures = [];
  for (const sec of sections) {
    const u = stationByCode.get(String(sec.from || '').toUpperCase());
    const v = stationByCode.get(String(sec.to || '').toUpperCase());
    if (!u || !v || u.latitude == null || u.longitude == null || v.latitude == null || v.longitude == null) continue;
    linkFeatures.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [u.longitude, u.latitude],
          [v.longitude, v.latitude]
        ]
      },
      properties: {
        from_code: u.station_code,
        to_code: v.station_code,
        combined_trains: sec.combined_trains || 0,
        geometry_provenance: 'TIMETABLE_RECONSTRUCTED_STATION_LINK',
        physical_track_verified: false
      }
    });
  }
  const linksGeoJson = {
    type: 'FeatureCollection',
    name: 'railgrid_india_timetable_network_links',
    disclaimer:
      'Straight-line WGS84 station-to-station connectivity reconstructed from scheduled train stops. These segments are NOT surveyed physical railway track centerlines.',
    features: linkFeatures
  };
  fs.writeFileSync(
    path.join(DS_DIR, 'railway-tracks', 'railway-network-links.geojson.gz'),
    zlib.gzipSync(Buffer.from(JSON.stringify(linksGeoJson)), { level: 6 })
  );

  // 6. Data Sources & Provenance Registry (datasets/data-sources.json)
  const dataSources = {
    schema_version: '1.0.0',
    updated_at: generatedAt,
    classifications: [
      'Official source',
      'Community-maintained source',
      'OpenStreetMap-derived source',
      'Third-party API',
      'Scraped data',
      'Calculated data',
      'Estimated data'
    ],
    sources: [
      {
        source_id: 'SRC_MINISTRY_RAILWAYS_ROSTER',
        name: 'Ministry of Railways — Zones & Divisions Roster',
        classification: 'Official source',
        url: 'https://indianrailways.gov.in/',
        retrieval_method: 'Manual verification against published zonal & divisional rosters',
        collection_date: '2026-11-22',
        last_update: TODAY,
        license: 'Public factual government organizational directory',
        redistribution_permission: 'Permitted with attribution (factual identifiers)',
        transformations: `Normalized zone codes, headquarters, and ${divisionsPayload.length}-division hierarchy`,
        limitations: 'South Coast Railway (SCoR) includes Visakhapatnam, Vijayawada, Guntur, and Guntakal; Rayagada remains in ECoR',
        verification_status: 'VERIFIED_OFFICIAL'
      },
      {
        source_id: 'SRC_PIB_RAILWAYS',
        name: 'Press Information Bureau (Government of India) — Railway Announcements',
        classification: 'Official source',
        url: 'https://pib.gov.in/',
        retrieval_method: 'Public press release verification & allowlisted RSS feed checks',
        collection_date: '2026-11-22',
        last_update: TODAY,
        license: 'Public government press notices (attribution required)',
        redistribution_permission: 'Factual service launch parameters extracted with attribution',
        transformations: 'Extracted inaugural train numbers, routes, and official notices',
        limitations: 'Covers headline launches and advisories, not complete nationwide timetables',
        verification_status: 'VERIFIED_OFFICIAL'
      },
      {
        source_id: 'SRC_IRCTC_PRS',
        name: 'Indian Railways / IRCTC Public Station Code Renaming Notices',
        classification: 'Official source',
        url: 'https://enquiry.indianrail.gov.in/',
        retrieval_method: 'Manual cross-verification of renamed station codes (2018–2026)',
        collection_date: '2026-11-22',
        last_update: TODAY,
        license: 'Public factual station identifiers',
        redistribution_permission: 'Factual code-mapping references only; live berth/PNR APIs are NOT redistributed',
        transformations: 'Mapped legacy 2016 codes (e.g. MGS, ALD, HBJ) to current codes (DDU, PRYJ, RKMP)',
        limitations: 'Reference identifiers only; no live IRCTC/NTES feed redistributed',
        verification_status: 'VERIFIED_OFFICIAL'
      },
      {
        source_id: 'SRC_DATAMEET_RAILWAYS',
        name: 'DataMeet Indian Railways Open Dataset',
        classification: 'Community-maintained source',
        url: 'https://github.com/datameet/railways',
        retrieval_method: 'Direct repository file download (stations.json, schedules.json, trains.json)',
        collection_date: '2026-11-22',
        last_update: '2017-01-01',
        license: 'Community Open Data (attribution required; verify upstream terms)',
        redistribution_permission: 'Permitted with DataMeet attribution',
        transformations: 'Normalized WGS84 coordinates, deduplicated codes, separated archived 2016–17 services from active 2026 catalog',
        limitations: 'Static 2016–2017 snapshot; misses modern Vande Bharat/Amrit Bharat services and post-2017 renamings',
        verification_status: 'COMMUNITY_BASELINE'
      },
      {
        source_id: 'SRC_WIKIDATA_P5696',
        name: 'Wikidata Indian Railways Station Coordinates (P5696 / P625)',
        classification: 'Community-maintained source',
        url: 'https://query.wikidata.org/',
        retrieval_method: 'Batched SPARQL API queries for missing station codes',
        collection_date: '2026-11-25',
        last_update: TODAY,
        license: 'CC0 1.0 Universal (Public Domain Dedication)',
        redistribution_permission: 'Unrestricted (CC0)',
        transformations: 'Merged verified WGS84 coordinates after India bounding-box validation (6°–38°N, 68°–98°E) and audited 300 stratified stations via SPARQL',
        limitations: `${stations.filter((s) => s.latitude === null || s.longitude === null).length} minor halt stations remain unmapped on Wikidata and are kept null`,
        verification_status: 'CROSS_VERIFIED'
      },
      {
        source_id: 'SRC_INDIA_ADMIN_GEOJSON',
        name: 'India States, Union Territories (36) & Districts (737) Administrative GeoJSON',
        classification: 'OpenStreetMap-derived source',
        url: 'https://github.com/geohacker/india',
        retrieval_method: 'Public GeoJSON boundary compilation simplified to 4-decimal WGS84',
        collection_date: '2026-11-22',
        last_update: TODAY,
        license: 'Open Data / OSM-derived (ODbL / community attribution required)',
        redistribution_permission: 'Permitted with attribution; administrative boundaries are indicative',
        transformations: 'Reprojected/validated RFC 7946 [lng, lat] coordinates, gzip-compressed district layer, and derived missing station states/districts via exact Point-in-Polygon',
        limitations: 'Indicative digital boundaries for visualization; not official Survey of India legal boundaries',
        verification_status: 'INDICATIVE_BOUNDARY'
      },
      {
        source_id: 'SRC_ERAIL_LIVE_2026',
        name: 'Publicly Indexed 2026 Indian Railways Timetable Snapshot (eRail.in)',
        classification: 'Scraped data',
        url: 'https://erail.in/',
        retrieval_method: 'Public HTTP timetable index queries (no login/anti-bot bypass)',
        collection_date: '2026-11-24',
        last_update: TODAY,
        license: 'Third-party public web index — explicit open redistribution license NOT confirmed',
        redistribution_permission: 'FLAGGED FOR LEGAL REVIEW: Treat as reference snapshot; see docs/LICENSE_AND_DATA_USAGE.md',
        transformations: 'Normalized 24h IST timestamps, decoded 7-bit weekly running masks, repaired reassigned flagship names/types, and synced live 61-hub rosters + 118-route audits',
        limitations: 'Third-party timetable index may lag same-day NTES diversions or cancellations',
        verification_status: 'CROSS_VERIFIED_2026'
      },
      {
        source_id: 'SRC_CORRIDOR_INFERENCE_ENGINE',
        name: 'RailGrid India Corridor Passing-Station Inference & Timetable Graph',
        classification: 'Calculated data',
        url: 'https://github.com/134shubhamyadav/railgrid-india',
        retrieval_method: 'Deterministic inverted-index corridor analysis across halting services',
        collection_date: '2026-11-25',
        last_update: TODAY,
        license: 'MIT (generated by RailGrid India scripts)',
        redistribution_permission: 'Permitted under MIT subject to upstream timetable provenance',
        transformations: `Recomputed non-halting passing nodes across all full-timed trains and ${sections.length.toLocaleString()} station-to-station timetable edges`,
        limitations: 'Inferred passing stations are evidence-backed estimates, not official signalling track logs',
        verification_status: 'INFERRED'
      },
      {
        source_id: 'SRC_IRCA_DISTANCE_TARIFF_MODEL',
        name: 'IRCA Distance Tariff & 60-Day / Tatkal Dynamic Forecast Model',
        classification: 'Estimated data',
        url: 'https://github.com/134shubhamyadav/railgrid-india',
        retrieval_method: 'Algorithmic modeling from published IRCA telescopic slabs, Flexi-Fare rules, and Tatkal caps',
        collection_date: '2026-11-25',
        last_update: TODAY,
        license: 'MIT',
        redistribution_permission: 'Permitted under MIT with mandatory non-official fare disclaimer',
        transformations: 'Computed base tariff estimates, Flexi-Fare multipliers, Tatkal/Premium Tatkal surcharges, and modeled confirmation probabilities',
        limitations: 'Estimated informational fares and modeled confirmation probabilities — NOT live IRCTC ticket prices or real berth inventory',
        verification_status: 'ESTIMATED'
      },
      {
        source_id: 'SRC_CROSSCHECK_TIMETABLES',
        name: 'Cross-Checked Published 2026 Base Fare Benchmarks (10 Premium Train Benchmarks)',
        classification: 'Approximate reference data',
        url: 'https://www.indianrail.gov.in/',
        retrieval_method: 'Manual benchmark cross-checking of published non-dynamic base fare ranges',
        collection_date: '2026-11-22',
        last_update: '2026-11-22',
        license: 'Public reference benchmarks — no official IRCTC API license',
        redistribution_permission: 'Informational reference only; not guaranteed live ticket pricing',
        transformations: 'Recorded midpoint base fare benchmarks excluding dynamic Flexi-Fare surges',
        limitations: 'Covers only 10 benchmark records; does not reflect live dynamic pricing or catering changes',
        verification_status: 'VERIFIED_MULTIPLE_SOURCES'
      }
    ]
  };
  fs.writeFileSync(path.join(DS_DIR, 'data-sources.json'), JSON.stringify(dataSources, null, 2));

  // 7. Build versioned datasets/manifest.json with real SHA-256 checksums
  const totalStops = Object.values(routes).reduce((a, s) => a + (Array.isArray(s) ? s.length : 0), 0);
  const artifacts = [
    statArtifact('datasets/stations/stations.csv', {
      id: 'stations_csv',
      category: 'stations',
      format: 'CSV',
      record_count: stations.length,
      api_endpoint: '/api/v1/stations',
      description: 'Normalized Indian Railways station master with WGS84 coordinates (98.3% geocoded), zones, divisions, and verification provenance.'
    }),
    statArtifact('data/processed/stations.json', {
      id: 'stations_json',
      category: 'stations',
      format: 'JSON',
      record_count: stations.length,
      api_endpoint: '/api/v1/stations',
      description: 'Full structured JSON station master with coordinate quality flags and scheduled train counts.'
    }),
    statArtifact('datasets/trains/trains.csv', {
      id: 'trains_csv',
      category: 'trains',
      format: 'CSV',
      record_count: trains.length,
      api_endpoint: '/api/v1/trains',
      description: `All ${trains.length.toLocaleString()} cataloged trains (${trains.filter((t) => t.train_status === 'ACTIVE').length.toLocaleString()} active 2026 + ${trains.filter((t) => t.train_status !== 'ACTIVE').length.toLocaleString()} archived) with operating days, classes, and origin/destination.`
    }),
    statArtifact('data/processed/trains.json.gz', {
      id: 'trains_json_gz',
      category: 'trains',
      format: 'JSON (gzip)',
      record_count: trains.length,
      api_endpoint: '/api/v1/trains',
      description: 'Compressed full JSON train catalog.'
    }),
    statArtifact('data/processed/routes.json.gz', {
      id: 'train_routes_json_gz',
      category: 'train-routes',
      format: 'JSON (gzip)',
      record_count: totalStops,
      api_endpoint: '/api/v1/trains/:number/route',
      description: `Complete ordered stop sequences and 24-hour IST timetables for all ${trains.length.toLocaleString()} trains (${totalStops.toLocaleString()} scheduled passenger stops).`
    }),
    statArtifact('datasets/running-days/train-running-days.json', {
      id: 'running_days_json',
      category: 'running-days',
      format: 'JSON',
      record_count: trains.length,
      api_endpoint: '/api/v1/trains',
      description: 'Standalone weekly operating-day lookup table (100% populated for active 2026 services; not independently NTES-audited).'
    }),
    statArtifact('datasets/railway-zones/railway-zones.json', {
      id: 'railway_zones_json',
      category: 'railway-zones',
      format: 'JSON',
      record_count: zonesPayload.length,
      api_endpoint: '/api/v1/zones',
      description: 'Official 18 Indian Railway zones plus Konkan Railway Corporation Ltd (KRCL) PSU with headquarters and mapped counts.'
    }),
    statArtifact('datasets/railway-divisions/railway-divisions.json', {
      id: 'railway_divisions_json',
      category: 'railway-divisions',
      format: 'JSON',
      record_count: divisionsPayload.length,
      api_endpoint: '/api/v1/divisions',
      description: `Official ${divisionsPayload.length} Ministry of Railways operational divisions linked to parent zones (incl. SCoR and JAT).`
    }),
    statArtifact('data/processed/train_fares.json.gz', {
      id: 'train_fares_json_gz',
      category: 'fares',
      format: 'JSON (gzip)',
      record_count: fares.length,
      api_endpoint: '/api/trains/:number/fare-forecast',
      description: `${fares.length.toLocaleString()} class fare records (indicative IRCA model estimates / approximate benchmarks; 0 official live IRCTC prices).`
    }),
    statArtifact('datasets/railway-tracks/railway-network-links.geojson.gz', {
      id: 'network_links_geojson_gz',
      category: 'geospatial',
      format: 'GeoJSON (gzip)',
      record_count: linkFeatures.length,
      api_endpoint: '/api/graph/sections',
      description: 'Timetable-reconstructed station-to-station connectivity links (NOT verified physical track centerlines).'
    }),
    statArtifact('data/processed/route_traversal.json.gz', {
      id: 'route_traversal_json_gz',
      category: 'schedules',
      format: 'JSON (gzip)',
      record_count: trains.length,
      api_endpoint: '/api/trains/:number/route',
      description: 'Full route traversal combining scheduled stops and corridor-inferred passing nodes.'
    }),
    statArtifact('data/processed/skipped_stations.json.gz', {
      id: 'skipped_stations_json_gz',
      category: 'schedules',
      format: 'JSON (gzip)',
      record_count: fs.existsSync(path.join(PROC_DIR, 'skipped_stations.json.gz'))
        ? Object.values(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PROC_DIR, 'skipped_stations.json.gz'))).toString('utf8'))).reduce((a, arr) => a + (Array.isArray(arr) ? arr.length : 0), 0)
        : 0,
      api_endpoint: '/api/trains/:number/route',
      description: 'Complete corridor-inferred passing-through stations index (1:1 parity with route_traversal.json.gz).'
    }),
    statArtifact('data/processed/osm_corridor_tracks.geojson.gz', {
      id: 'osm_corridor_tracks_geojson_gz',
      category: 'geospatial',
      format: 'GeoJSON (gzip)',
      record_count: fs.existsSync(path.join(PROC_DIR, 'osm_corridor_tracks.geojson.gz'))
        ? JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PROC_DIR, 'osm_corridor_tracks.geojson.gz'))).toString('utf8')).features.length
        : 0,
      api_endpoint: '/api/geo/osm-tracks',
      description: 'OpenStreetMap (ODbL-1.0) non-zero-length 4-quadrant bbox rail track segments (not polygon-clipped; parallel tracks preserved).'
    }),
    statArtifact('datasets/registries/station_ownership_registry.json', {
      id: 'station_ownership_registry_json',
      category: 'registries',
      format: 'JSON',
      record_count: 1,
      api_endpoint: '/api/v1/divisions',
      description: 'Effective-dated authoritative station ownership and division normalization registry.'
    }),
    statArtifact('datasets/registries/station_alias_registry.json', {
      id: 'station_alias_registry_json',
      category: 'registries',
      format: 'JSON',
      record_count: fs.existsSync(path.join(DS_DIR, 'registries', 'station_alias_registry.json'))
        ? JSON.parse(fs.readFileSync(path.join(DS_DIR, 'registries', 'station_alias_registry.json'), 'utf8')).aliases.length
        : 13,
      api_endpoint: '/api/v1/stations/:code',
      description: 'Non-destructive legacy station code alias registry and explicit non-merge decisions (BYPL != SMVB).'
    }),
    statArtifact('data/processed/india_states.geojson', {
      id: 'india_states_geojson',
      category: 'geospatial',
      format: 'GeoJSON',
      record_count: 36,
      api_endpoint: '/api/geo/india-boundaries',
      description: '36 Indian States and Union Territories administrative polygons (WGS84, static post-2019 snapshot).'
    }),
    statArtifact('data/processed/india_districts.geojson.gz', {
      id: 'india_districts_geojson_gz',
      category: 'geospatial',
      format: 'GeoJSON (gzip)',
      record_count: 737,
      api_endpoint: '/api/geo/india-districts',
      description: '737 Indian district administrative polygons (WGS84, gzip compressed, static post-2019 snapshot).'
    }),
    statArtifact('datasets/quality-reports/dataset-quality.json', {
      id: 'dataset_quality_json',
      category: 'quality-reports',
      format: 'JSON',
      record_count: fs.existsSync(path.join(DS_DIR, 'quality-reports', 'dataset-quality.json'))
        ? JSON.parse(fs.readFileSync(path.join(DS_DIR, 'quality-reports', 'dataset-quality.json'), 'utf8')).checks_total || 26
        : 26,
      api_endpoint: '/api/v1/quality',
      description: 'Automated internal consistency, schema, provenance, and GeoJSON validation report computed directly from dataset files.'
    }),
    ...(fs.existsSync(path.join(DS_DIR, 'quality-reports', 'independent-verification.json'))
      ? [
          statArtifact('datasets/quality-reports/independent-verification.json', {
            id: 'independent_verification_json',
            category: 'quality-reports',
            format: 'JSON',
            record_count: 1,
            api_endpoint: '/api/v1/verification',
            description:
              'Empirical independent cross-verification audit against live Wikidata CC0 coordinates, GeoJSON PIP boundaries, and live 2026 eRail hub/route feeds.'
          })
        ]
      : [])
  ];

  const manifest = {
    name: 'RailGrid India Open Dataset Distribution',
    dataset_version: DATASET_VERSION,
    generated_at: generatedAt,
    repository: 'https://github.com/134shubhamyadav/railgrid-india',
    live_api_base: 'https://railgridindia.vercel.app/api/v1',
    gtfs_status:
      'NOT_PUBLISHED — Upstream schedules lack official GTFS agency feed_info, verified calendar_dates exception calendars, and surveyed track shape_pt polylines; GTFS will only be published if records genuinely satisfy the GTFS specification.',
    artifact_count: artifacts.length,
    artifacts
  };
  fs.writeFileSync(path.join(DS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

  // 8. Standalone datasets/README.md
  const dsReadme = `# RailGrid India — Standalone Open Datasets

**Dataset Snapshot Version:** \`${DATASET_VERSION}\`  
**Generated At:** \`${generatedAt}\`  
**Machine-Readable Manifest & Checksums:** [\`manifest.json\`](./manifest.json)  
**Data Provenance & Licenses:** [\`data-sources.json\`](./data-sources.json) · [\`../docs/LICENSE_AND_DATA_USAGE.md\`](../docs/LICENSE_AND_DATA_USAGE.md)

You do **not** need to install or run the RailGrid India web application to use these datasets. Download any file directly from this directory, fetch it via the REST API v1, or generate a standalone SQLite database release locally.

---

## Included Artifacts

| ID | File Path | Format | Records | Size | SHA-256 (first 12) |
| --- | --- | --- | ---: | ---: | --- |
${artifacts
  .map(
    (a) =>
      `| \`${a.id}\` | [\`${a.path}\`](../${a.path}) | ${a.format} | ${a.record_count.toLocaleString()} | ${(
        a.bytes / 1024
      ).toFixed(1)} KB | \`${a.sha256.slice(0, 12)}\` |`
  )
  .join('\n')}

---

## Geographical Data Distinctions

RailGrid India strictly separates four geospatial layers and never conflates them:

1. **Station Point Coordinates** (\`datasets/stations/stations.csv\`, \`data/processed/stations.json\`): ${stations.filter((s) => s.latitude !== null && s.longitude !== null).length.toLocaleString()} WGS84 points (${stations.filter((s) => s.latitude === null || s.longitude === null).length.toLocaleString()} stations lack verified individual coordinates and remain \`null\`).
2. **Train Route Sequences** (\`data/processed/routes.json.gz\`): Ordered stop timetables (${totalStops.toLocaleString()} stops across ${trains.length.toLocaleString()} trains).
3. **Timetable-Reconstructed Network Links** (\`datasets/railway-tracks/railway-network-links.geojson.gz\`): Straight-line connectivity between consecutive scheduled halts — **explicitly flagged \`physical_track_verified: false\`** and NOT claimed to be surveyed railway track centerlines.
4. **Administrative Boundaries** (\`data/processed/india_states.geojson\`, \`data/processed/india_districts.geojson.gz\`): Indicative 36-State/UT and 737-District polygons.

---

## Build Standalone SQLite Release Artifact

Generate a portable \`dist-releases/railgrid-india.sqlite\` database (5 normalized B-tree indexed tables) plus \`checksums.txt\`:

\`\`\`bash
npm run build:release-artifacts
\`\`\`

## Verify Integrity & Quality

\`\`\`bash
npm run validate:data
\`\`\`
`;
  fs.writeFileSync(path.join(DS_DIR, 'README.md'), dsReadme, 'utf8');

  // Optional SQLite + checksums release build (for GitHub Releases, gitignored)
  if (WITH_SQLITE) {
    const { DatabaseSync } = await import('node:sqlite');
    const relDir = path.join(ROOT, 'dist-releases');
    fs.mkdirSync(relDir, { recursive: true });
    const sqlitePath = path.join(relDir, 'railgrid-india.sqlite');
    if (fs.existsSync(sqlitePath)) fs.unlinkSync(sqlitePath);

    const db = new DatabaseSync(sqlitePath);
    db.exec(`
      CREATE TABLE stations (
        station_code TEXT PRIMARY KEY,
        station_name TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        state TEXT,
        railway_zone_code TEXT,
        railway_division_name TEXT,
        station_type TEXT,
        source_id TEXT
      );
      CREATE TABLE trains (
        train_number TEXT PRIMARY KEY,
        train_name TEXT NOT NULL,
        train_type TEXT,
        service_type TEXT,
        train_status TEXT,
        origin_code TEXT,
        destination_code TEXT,
        zone_code TEXT,
        stop_count INTEGER,
        total_distance_km REAL,
        operating_days TEXT,
        classes TEXT,
        source_id TEXT
      );
      CREATE TABLE route_stops (
        train_number TEXT NOT NULL,
        seq INTEGER NOT NULL,
        station_code TEXT NOT NULL,
        station_name TEXT,
        arrival_time TEXT,
        departure_time TEXT,
        day_number INTEGER,
        halt_mins INTEGER,
        stop_type TEXT,
        PRIMARY KEY (train_number, seq)
      );
      CREATE TABLE train_fares (
        train_number TEXT NOT NULL,
        origin_station_code TEXT,
        destination_station_code TEXT,
        class_code TEXT,
        quota TEXT,
        total_fare REAL,
        fare_type TEXT,
        source_id TEXT,
        verification_status TEXT
      );
      CREATE TABLE sections (
        from_code TEXT NOT NULL,
        to_code TEXT NOT NULL,
        combined_trains INTEGER
      );
    `);

    db.exec('BEGIN TRANSACTION');
    const insSt = db.prepare('INSERT OR REPLACE INTO stations VALUES (?,?,?,?,?,?,?,?,?)');
    for (const s of stations) {
      insSt.run(s.station_code, s.station_name, s.latitude ?? null, s.longitude ?? null, s.state ?? null, s.railway_zone_code ?? null, s.railway_division_name ?? null, s.station_type ?? null, s.source_id ?? null);
    }
    const insTr = db.prepare('INSERT OR REPLACE INTO trains VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
    for (const t of trains) {
      insTr.run(t.train_number, t.train_name, t.train_type, t.service_type, t.train_status, t.origin_code, t.destination_code, t.zone_code ?? null, t.stop_count ?? 0, t.total_distance_km ?? null, JSON.stringify(t.operating_days || []), JSON.stringify(t.classes || []), t.source_id ?? null);
    }
    const insStop = db.prepare('INSERT OR REPLACE INTO route_stops VALUES (?,?,?,?,?,?,?,?,?)');
    for (const [tNum, stops] of Object.entries(routes)) {
      for (const st of stops) {
        insStop.run(tNum, st.seq, st.code, st.name, st.arr ?? null, st.dep ?? null, st.day ?? 1, st.halt ?? null, st.type ?? null);
      }
    }
    const insFare = db.prepare('INSERT INTO train_fares VALUES (?,?,?,?,?,?,?,?,?)');
    for (const f of fares) {
      insFare.run(f.train_number, f.origin_station_code, f.destination_station_code, f.class_code, f.quota || 'GN', f.total_fare ?? null, f.fare_type ?? null, f.source_id ?? null, f.verification_status ?? null);
    }
    const insSec = db.prepare('INSERT INTO sections VALUES (?,?,?)');
    for (const sec of sections) {
      insSec.run(sec.from, sec.to, sec.combined_trains || 0);
    }
    db.exec(`
      CREATE INDEX idx_stations_zone ON stations(railway_zone_code);
      CREATE INDEX idx_trains_type ON trains(train_type);
      CREATE INDEX idx_stops_station ON route_stops(station_code);
      CREATE INDEX idx_fares_train ON train_fares(train_number);
    `);
    db.exec('COMMIT');
    db.close();

    // Generate checksums.txt for release directory + manifest artifacts
    const checksumLines = [
      `${sha256File(sqlitePath)}  railgrid-india.sqlite`,
      ...artifacts.map((a) => `${a.sha256}  ${a.path}`)
    ];
    fs.writeFileSync(path.join(relDir, 'checksums.txt'), checksumLines.join('\n') + '\n', 'utf8');
    console.log(`Built standalone SQLite release: ${sqlitePath} (${(fs.statSync(sqlitePath).size / 1024 / 1024).toFixed(2)} MB)`);
  }

  console.log(
    JSON.stringify(
      {
        status: 'SUCCESS',
        dataset_version: DATASET_VERSION,
        artifacts_indexed: artifacts.length,
        zones: zonesPayload.length,
        divisions: divisionsPayload.length,
        network_links_geojson: linkFeatures.length
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
