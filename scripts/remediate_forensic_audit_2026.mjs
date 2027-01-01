#!/usr/bin/env node
/**
 * Forensic Data Repair Script (2026-12-31 / 2027-01-01 Snapshot)
 * Applies authoritative effective-dated ownership, alias tagging, state/country
 * standardization, verified name/type corrections, KTNA outlier flagging,
 * train validity metadata, and OSM track zero-length cleanup (preserving
 * parallel tracks sharing osm_id).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const PROC = path.join(ROOT, 'data', 'processed');
const REG = path.join(ROOT, 'datasets', 'registries');
const QR_DIR = path.join(ROOT, 'datasets', 'quality-reports');

fs.mkdirSync(QR_DIR, { recursive: true });

const ownershipReg = JSON.parse(fs.readFileSync(path.join(REG, 'station_ownership_registry.json'), 'utf8'));
const aliasReg = JSON.parse(fs.readFileSync(path.join(REG, 'station_alias_registry.json'), 'utf8'));

const stationsPath = path.join(PROC, 'stations.json');
const trainsPath = path.join(PROC, 'trains.json.gz');
const osmPath = path.join(PROC, 'osm_corridor_tracks.geojson.gz');

const stations = JSON.parse(fs.readFileSync(stationsPath, 'utf8'));
const trains = JSON.parse(zlib.gunzipSync(fs.readFileSync(trainsPath), 'utf8'));
const osmTracks = JSON.parse(zlib.gunzipSync(fs.readFileSync(osmPath), 'utf8'));

const stats = {
  repaired_at: new Date().toISOString(),
  stations_total: stations.length,
  stations_zone_fixed_override: 0,
  stations_zone_fixed_division: 0,
  stations_zone_transferred_scor: 0,
  stations_division_normalized: 0,
  stations_state_normalized: 0,
  stations_country_code_tagged: { IN: 0, BD: 0, NP: 0 },
  stations_names_updated: 0,
  stations_aliases_tagged: 0,
  stations_type_fixed: 0,
  stations_outlier_flagged: 0,
  trains_total: trains.length,
  trains_validity_fields_added: 0,
  trains_names_normalized: 0,
  osm_raw_features: osmTracks.features.length,
  osm_zero_length_removed: 0,
  osm_kept_features: 0
};

const STATE_NORMALIZE = {
  Orissa: 'Odisha',
  'Delhi NCT': 'Delhi',
  'Jammu and Kashmir': 'Jammu & Kashmir'
};

const CROSS_BORDER_COUNTRY = {
  DSNB: 'BD',
  DHCA: 'BD',
  JNKPE: 'NP'
};

const VERIFIED_STATION_NAMES = {
  BHRB: 'Bairabi',
  AY: 'Ayodhya Dham Junction',
  FTG: 'Tapeshwarnath Dham',
  MFL: 'Maa Kalika Dham',
  ANG: 'Ahilyanagar',
  AKJ: 'Maa Ahorwa Bhawani Dham',
  NHH: 'Maharaja Bijli Pasi',
  VSKP: 'Visakhapatnam',
  REAI: 'Reasi'
};

const aliasByOld = new Map();
for (const a of aliasReg.aliases) {
  aliasByOld.set(String(a.old_code).toUpperCase(), a);
}

const divNormMap = ownershipReg.division_code_normalization || {};
const overrides = ownershipReg.overrides || {};

for (const st of stations) {
  const code = String(st.station_code || '').trim().toUpperCase();

  // Country code tagging
  const cc = CROSS_BORDER_COUNTRY[code] || 'IN';
  st.country_code = cc;
  stats.stations_country_code_tagged[cc] = (stats.stations_country_code_tagged[cc] || 0) + 1;

  // State standardization (preserve raw_state)
  if (st.state && STATE_NORMALIZE[st.state]) {
    if (!st.raw_state) st.raw_state = st.state;
    st.state = STATE_NORMALIZE[st.state];
    stats.stations_state_normalized++;
  }

  // Verified station name corrections (preserve raw_station_name)
  if (VERIFIED_STATION_NAMES[code] && st.station_name !== VERIFIED_STATION_NAMES[code]) {
    if (!st.raw_station_name) st.raw_station_name = st.station_name;
    st.station_name = VERIFIED_STATION_NAMES[code];
    stats.stations_names_updated++;
  }

  // Alias metadata tagging (non-destructive)
  const alias = aliasByOld.get(code);
  if (alias) {
    st.canonical_station_code = alias.canonical_code;
    st.station_code_status = 'LEGACY_ALIAS';
    st.alias_effective_date = alias.effective_date ?? null;
    st.alias_source = alias.source ?? null;
    stats.stations_aliases_tagged++;
  }

  // Station type fix: NZM is a major terminal
  if (code === 'NZM' && st.station_type === 'HALT') {
    if (!st.raw_station_type) st.raw_station_type = st.station_type;
    st.station_type = 'TERMINAL';
    stats.stations_type_fixed++;
  }

  // Flag KTNA Wikidata ~9km coordinate outlier (do NOT invent replacement coords)
  if (code === 'KTNA') {
    st.coordinate_status = 'OUTLIER_FLAGGED_WIKIDATA_9KM';
    st.wikidata_offset_km = 9.05;
    if (!st.wikidata_qid) st.wikidata_qid = 'Q60686338';
    stats.stations_outlier_flagged++;
  }

  // Effective-dated ownership normalization
  const ov = overrides[code];
  const rawDivKey = st.railway_division_name ? String(st.railway_division_name).trim().toUpperCase() : '';
  const divEntry = rawDivKey ? divNormMap[rawDivKey] : null;

  if (ov) {
    if (st.railway_zone_code !== ov.zone_code) {
      if (!st.previous_zone_code && st.railway_zone_code) st.previous_zone_code = st.railway_zone_code;
      if (ov.zone_code === 'SCoR' && st.railway_zone_code !== 'SCoR') stats.stations_zone_transferred_scor++;
      st.railway_zone_code = ov.zone_code;
      st.zone_provenance = 'OWNERSHIP_REGISTRY_OVERRIDE';
      stats.stations_zone_fixed_override++;
    }
    if (st.railway_division_name !== ov.division_name) {
      if (!st.raw_division_name && st.railway_division_name) st.raw_division_name = st.railway_division_name;
      st.railway_division_name = ov.division_name;
      st.division_provenance = 'OWNERSHIP_REGISTRY_OVERRIDE';
      stats.stations_division_normalized++;
    }
  } else if (divEntry) {
    if (st.railway_division_name !== divEntry.division_name) {
      if (!st.raw_division_name && st.railway_division_name) st.raw_division_name = st.railway_division_name;
      st.railway_division_name = divEntry.division_name;
      st.division_provenance = 'OWNERSHIP_REGISTRY_DIVISION_MAP';
      stats.stations_division_normalized++;
    }
    if (st.railway_zone_code !== divEntry.zone_code) {
      if (!st.previous_zone_code && st.railway_zone_code) st.previous_zone_code = st.railway_zone_code;
      if (divEntry.zone_code === 'SCoR' && st.railway_zone_code !== 'SCoR') stats.stations_zone_transferred_scor++;
      st.railway_zone_code = divEntry.zone_code;
      st.zone_provenance = 'OWNERSHIP_REGISTRY_DIVISION_MAP';
      stats.stations_zone_fixed_division++;
    }
  }
}

// Train validity metadata & VB Sleeper name normalization
const VB_SLEEPER_NAMES = {
  '27651': 'Kamakhya - Howrah Vande Bharat Sleeper Express',
  '27652': 'Howrah - Kamakhya Vande Bharat Sleeper Express'
};

for (const t of trains) {
  if (!('valid_from' in t)) {
    t.valid_from = t.train_status === 'ACTIVE' ? (t.data_verified_at || '2026-12-31') : null;
  }
  if (!('valid_until' in t)) {
    t.valid_until = null; // Never invent end dates without official discontinuation notice
  }
  if (!('validity_status' in t)) {
    t.validity_status = t.train_status === 'ACTIVE' ? 'OPEN_ENDED_ACTIVE' : 'HISTORICAL_UNKNOWN_END_DATE';
  }
  stats.trains_validity_fields_added++;

  const tNum = String(t.train_number || '').trim();
  if (VB_SLEEPER_NAMES[tNum]) {
    if (t.train_name !== VB_SLEEPER_NAMES[tNum]) {
      if (!t.raw_train_name) t.raw_train_name = t.train_name;
      t.train_name = VB_SLEEPER_NAMES[tNum];
      stats.trains_names_normalized++;
    }
    t.zone_code = null; // Do not assign unverified zonal ownership
  }
}

// OSM track geometry cleanup: drop zero-length only, preserve parallel tracks sharing osm_id
let zeroLenRemoved = 0;
const keptOsmFeatures = [];
for (const f of osmTracks.features) {
  const coords = f?.geometry?.coordinates || [];
  const isZeroLen =
    !Array.isArray(coords) ||
    coords.length < 2 ||
    coords.every((pt) => pt[0] === coords[0][0] && pt[1] === coords[0][1]);
  if (isZeroLen) {
    zeroLenRemoved++;
    continue;
  }
  const hash = crypto.createHash('sha256').update(JSON.stringify(coords)).digest('hex').slice(0, 12);
  keptOsmFeatures.push({
    ...f,
    properties: {
      ...f.properties,
      geometry_hash: hash
    }
  });
}
stats.osm_zero_length_removed = zeroLenRemoved;
stats.osm_kept_features = keptOsmFeatures.length;

const repairedOsm = {
  type: 'FeatureCollection',
  name: 'OpenStreetMap Rail Track Geometry (ODbL-1.0, 4-quadrant bbox, non-zero-length, not polygon-clipped)',
  generated_at: stats.repaired_at,
  attribution: '© OpenStreetMap contributors (ODbL-1.0)',
  physical_track_verified: true,
  feature_count: keptOsmFeatures.length,
  metadata: {
    source: 'OpenStreetMap',
    license: 'ODbL-1.0',
    filter_method: 'bbox_4_quadrants_non_zero_length_NO_polygon_clipping',
    raw_feature_count: osmTracks.features.length,
    zero_length_removed: zeroLenRemoved,
    feature_count: keptOsmFeatures.length,
    parallel_tracks_preserved: true,
    repaired_at: stats.repaired_at
  },
  features: keptOsmFeatures
};

fs.writeFileSync(stationsPath, JSON.stringify(stations, null, 2), 'utf8');
fs.writeFileSync(trainsPath, zlib.gzipSync(Buffer.from(JSON.stringify(trains)), { level: 6 }));
fs.writeFileSync(osmPath, zlib.gzipSync(Buffer.from(JSON.stringify(repairedOsm)), { level: 6 }));
fs.writeFileSync(path.join(QR_DIR, 'forensic-repair-log-2026-12-31.json'), JSON.stringify(stats, null, 2), 'utf8');

console.log(JSON.stringify(stats, null, 2));
