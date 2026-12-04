import fs from 'fs';
import path from 'path';
import {
  VERIFIED_STATION_OVERLAY,
  VERIFIED_MODERN_AND_SUBURBAN_TRAINS
} from './verified_modern_and_suburban_overlay.mjs';

const RAW_DIR = path.resolve('data/raw');
const OUT_DIR = path.resolve('data/processed');
fs.mkdirSync(OUT_DIR, { recursive: true });

console.log('[ETL] Starting Indian Railways Verified Data Pipeline...');

const rawStations = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'stations.json'), 'utf8'));
const rawTrains = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'trains.json'), 'utf8'));
const rawSchedules = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'schedules.json'), 'utf8'));

// Known 2017–2026 official renamings, new terminals, and verified suburban station overlay
const STATION_OVERLAY = VERIFIED_STATION_OVERLAY;

const RENAME_BY_OLD = new Map(STATION_OVERLAY.filter(s => s.old_code).map(s => [s.old_code, s]));

// Normalize train type classification (preserving original source_classification)
function standardizeTrainType(rawType, trainName) {
  const nameUpper = (trainName || '').toUpperCase();
  const typeUpper = (rawType || '').toUpperCase().trim();
  if (nameUpper.includes('VANDE BHARAT SLEEPER') || typeUpper === 'VBS') return 'Vande Bharat Sleeper';
  if (nameUpper.includes('NAMO BHARAT') || typeUpper === 'NBRR') return 'Namo Bharat Rapid Rail';
  if (nameUpper.includes('VANDE BHARAT')) return 'Vande Bharat';
  if (nameUpper.includes('AMRIT BHARAT')) return 'Amrit Bharat';
  if (nameUpper.includes('TEJAS')) return 'Tejas';
  if (nameUpper.includes('HUMSAFAR')) return 'Humsafar';
  if (nameUpper.includes('SAMPARK KRANTI')) return 'Sampark Kranti';
  if (nameUpper.includes('DOUBLE DECKER')) return 'Double Decker';
  if (typeUpper === 'RAJ' || nameUpper.includes('RAJDHANI')) return 'Rajdhani';
  if (typeUpper === 'SHTB' || (nameUpper.includes('SHATABDI') && !nameUpper.includes('JAN SHATABDI'))) return 'Shatabdi';
  if (typeUpper === 'JSHTB' || nameUpper.includes('JAN SHATABDI')) return 'Jan Shatabdi';
  if (typeUpper === 'DRNT' || nameUpper.includes('DURONTO')) return 'Duronto';
  if (typeUpper === 'GR' || nameUpper.includes('GARIB RATH')) return 'Garib Rath';
  if (typeUpper === 'SF' || nameUpper.includes('SF ') || nameUpper.includes('SUPERFAST')) return 'Superfast';
  if (typeUpper === 'EXP' || nameUpper.includes('EXPRESS')) return 'Express';
  if (typeUpper === 'MAIL' || nameUpper.includes('MAIL')) return 'Mail';
  if (typeUpper === 'MEMU' || nameUpper.includes('MEMU')) return 'MEMU';
  if (typeUpper === 'DEMU' || nameUpper.includes('DEMU')) return 'DEMU';
  if (typeUpper === 'PASS' || nameUpper.includes('PASSENGER')) return 'Passenger';
  if (['HYD', 'DEL', 'SUB', 'EMU', 'MMTS', 'LOCAL'].includes(typeUpper) || nameUpper.includes('MMTS') || nameUpper.includes('LOCAL') || nameUpper.includes('EMU')) return 'Suburban';
  if (nameUpper.includes('SPECIAL') || nameUpper.includes('SPL')) return 'Special';
  return rawType ? 'Other' : 'Unknown';
}

function parseTimeToMins(t) {
  if (!t || t === 'None' || t === 'null' || t === '--') return null;
  const parts = String(t).trim().split(':');
  if (parts.length < 2) return null;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function formatHHMM(t) {
  const mins = parseTimeToMins(t);
  if (mins === null) return null;
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// ---------------------------------------------------------------------------
// PHASE 3: STATION MASTER COLLECTION & QUALITY AUDIT
// ---------------------------------------------------------------------------
const stationMap = new Map();
const coordBuckets = new Map();
const quality = {
  generated_at: '2026-11-22',
  stations: {
    raw_count: rawStations.features.length,
    normalized_count: 0,
    valid_coordinates: 0,
    missing_coordinates: 0,
    out_of_india_coordinates: 0,
    duplicate_station_codes: 0,
    duplicate_coordinate_groups: 0,
    duplicate_coordinate_stations: 0,
    missing_zone: 0,
    missing_state: 0,
    operational_cabin_codes: 0,
    renamed_legacy_codes_flagged: 0,
    modern_verified_additions: 0,
    sample_anomalies: []
  },
  trains: {
    raw_count: rawTrains.features.length,
    normalized_count: 0,
    duplicate_train_numbers: 0,
    leading_zero_train_numbers: 0,
    missing_distance: 0,
    missing_route_in_schedules: 0,
    special_number_pattern_trains: 0,
    missing_operating_days_in_baseline: 0,
    modern_verified_overlay: 0,
    type_distribution: {}
  },
  schedules: {
    raw_row_count: rawSchedules.length,
    normalized_stop_count: 0,
    distinct_trains_in_schedules: 0,
    orphan_station_codes: 0,
    missing_day_rows: 0,
    midnight_halt_transitions: 0,
    invalid_time_rows: 0,
    duplicate_consecutive_stops: 0
  },
  graph: {
    verified_directed_edges: 0,
    verified_undirected_sections: 0,
    connected_stations: 0,
    skipped_station_corridors_analyzed: 0
  }
};

for (const feat of rawStations.features) {
  const props = feat.properties || {};
  const code = String(props.code || '').trim();
  const name = String(props.name || '').trim();
  if (!code) continue;

  if (stationMap.has(code)) {
    quality.stations.duplicate_station_codes++;
    if (quality.stations.sample_anomalies.length < 25) {
      quality.stations.sample_anomalies.push({ code, issue: 'DUPLICATE_STATION_CODE', detail: `Duplicate entry for ${code}` });
    }
    continue;
  }

  const isCabin = /^(XX-|YY-|ZZ-)/i.test(code) || code.includes('-');
  if (isCabin) quality.stations.operational_cabin_codes++;

  let lng = null;
  let lat = null;
  let coordStatus = 'MISSING';
  if (feat.geometry && feat.geometry.type === 'Point' && Array.isArray(feat.geometry.coordinates) && feat.geometry.coordinates.length >= 2) {
    const rawLng = Number(feat.geometry.coordinates[0]);
    const rawLat = Number(feat.geometry.coordinates[1]);
    if (!Number.isNaN(rawLng) && !Number.isNaN(rawLat) && (rawLng !== 0 || rawLat !== 0)) {
      lng = Number(rawLng.toFixed(6));
      lat = Number(rawLat.toFixed(6));
      if (lat >= 6.0 && lat <= 38.0 && lng >= 68.0 && lng <= 98.0) {
        coordStatus = 'VALID_INDIA_WGS84';
        quality.stations.valid_coordinates++;
        const cKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
        if (!coordBuckets.has(cKey)) coordBuckets.set(cKey, []);
        coordBuckets.get(cKey).push(code);
      } else {
        coordStatus = 'OUT_OF_INDIA_BOUNDS';
        quality.stations.out_of_india_coordinates++;
        if (quality.stations.sample_anomalies.length < 25) {
          quality.stations.sample_anomalies.push({ code, issue: 'OUT_OF_INDIA_COORDINATES', detail: `lat=${lat}, lng=${lng}` });
        }
      }
    } else {
      quality.stations.missing_coordinates++;
    }
  } else {
    quality.stations.missing_coordinates++;
  }

  const zone = props.zone ? String(props.zone).trim() : null;
  const state = props.state ? String(props.state).trim() : null;
  if (!zone) quality.stations.missing_zone++;
  if (!state) quality.stations.missing_state++;

  const isJunction = /\b(JN|JUNCTION)\b/i.test(name);
  const isTerminus = /\b(TERMINUS|TERMINAL|CENTRAL|TML)\b/i.test(name);
  const isHalt = /\b(HALT|H)\b/i.test(name);
  const stationType = isCabin
    ? 'OPERATIONAL_CABIN'
    : isTerminus
    ? 'TERMINAL'
    : isJunction
    ? 'JUNCTION'
    : isHalt
    ? 'HALT'
    : 'MAINLINE_STATION';

  const renameInfo = RENAME_BY_OLD.get(code);
  if (renameInfo) quality.stations.renamed_legacy_codes_flagged++;

  stationMap.set(code, {
    station_id: `IR_STN_${code}`,
    station_code: code,
    station_code_status: renameInfo ? 'LEGACY_RENAMED' : 'ACTIVE',
    successor_code: renameInfo ? renameInfo.code : null,
    station_name: name || code,
    station_type: stationType,
    station_status: renameInfo ? 'HISTORICAL' : isCabin ? 'FREIGHT_OR_OPERATIONAL' : 'ACTIVE',
    latitude: lat,
    longitude: lng,
    coordinate_status: coordStatus,
    state: state,
    address: props.address ? String(props.address).trim() : null,
    railway_zone_code: zone,
    railway_division_name: null,
    junction_status: isJunction,
    station_timezone: 'Asia/Kolkata',
    source_id: 'SRC_DATAMEET_RAILWAYS',
    verification_status: renameInfo ? 'HISTORICAL' : coordStatus === 'VALID_INDIA_WGS84' ? 'VERIFIED_SECONDARY' : 'PARTIALLY_VERIFIED',
    data_verified_at: '2026-11-22',
    remarks: renameInfo
      ? `Officially renamed to ${renameInfo.name} (${renameInfo.code}). Preserved for historical timetable integrity.`
      : coordStatus === 'MISSING'
      ? 'Coordinates unavailable in DataMeet baseline; requires OSM/official geospatial enrichment.'
      : null
  });
}

// Add verified modern renamed, newly inaugurated & suburban station nodes
for (const ov of STATION_OVERLAY) {
  if (!stationMap.has(ov.code)) {
    quality.stations.modern_verified_additions++;
    quality.stations.valid_coordinates++;
    stationMap.set(ov.code, {
      station_id: `IR_STN_${ov.code}`,
      station_code: ov.code,
      station_code_status: 'ACTIVE',
      successor_code: null,
      station_name: ov.name,
      station_type: ov.suburban
        ? 'SUBURBAN_STATION'
        : /\b(TERMINAL|TERMINUS|CENTRAL)\b/i.test(ov.name)
          ? 'TERMINAL'
          : /\bJUNCTION\b/i.test(ov.name)
            ? 'JUNCTION'
            : 'MAINLINE_STATION',
      station_status: 'ACTIVE',
      latitude: ov.lat,
      longitude: ov.lng,
      coordinate_status: 'VALID_INDIA_WGS84',
      state: ov.state,
      address: `${ov.name}, ${ov.state}`,
      railway_zone_code: ov.zone,
      railway_division_name: ov.division,
      junction_status: /\bJUNCTION\b/i.test(ov.name),
      station_timezone: 'Asia/Kolkata',
      source_id: ov.suburban ? 'SRC_SUBURBAN_TIMETABLES' : 'SRC_IRCTC_PRS',
      verification_status: 'VERIFIED_MULTIPLE_SOURCES',
      data_verified_at: '2026-11-22',
      remarks: ov.old_code
        ? `Updated official code replacing legacy code ${ov.old_code}.`
        : ov.suburban
          ? `Verified suburban rail corridor station (${ov.zone} / ${ov.division}).`
          : 'Newly inaugurated / modern coaching terminal verified in 2026.'
    });
  } else if (ov.patchCoordsIfMissing) {
    const existing = stationMap.get(ov.code);
    if (existing && (existing.latitude === null || existing.longitude === null)) {
      existing.latitude = ov.lat;
      existing.longitude = ov.lng;
      existing.coordinate_status = 'VALID_INDIA_WGS84';
      existing.verification_status = 'VERIFIED_MULTIPLE_SOURCES';
      existing.remarks = `WGS84 coordinates enriched and verified (${ov.zone} suburban network).`;
      quality.stations.valid_coordinates++;
      quality.stations.missing_coordinates = Math.max(0, quality.stations.missing_coordinates - 1);
    }
  }
}

// Detect duplicate coordinates
for (const [coordKey, codes] of coordBuckets.entries()) {
  if (codes.length > 1) {
    quality.stations.duplicate_coordinate_groups++;
    quality.stations.duplicate_coordinate_stations += codes.length;
    for (const c of codes) {
      const st = stationMap.get(c);
      if (st) {
        st.coordinate_status = 'DUPLICATE_COORDINATE_FLAGGED';
        st.remarks = (st.remarks ? st.remarks + ' ' : '') + `Shares identical coordinates (${coordKey}) with: ${codes.filter(x => x !== c).join(', ')}.`;
      }
    }
    if (quality.stations.sample_anomalies.length < 30) {
      quality.stations.sample_anomalies.push({ code: codes.join(','), issue: 'IDENTICAL_COORDINATES', detail: `Shared point ${coordKey}` });
    }
  }
}

quality.stations.normalized_count = stationMap.size;

// ---------------------------------------------------------------------------
// PHASE 5: GROUP & NORMALIZE 417,080 SCHEDULE ROWS BY TRAIN NUMBER
// ---------------------------------------------------------------------------
const schedulesByTrain = new Map();
const orphanStationSet = new Set();

for (const row of rawSchedules) {
  const tNum = String(row.train_number || '').trim();
  const sCode = String(row.station_code || '').trim();
  if (!tNum || !sCode) continue;
  if (!stationMap.has(sCode)) {
    orphanStationSet.add(sCode);
  }
  const dayVal = row.day !== null && row.day !== undefined && row.day !== 'None' ? parseInt(row.day, 10) : null;
  if (dayVal === null || Number.isNaN(dayVal)) {
    quality.schedules.missing_day_rows++;
  }
  if (!schedulesByTrain.has(tNum)) schedulesByTrain.set(tNum, []);
  schedulesByTrain.get(tNum).push({
    id: Number(row.id || 0),
    station_code: sCode,
    station_name: String(row.station_name || sCode).trim(),
    arrival: formatHHMM(row.arrival),
    departure: formatHHMM(row.departure),
    raw_day: dayVal
  });
}

quality.schedules.orphan_station_codes = orphanStationSet.size;
quality.schedules.distinct_trains_in_schedules = schedulesByTrain.size;

// Build chronologically ordered route stops & calculate halt durations + railway graph edges
const routeStopsByTrain = new Map();
const directedEdges = new Map(); // "FROM->TO" => { count, trains: Set, sampleTypes }
const stationTrainCounts = new Map(); // station_code => count of trains stopping

for (const [tNum, rawList] of schedulesByTrain.entries()) {
  // Sort deterministically by raw_day (nulls last), then time (departure/arrival), then original id
  rawList.sort((a, b) => {
    const da = a.raw_day ?? 99;
    const db = b.raw_day ?? 99;
    if (da !== db) return da - db;
    const ta = parseTimeToMins(a.arrival) ?? parseTimeToMins(a.departure) ?? 9999;
    const tb = parseTimeToMins(b.arrival) ?? parseTimeToMins(b.departure) ?? 9999;
    if (ta !== tb) return ta - tb;
    return a.id - b.id;
  });

  const normalized = [];
  let prevCode = null;
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (item.station_code === prevCode) {
      quality.schedules.duplicate_consecutive_stops++;
      continue;
    }
    prevCode = item.station_code;
    const isOrigin = normalized.length === 0;
    const isDest = i === rawList.length - 1;
    const arrM = parseTimeToMins(item.arrival);
    const depM = parseTimeToMins(item.departure);
    let haltMins = null;
    const arrDayOffset = item.raw_day !== null && item.raw_day >= 1 ? item.raw_day - 1 : 0;
    let depDayOffset = arrDayOffset;

    if (!isOrigin && !isDest && arrM !== null && depM !== null) {
      if (depM >= arrM) {
        haltMins = depM - arrM;
      } else {
        // Midnight crossover halt
        haltMins = (1440 - arrM) + depM;
        depDayOffset = arrDayOffset + 1;
        quality.schedules.midnight_halt_transitions++;
      }
      if (haltMins > 360) {
        // Guard against bad source rows where arrival/departure were swapped
        haltMins = null;
        quality.schedules.invalid_time_rows++;
      }
    }

    normalized.push({
      seq: normalized.length + 1,
      code: item.station_code,
      name: item.station_name,
      arr: isOrigin ? null : item.arrival,
      dep: isDest ? null : item.departure,
      day: arrDayOffset,
      dep_day: depDayOffset,
      halt: haltMins,
      type: isOrigin ? 'ORIGIN' : isDest ? 'DESTINATION' : 'SCHEDULED_HALT'
    });

    stationTrainCounts.set(item.station_code, (stationTrainCounts.get(item.station_code) || 0) + 1);
  }

  if (normalized.length > 0) {
    // Ensure last item marked DESTINATION if dedup shifted end
    normalized[normalized.length - 1].type = 'DESTINATION';
    normalized[normalized.length - 1].dep = null;
    routeStopsByTrain.set(tNum, normalized);
    quality.schedules.normalized_stop_count += normalized.length;

    // Build railway graph edges strictly from consecutive stops in actual schedules
    for (let i = 0; i < normalized.length - 1; i++) {
      const u = normalized[i].code;
      const v = normalized[i + 1].code;
      const key = `${u}->${v}`;
      if (!directedEdges.has(key)) {
        directedEdges.set(key, { from: u, to: v, train_count: 0, sample_trains: [] });
      }
      const edge = directedEdges.get(key);
      edge.train_count++;
      if (edge.sample_trains.length < 5) edge.sample_trains.push(tNum);
    }
  }
}

// ---------------------------------------------------------------------------
// PHASE 4: TRAIN MASTER NORMALIZATION
// ---------------------------------------------------------------------------
const trainMap = new Map();

for (const feat of rawTrains.features) {
  const p = feat.properties || {};
  const tNum = String(p.number || '').trim();
  if (!tNum) continue;
  if (trainMap.has(tNum)) {
    quality.trains.duplicate_train_numbers++;
    continue;
  }
  if (tNum.startsWith('0')) {
    quality.trains.leading_zero_train_numbers++;
    quality.trains.special_number_pattern_trains++;
  }

  const dist = p.distance !== null && p.distance !== undefined && Number(p.distance) > 0 ? Number(p.distance) : null;
  if (dist === null) quality.trains.missing_distance++;

  const durH = Number(p.duration_h || 0);
  const durM = Number(p.duration_m || 0);
  const totalMins = durH > 0 || durM > 0 ? durH * 60 + durM : null;

  const stdType = standardizeTrainType(p.type, p.name);
  quality.trains.type_distribution[stdType] = (quality.trains.type_distribution[stdType] || 0) + 1;

  const classes = [];
  if (p.first_ac) classes.push('1A');
  if (p.second_ac) classes.push('2A');
  if (p.third_ac) classes.push('3A');
  if (p.chair_car) classes.push('CC');
  if (p.sleeper) classes.push('SL');
  if (p.first_class) classes.push('FC');

  const route = routeStopsByTrain.get(tNum) || [];
  if (route.length === 0) quality.trains.missing_route_in_schedules++;
  quality.trains.missing_operating_days_in_baseline++;

  const isSpecial = tNum.startsWith('0') || /\b(SPECIAL|SPL|HOLIDAY|FESTIVAL|SUMMER|WINTER)\b/i.test(p.name || '');

  trainMap.set(tNum, {
    train_id: `IR_TRN_${tNum}`,
    train_number: tNum,
    train_name: String(p.name || '').trim(),
    source_classification: p.type ? String(p.type).trim() : null,
    train_type: stdType,
    service_type: isSpecial ? 'SPECIAL' : 'REGULAR',
    train_status: isSpecial ? 'HISTORICAL' : 'HISTORICAL',
    origin_code: String(p.from_station_code || (route[0]?.code ?? '')).trim(),
    origin_name: String(p.from_station_name || (route[0]?.name ?? '')).trim(),
    destination_code: String(p.to_station_code || (route[route.length - 1]?.code ?? '')).trim(),
    destination_name: String(p.to_station_name || (route[route.length - 1]?.name ?? '')).trim(),
    zone_code: p.zone ? String(p.zone).trim() : null,
    departure_time: formatHHMM(p.departure),
    arrival_time: formatHHMM(p.arrival),
    total_distance_km: dist,
    total_travel_mins: totalMins,
    stop_count: route.length,
    return_train: p.return_train ? String(p.return_train).trim() : null,
    classes,
    operating_days: [],
    source_id: 'SRC_DATAMEET_RAILWAYS',
    verified_at: '2026-11-22',
    verification_status: 'VERIFIED_SECONDARY',
    remarks: isSpecial
      ? 'Historical special train record (0xxxx / Special series) from 2016-2017 DataMeet snapshot; preserved in historical special archive, not active in 2026.'
      : 'Baseline schedule from 2016-2017 DataMeet snapshot. Operating days unavailable in source; live 2026 status requires NTES verification.'
  });
}

// Overlay 2024–2026 verified modern flagship trains (Vande Bharat, Sleeper, Namo Bharat,
// Amrit Bharat, Rajdhani/Shatabdi/Tejas/Gatimaan) and 6-city verified local/suburban services
const MODERN_OVERLAY = VERIFIED_MODERN_AND_SUBURBAN_TRAINS;

for (const mt of MODERN_OVERLAY) {
  const { stops, ...meta } = mt;
  const existed = trainMap.has(mt.train_number);
  if (!existed) {
    quality.trains.type_distribution[mt.train_type] = (quality.trains.type_distribution[mt.train_type] || 0) + 1;
  } else {
    const prevType = trainMap.get(mt.train_number).train_type;
    if (prevType !== mt.train_type) {
      quality.trains.type_distribution[prevType] = Math.max(0, (quality.trains.type_distribution[prevType] || 1) - 1);
      quality.trains.type_distribution[mt.train_type] = (quality.trains.type_distribution[mt.train_type] || 0) + 1;
    }
  }
  trainMap.set(mt.train_number, {
    train_id: `IR_TRN_${mt.train_number}`,
    ...meta,
    stop_count: stops.length,
    verified_at: '2026-11-22'
  });
  routeStopsByTrain.set(mt.train_number, stops);
  quality.trains.modern_verified_overlay++;

  // Add consecutive corridor edges & station counts for newly introduced modern & suburban services
  if (!existed) {
    for (const st of stops) {
      stationTrainCounts.set(st.code, (stationTrainCounts.get(st.code) || 0) + 1);
    }
    for (let i = 0; i < stops.length - 1; i++) {
      const u = stops[i].code;
      const v = stops[i + 1].code;
      const key = `${u}->${v}`;
      if (!directedEdges.has(key)) {
        directedEdges.set(key, { from: u, to: v, train_count: 0, sample_trains: [] });
      }
      const edge = directedEdges.get(key);
      edge.train_count++;
      if (edge.sample_trains.length < 5) edge.sample_trains.push(mt.train_number);
    }
  }
}

quality.trains.normalized_count = trainMap.size;

// Attach train_stop_count to stations & finalize graph stats
const stationsList = Array.from(stationMap.values()).map(s => ({
  ...s,
  scheduled_train_count: stationTrainCounts.get(s.station_code) || 0
}));

const undirectedSections = new Map();
const connectedStationSet = new Set();
for (const edge of directedEdges.values()) {
  connectedStationSet.add(edge.from);
  connectedStationSet.add(edge.to);
  const [a, b] = edge.from < edge.to ? [edge.from, edge.to] : [edge.to, edge.from];
  const uKey = `${a}--${b}`;
  if (!undirectedSections.has(uKey)) {
    undirectedSections.set(uKey, { from: a, to: b, combined_trains: 0, sample_trains: [] });
  }
  const sec = undirectedSections.get(uKey);
  sec.combined_trains += edge.train_count;
  for (const t of edge.sample_trains) {
    if (sec.sample_trains.length < 5 && !sec.sample_trains.includes(t)) sec.sample_trains.push(t);
  }
}

quality.graph.verified_directed_edges = directedEdges.size;
quality.graph.verified_undirected_sections = undirectedSections.size;
quality.graph.connected_stations = connectedStationSet.size;

// Build corridor-verified skipped stations for flagship verified trains by comparing
// consecutive halts against all stopping/passenger/express services running between the same pair
function aliasForBaseline(code) {
  const map = { DDU: 'MGS', PRYJ: 'ALD', VGLJ: 'JHS', RKMP: 'HBJ', MMCT: 'BCT', CSMT: 'CSTM', AYC: 'FD' };
  return map[code] || code;
}

const skippedByTrain = {};
const trainsToAnalyze = ['12951', '12301', '22436', '12002', '20901', '22439', '20607', '20171', '22221', '27575'];
for (const tNum of trainsToAnalyze) {
  const stops = routeStopsByTrain.get(tNum) || [];
  const skippedRecords = [];
  let corridorSeq = 1;

  for (let i = 0; i < stops.length - 1; i++) {
    const aCode = stops[i].code;
    const bCode = stops[i + 1].code;
    const baseA = aliasForBaseline(aCode);
    const baseB = aliasForBaseline(bCode);

    // Find trains in baseline that stop at both baseA and baseB in order, with the richest intermediate stopping list
    let bestChain = null;
    let supportingTrains = [];
    for (const [otherNum, otherStops] of routeStopsByTrain.entries()) {
      if (otherNum === tNum) continue;
      const idxA = otherStops.findIndex(s => s.code === baseA || s.code === aCode);
      if (idxA === -1) continue;
      const idxB = otherStops.findIndex((s, idx) => idx > idxA && (s.code === baseB || s.code === bCode));
      if (idxB === -1 || idxB - idxA <= 1) continue;
      const between = otherStops.slice(idxA + 1, idxB);
      // Avoid wildly indirect detours (cap at 35 intermediate stops between adjacent flagship halts)
      if (between.length > 35) continue;
      supportingTrains.push({ train_number: otherNum, count: between.length, between });
    }

    if (supportingTrains.length > 0) {
      // Pick the median-to-high stopping passenger/express train as corridor evidence
      supportingTrains.sort((x, y) => y.count - x.count);
      // Use the 2nd highest if available to avoid single outlier detour
      bestChain = supportingTrains.length >= 2 ? supportingTrains[1] : supportingTrains[0];
      for (const st of bestChain.between) {
        const stInfo = stationMap.get(st.code);
        skippedRecords.push({
          train_number: tNum,
          station_code: st.code,
          station_name: stInfo ? stInfo.station_name : st.name,
          railway_section: `${aCode} - ${bCode}`,
          sequence_on_corridor: corridorSeq++,
          nearest_previous_halt_station: aCode,
          nearest_next_halt_station: bCode,
          passage_status: 'CORRIDOR_INFERRED_FROM_STOPPING_SERVICES',
          inference_method: `Derived from ${supportingTrains.length} stopping service(s) operating on ${aCode} -> ${bCode} corridor (reference train ${bestChain.train_number})`,
          confidence_level: supportingTrains.length >= 5 ? 'HIGH_CORRIDOR_EVIDENCE' : 'MEDIUM_CORRIDOR_EVIDENCE',
          source_id: 'SRC_DATAMEET_RAILWAYS',
          verification_status: 'INFERRED',
          remarks: 'Inferred from verified stopping train corridor; confirm exact bypass/loop line via official Working Time Table (WTT).'
        });
      }
    }
  }
  skippedByTrain[tNum] = skippedRecords;
  if (skippedRecords.length > 0) quality.graph.skipped_station_corridors_analyzed++;
}

// Write normalized processed files
fs.writeFileSync(path.join(OUT_DIR, 'stations.json'), JSON.stringify(stationsList));
fs.writeFileSync(path.join(OUT_DIR, 'trains.json'), JSON.stringify(Array.from(trainMap.values())));

// Convert routeStopsByTrain Map to compact object for fast server startup
const routesObj = {};
for (const [k, v] of routeStopsByTrain.entries()) {
  routesObj[k] = v;
}
fs.writeFileSync(path.join(OUT_DIR, 'routes.json'), JSON.stringify(routesObj));

// Write top railway sections (all undirected sections)
const sectionsList = Array.from(undirectedSections.values()).sort((a, b) => b.combined_trains - a.combined_trains);
fs.writeFileSync(path.join(OUT_DIR, 'sections.json'), JSON.stringify(sectionsList));
fs.writeFileSync(path.join(OUT_DIR, 'skipped_stations.json'), JSON.stringify(skippedByTrain));
fs.writeFileSync(path.join(OUT_DIR, 'quality_report.json'), JSON.stringify(quality, null, 2));

console.log('[ETL] Complete! Summary:');
console.log(JSON.stringify(quality, null, 2));
