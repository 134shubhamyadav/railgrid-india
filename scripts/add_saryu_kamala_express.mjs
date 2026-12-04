import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const DATA_DIR = path.resolve(process.cwd(), 'data/processed');
const TODAY = '2026-11-23';

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
}

function writeJson(file, data, pretty = false) {
  fs.writeFileSync(
    path.join(DATA_DIR, file),
    pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data),
    'utf8'
  );
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function roundTo5(n) {
  return Math.ceil(n / 5) * 5;
}

// Calibrated to IRCA Express telescopic model (consistent with ~599km Express rows in train_fares.json)
function buildEstimatedFares(train) {
  const dist = train.total_distance_km; // 604 km
  const specs = [
    { code: '2A', label: 'AC 2 Tier', base: Math.round(dist * 2.12), res: 50, gstRate: 0.05 },
    { code: '3A', label: 'AC 3 Tier', base: Math.round(dist * 1.48), res: 40, gstRate: 0.05 },
    { code: '3E', label: 'AC 3 Economy', base: Math.round(dist * 1.36), res: 40, gstRate: 0.05 },
    { code: 'SL', label: 'Sleeper', base: Math.round(dist * 0.56), res: 20, gstRate: 0 },
    { code: 'GN', label: 'General / Unreserved', base: roundTo5(dist * 0.25), res: 0, gstRate: 0 }
  ];

  return specs.map((sp) => {
    const gst = sp.gstRate > 0 ? Math.round((sp.base + sp.res) * sp.gstRate) : 0;
    const componentSum = sp.base + sp.res + gst;
    const total = roundTo5(componentSum);
    const delta = total - componentSum;
    return {
      fare_record_id: `FR_EST_${train.train_number}_${train.origin_code}_${train.destination_code}_${sp.code}`,
      train_number: train.train_number,
      train_name: train.train_name,
      origin_station_code: train.origin_code,
      origin_station_name: train.origin_name,
      destination_station_code: train.destination_code,
      destination_station_name: train.destination_name,
      journey_distance_km: dist,
      passenger_class: sp.label,
      class_code: sp.code,
      fare_category: 'Express',
      base_fare: sp.base,
      reservation_charge: sp.res,
      superfast_charge: 0,
      supplementary_charge: gst,
      catering_charge: 0,
      other_mandatory_charges: 0,
      total_fare: total,
      fare_currency: 'INR',
      passenger_type: 'ADULT',
      quota: 'GENERAL',
      fare_effective_from: '2026-11-28',
      fare_effective_to: null,
      fare_date: TODAY,
      source: 'IRCA_DISTANCE_TARIFF_MODEL',
      source_url: 'https://indianrailways.gov.in/',
      retrieved_at: TODAY,
      verification_status: 'INFERRED',
      fare_type: 'ESTIMATED_FARE',
      remarks:
        'Estimated from published IRCA Express telescopic per-km tariff + fixed reservation/5% AC GST for 604 km. Official India–Nepal cross-border IRCTC/Nepal Railway ticket tariff was not published in the 2026-11-23 inauguration release; not a guaranteed ticket price.',
      component_sum_inr: componentSum,
      component_delta_inr: delta,
      is_verified_ticket_price: false,
      methodology_tier: 'IRCA_TELESCOPIC_DISTANCE_FORMULA_ESTIMATE'
    };
  });
}

function main() {
  const stations = readJson('stations.json');
  const trains = readJson('trains.json');
  const routes = readJson('routes.json');
  const sections = readJson('sections.json');
  const fares = readJson('train_fares.json');
  const qualityReport = readJson('quality_report.json');
  const forensicReport = readJson('forensic_audit_report.json');
  const correctionLog = readJson('correction_log.json');
  const routeTraversal = JSON.parse(
    zlib.gunzipSync(fs.readFileSync(path.join(DATA_DIR, 'route_traversal.json.gz'))).toString('utf8')
  );

  // 1. Add / upsert Janakpur Dham (Nepal) cross-border terminal station (JNKPE)
  const jnkpeRecord = {
    station_id: 'IR_STN_JNKPE',
    station_code: 'JNKPE',
    station_code_status: 'ACTIVE',
    successor_code: null,
    station_name: 'Janakpur Dham (Nepal)',
    station_type: 'TERMINAL',
    station_status: 'ACTIVE',
    latitude: 26.7339,
    longitude: 85.9369,
    coordinate_status: 'VALID_INDIA_WGS84',
    state: 'Madhesh Province (Nepal)',
    address: 'Janakpur Dham Railway Station, Dhanusha District, Madhesh Province, Nepal',
    railway_zone_code: 'ECR',
    railway_division_name: 'Samastipur (Cross-Border via Nepal Railway)',
    junction_status: false,
    station_timezone: 'Asia/Kathmandu',
    source_id: 'SRC_PIB_RAILWAYS',
    verification_status: 'VERIFIED_OFFICIAL',
    data_verified_at: TODAY,
    remarks:
      'Cross-border broad-gauge terminal in Nepal served directly by Indian Railways Saryu-Kamala Express (15595/15596) via Jaynagar (JYG) border clearance; Nepal Standard Time (UTC+05:45, +15 min ahead of IST).',
    scheduled_train_count: 2,
    passing_train_count: 0
  };

  const existingStIdx = stations.findIndex((s) => s.station_code === 'JNKPE');
  const addedNewStation = existingStIdx === -1;
  if (existingStIdx >= 0) {
    stations[existingStIdx] = jnkpeRecord;
  } else {
    stations.push(jnkpeRecord);
  }

  const stationByCode = new Map(stations.map((s) => [s.station_code, s]));

  // Helper to resolve clean station name
  const stName = (code, fallback) => stationByCode.get(code)?.station_name || fallback;

  // 2. Define verified 12-stop schedules for 15595 & 15596 (0-indexed journey day)
  // Strict forensic rule: Only published milestone clocks are populated; unpublished intermediate stop clocks stay null.
  const route15595 = [
    { seq: 1, corridor_seq: 1, code: 'JNKPE', name: stName('JNKPE', 'Janakpur Dham (Nepal)'), arr: null, dep: '12:55', day: 0, dep_day: 0, halt: null, type: 'ORIGIN', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 2, corridor_seq: 2, code: 'JYG', name: stName('JYG', 'JAYNAGAR'), arr: '14:10', dep: '14:25', day: 0, dep_day: 0, halt: 15, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 3, corridor_seq: 3, code: 'MBI', name: stName('MBI', 'MADHUBANI'), arr: null, dep: null, day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 4, corridor_seq: 4, code: 'SHEO', name: stName('SHEO', 'SHISHO'), arr: null, dep: null, day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 5, corridor_seq: 5, code: 'SMI', name: stName('SMI', 'SITAMARHI JN'), arr: '19:00', dep: '19:00', day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 6, corridor_seq: 6, code: 'RXL', name: stName('RXL', 'RAXAUL JN'), arr: null, dep: null, day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 7, corridor_seq: 7, code: 'NKE', name: stName('NKE', 'NARKATIAGANJ JN'), arr: '22:50', dep: '22:50', day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 8, corridor_seq: 8, code: 'GKP', name: stName('GKP', 'GORAKHPUR JN'), arr: '03:55', dep: '03:55', day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 9, corridor_seq: 9, code: 'BST', name: stName('BST', 'BASTI'), arr: null, dep: null, day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 10, corridor_seq: 10, code: 'MUR', name: stName('MUR', 'MANKAPUR JN'), arr: null, dep: null, day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 11, corridor_seq: 11, code: 'AY', name: stName('AY', 'AYODHYA'), arr: null, dep: null, day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 12, corridor_seq: 12, code: 'AYC', name: stName('AYC', 'Ayodhya Cantt'), arr: '08:10', dep: null, day: 1, dep_day: 1, halt: null, type: 'DESTINATION', day_status: 'VERIFIED_MONOTONIC' }
  ];

  const route15596 = [
    { seq: 1, corridor_seq: 1, code: 'AYC', name: stName('AYC', 'Ayodhya Cantt'), arr: null, dep: '17:50', day: 0, dep_day: 0, halt: null, type: 'ORIGIN', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 2, corridor_seq: 2, code: 'AY', name: stName('AY', 'AYODHYA'), arr: null, dep: null, day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 3, corridor_seq: 3, code: 'MUR', name: stName('MUR', 'MANKAPUR JN'), arr: null, dep: null, day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 4, corridor_seq: 4, code: 'BST', name: stName('BST', 'BASTI'), arr: null, dep: null, day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 5, corridor_seq: 5, code: 'GKP', name: stName('GKP', 'GORAKHPUR JN'), arr: '22:13', dep: '22:13', day: 0, dep_day: 0, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 6, corridor_seq: 6, code: 'NKE', name: stName('NKE', 'NARKATIAGANJ JN'), arr: '01:50', dep: '01:50', day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 7, corridor_seq: 7, code: 'RXL', name: stName('RXL', 'RAXAUL JN'), arr: null, dep: null, day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 8, corridor_seq: 8, code: 'SMI', name: stName('SMI', 'SITAMARHI JN'), arr: '04:42', dep: '04:42', day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 9, corridor_seq: 9, code: 'SHEO', name: stName('SHEO', 'SHISHO'), arr: null, dep: null, day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 10, corridor_seq: 10, code: 'MBI', name: stName('MBI', 'MADHUBANI'), arr: null, dep: null, day: 1, dep_day: 1, halt: null, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 11, corridor_seq: 11, code: 'JYG', name: stName('JYG', 'JAYNAGAR'), arr: '08:30', dep: '08:45', day: 1, dep_day: 1, halt: 15, type: 'SCHEDULED_HALT', day_status: 'VERIFIED_MONOTONIC' },
    { seq: 12, corridor_seq: 12, code: 'JNKPE', name: stName('JNKPE', 'Janakpur Dham (Nepal)'), arr: '12:25', dep: null, day: 1, dep_day: 1, halt: null, type: 'DESTINATION', day_status: 'VERIFIED_MONOTONIC' }
  ];

  // 3. Reconstruct corridor-inferred passing stations between consecutive scheduled stops
  // Uses existing stopping services in routes.json for honest CORRIDOR_INFERRED intermediate nodes
  function buildTraversal(stopList) {
    const allRouteEntries = Object.entries(routes).filter(([tn]) => tn !== '15595' && tn !== '15596');
    const nodes = [];
    let seq = 1;
    let passingCount = 0;

    for (let i = 0; i < stopList.length; i++) {
      const cur = stopList[i];
      nodes.push({
        seq: seq++,
        code: cur.code,
        name: cur.name,
        arr: cur.arr,
        dep: cur.dep,
        pass: null,
        day: cur.day,
        dep_day: cur.dep_day,
        halt: cur.halt,
        status: cur.type,
        passage_evidence_tier: 'SCHEDULED_STOP',
        boarding_allowed: true
      });

      if (i < stopList.length - 1) {
        const next = stopList[i + 1];
        // Find stopping trains containing cur.code followed by next.code with 1..25 intermediate stops
        const candidatePaths = new Map(); // key -> { codes, refTrain, count }
        for (const [tn, rStops] of allRouteEntries) {
          if (!Array.isArray(rStops) || rStops.length < 3) continue;
          const idxA = rStops.findIndex((s) => s.code === cur.code);
          if (idxA === -1) continue;
          const idxB = rStops.findIndex((s, idx) => idx > idxA && s.code === next.code);
          if (idxB === -1) continue;
          const mid = rStops.slice(idxA + 1, idxB);
          if (mid.length === 0 || mid.length > 25) continue;
          const key = mid.map((m) => m.code).join('>');
          const existing = candidatePaths.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            candidatePaths.set(key, {
              mids: mid.map((m) => ({ code: m.code, name: m.name })),
              refTrain: tn,
              count: 1
            });
          }
        }

        // Pick best-supported stopping path (most intermediate stops among trains with >=1 support, favoring highest support then longest stopping detail)
        if (candidatePaths.size > 0) {
          const sorted = [...candidatePaths.values()].sort(
            (a, b) => b.mids.length - a.mids.length || b.count - a.count
          );
          const best = sorted[0];
          const usedCodes = new Set(stopList.map((s) => s.code));
          for (const m of best.mids) {
            if (usedCodes.has(m.code)) continue;
            nodes.push({
              seq: seq++,
              code: m.code,
              name: stName(m.code, m.name),
              arr: null,
              dep: null,
              pass: null,
              day: cur.dep_day ?? cur.day,
              dep_day: cur.dep_day ?? cur.day,
              halt: 0,
              status: 'PASSING_THROUGH',
              passage_evidence_tier: 'CORRIDOR_INFERRED',
              supporting_train_count: best.count,
              reference_train_number: best.refTrain,
              confidence_level: best.count >= 2 ? 'MEDIUM_CORRIDOR_INFERENCE' : 'LOW_CORRIDOR_INFERENCE',
              boarding_allowed: false
            });
            passingCount++;
          }
        }
      }
    }

    return { nodes, passingCount };
  }

  const trav15595 = buildTraversal(route15595);
  const trav15596 = buildTraversal(route15596);

  // 4. Construct verified ACTIVE train records for 15595 & 15596
  const train15595 = {
    train_id: 'IR_TRN_15595',
    train_number: '15595',
    train_name: 'Janakpur Dham - Ayodhya Cantt Saryu-Kamala Express',
    source_classification: 'Express',
    train_type: 'Express',
    service_type: 'REGULAR',
    train_status: 'ACTIVE',
    origin_code: 'JNKPE',
    origin_name: 'Janakpur Dham (Nepal)',
    destination_code: 'AYC',
    destination_name: 'Ayodhya Cantt',
    zone_code: 'ECR',
    departure_time: '12:55',
    arrival_time: '08:10',
    total_distance_km: 604,
    total_travel_mins: 1155,
    return_train: '15596',
    classes: ['2A', '3A', '3E', 'SL', 'GN'],
    operating_days: ['Saturday'],
    source_id: 'SRC_PIB_RAILWAYS',
    verification_status: 'VERIFIED_OFFICIAL',
    remarks:
      'Inaugurated 2026-11-23 jointly by PM Narendra Modi & Nepal PM Balendra Shah (inaugural special 04295/04296); regular weekly service starts 2026-11-28. Departs Janakpur Dham 13:10 NST (12:55 IST) Saturdays, arrives Ayodhya Cantt 08:10 IST Sundays. 17-coach LHB rake (2×2A, 3×3A, 3×3E, 7×SL, 1×LSLRD, 1×LWLRRM). International border clearance at Jaynagar (JYG).',
    stop_count: route15595.length,
    verified_at: TODAY,
    traversal_node_count: trav15595.nodes.length,
    passing_station_count: trav15595.passingCount,
    suburban_network: null,
    schedule_completeness: 'PARTIAL_INTERMEDIATE_TIMES',
    verification_period: '2026-11',
    schedule_verification_note:
      'Verified 2026-11-23 launch: origin, destination, and 4 major milestones (JYG, SMI, NKE, GKP) have published IST/NST timings; remaining 6 commercial stops (MBI, SHEO, RXL, BST, MUR, AY) await full WTT minute publication (clocks kept NULL).',
    operating_days_status: 'VERIFIED_ACTIVE_2026',
    operating_days_source: 'India–Nepal Joint Flag-Off Press Releases (2026-11-23: The Hindu, ET, Indian Express, HT)',
    frequency_hint: '1_DAYS_PER_WEEK',
    passage_evidence_summary: `0 official WTT · 0 source-timetable · ${trav15595.passingCount} corridor-inferred`
  };

  const train15596 = {
    train_id: 'IR_TRN_15596',
    train_number: '15596',
    train_name: 'Ayodhya Cantt - Janakpur Dham Saryu-Kamala Express',
    source_classification: 'Express',
    train_type: 'Express',
    service_type: 'REGULAR',
    train_status: 'ACTIVE',
    origin_code: 'AYC',
    origin_name: 'Ayodhya Cantt',
    destination_code: 'JNKPE',
    destination_name: 'Janakpur Dham (Nepal)',
    zone_code: 'ECR',
    departure_time: '17:50',
    arrival_time: '12:25',
    total_distance_km: 604,
    total_travel_mins: 1115,
    return_train: '15595',
    classes: ['2A', '3A', '3E', 'SL', 'GN'],
    operating_days: ['Monday'],
    source_id: 'SRC_PIB_RAILWAYS',
    verification_status: 'VERIFIED_OFFICIAL',
    remarks:
      'Inaugurated 2026-11-23 jointly by PM Narendra Modi & Nepal PM Balendra Shah (inaugural special 04295/04296); regular weekly service starts 2026-11-30. Departs Ayodhya Cantt 17:50 IST Mondays, arrives Janakpur Dham 12:40 NST (12:25 IST) Tuesdays. 17-coach LHB rake (2×2A, 3×3A, 3×3E, 7×SL, 1×LSLRD, 1×LWLRRM). International border clearance at Jaynagar (JYG).',
    stop_count: route15596.length,
    verified_at: TODAY,
    traversal_node_count: trav15596.nodes.length,
    passing_station_count: trav15596.passingCount,
    suburban_network: null,
    schedule_completeness: 'PARTIAL_INTERMEDIATE_TIMES',
    verification_period: '2026-11',
    schedule_verification_note:
      'Verified 2026-11-23 launch: origin, destination, and 4 major milestones (GKP, NKE, SMI, JYG) have published IST/NST timings; remaining 6 commercial stops (AY, MUR, BST, RXL, SHEO, MBI) await full WTT minute publication (clocks kept NULL).',
    operating_days_status: 'VERIFIED_ACTIVE_2026',
    operating_days_source: 'India–Nepal Joint Flag-Off Press Releases (2026-11-23: The Hindu, ET, Indian Express, HT)',
    frequency_hint: '1_DAYS_PER_WEEK',
    passage_evidence_summary: `0 official WTT · 0 source-timetable · ${trav15596.passingCount} corridor-inferred`
  };

  // Upsert both trains cleanly at the top/end (preserve idempotency)
  const addedTrains = [];
  for (const newTrain of [train15595, train15596]) {
    const idx = trains.findIndex((t) => t.train_number === newTrain.train_number);
    if (idx >= 0) {
      trains[idx] = newTrain;
    } else {
      trains.push(newTrain);
      addedTrains.push(newTrain.train_number);
    }
  }

  routes['15595'] = route15595;
  routes['15596'] = route15596;
  routeTraversal['15595'] = trav15595.nodes;
  routeTraversal['15596'] = trav15596.nodes;

  // 5. Update scheduled_train_count on all 12 route stations (only if trains were newly added)
  if (addedTrains.length > 0) {
    const routeCodes = new Set(route15595.map((s) => s.code));
    for (const st of stations) {
      if (routeCodes.has(st.station_code) && st.station_code !== 'JNKPE') {
        st.scheduled_train_count = (st.scheduled_train_count || 0) + addedTrains.length;
      }
    }
  }

  // 6. Update sections.json with adjacent pairs from 15595/15596 (including cross-border JYG <-> JNKPE)
  const sectionKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const sectionMap = new Map(sections.map((sec) => [sectionKey(sec.from, sec.to), sec]));
  let newSectionsAdded = 0;

  for (const [tn, rStops] of [
    ['15595', route15595],
    ['15596', route15596]
  ]) {
    for (let i = 0; i < rStops.length - 1; i++) {
      const a = rStops[i].code;
      const b = rStops[i + 1].code;
      const key = sectionKey(a, b);
      const existing = sectionMap.get(key);
      if (existing) {
        if (!existing.sample_trains.includes(tn)) {
          existing.combined_trains = (existing.combined_trains || 0) + 1;
          if (existing.sample_trains.length < 5) existing.sample_trains.push(tn);
        }
      } else {
        const stA = stationByCode.get(a);
        const stB = stationByCode.get(b);
        const km =
          stA?.latitude != null && stB?.latitude != null
            ? haversineKm(stA.latitude, stA.longitude, stB.latitude, stB.longitude)
            : null;
        const sec = {
          from: a < b ? a : b,
          to: a < b ? b : a,
          combined_trains: 1,
          sample_trains: [tn],
          straight_line_km: km,
          section_origin: 'TIMETABLE_CONNECTIVITY_RECONSTRUCTED',
          section_classification:
            km == null
              ? 'TIMETABLE_CONNECTIVITY_UNGEOCODED'
              : km <= 40
              ? 'TIMETABLE_ADJACENT_SHORT_HOP'
              : km <= 120
              ? 'TIMETABLE_INTERMEDIATE_HOP'
              : 'TIMETABLE_NONSTOP_SERVICE_LINK',
          physical_infrastructure_verified: false,
          geometry_status: 'NO_PHYSICAL_TRACK_CENTERLINE'
        };
        sections.push(sec);
        sectionMap.set(key, sec);
        newSectionsAdded++;
      }
    }
  }

  // 7. Upsert honest IRCA estimated fares for 15595 & 15596
  const filteredFares = fares.filter((f) => f.train_number !== '15595' && f.train_number !== '15596');
  const newFares = [...buildEstimatedFares(train15595), ...buildEstimatedFares(train15596)];
  const updatedFares = [...filteredFares, ...newFares];

  // 8. Recompute accurate quality_report.json & forensic_audit_report.json metrics
  qualityReport.generated_at = new Date().toISOString();
  qualityReport.stations.normalized_count = stations.length;
  qualityReport.stations.valid_coordinates = stations.filter(
    (s) => s.latitude != null && s.longitude != null
  ).length;
  qualityReport.stations.missing_coordinates = stations.filter(
    (s) => s.latitude == null || s.longitude == null
  ).length;
  if (addedNewStation) {
    qualityReport.stations.modern_verified_additions =
      (qualityReport.stations.modern_verified_additions || 37) + 1;
  }

  qualityReport.trains.normalized_count = trains.length;
  const activeTrains = trains.filter((t) => t.train_status === 'ACTIVE');
  qualityReport.trains.modern_verified_overlay = activeTrains.length;
  qualityReport.trains.verified_operating_days_count = trains.filter(
    (t) => Array.isArray(t.operating_days) && t.operating_days.length > 0
  ).length;
  qualityReport.trains.missing_operating_days_in_baseline =
    trains.length - qualityReport.trains.verified_operating_days_count;
  qualityReport.trains.active_full_timed_count = activeTrains.filter(
    (t) => t.schedule_completeness === 'FULL_TIMED'
  ).length;
  qualityReport.trains.active_endpoint_only_timed_count = activeTrains.filter(
    (t) => t.schedule_completeness === 'ENDPOINT_TIMED_ONLY'
  ).length;
  qualityReport.trains.active_partial_timed_count = activeTrains.filter(
    (t) => t.schedule_completeness === 'PARTIAL_INTERMEDIATE_TIMES'
  ).length;

  // Rebuild type_distribution, service_type_distribution, operating_days_status_breakdown, frequency dist
  const typeDist = {};
  const svcDist = {};
  const opStatusDist = {};
  const freqDist = {};
  for (const t of trains) {
    typeDist[t.train_type] = (typeDist[t.train_type] || 0) + 1;
    svcDist[t.service_type] = (svcDist[t.service_type] || 0) + 1;
    if (t.operating_days_status) {
      opStatusDist[t.operating_days_status] = (opStatusDist[t.operating_days_status] || 0) + 1;
    }
    if (Array.isArray(t.operating_days) && t.operating_days.length > 0) {
      const len = String(t.operating_days.length);
      freqDist[len] = (freqDist[len] || 0) + 1;
    }
  }
  qualityReport.trains.type_distribution = typeDist;
  qualityReport.trains.service_type_distribution = svcDist;
  qualityReport.trains.operating_days_status_breakdown = opStatusDist;
  qualityReport.trains.operating_days_frequency_distribution = freqDist;

  // Schedules & Graph counts
  let totalScheduledStops = 0;
  for (const r of Object.values(routes)) {
    if (Array.isArray(r)) totalScheduledStops += r.length;
  }
  qualityReport.schedules.normalized_stop_count = totalScheduledStops;
  qualityReport.schedules.distinct_trains_in_schedules = Object.keys(routes).length;

  qualityReport.graph.verified_undirected_sections = sections.length;
  qualityReport.graph.timetable_reconstructed_sections = sections.length;
  qualityReport.graph.verified_directed_edges = sections.length * 2;
  const connectedSet = new Set();
  const secBreak = {};
  for (const sec of sections) {
    connectedSet.add(sec.from);
    connectedSet.add(sec.to);
    secBreak[sec.section_classification] = (secBreak[sec.section_classification] || 0) + 1;
  }
  qualityReport.graph.connected_stations = connectedSet.size;
  qualityReport.graph.section_classification_breakdown = secBreak;
  let totalCorridorInferred = 0;
  for (const nodes of Object.values(routeTraversal)) {
    if (!Array.isArray(nodes)) continue;
    for (const n of nodes) {
      if (n.passage_evidence_tier === 'CORRIDOR_INFERRED') totalCorridorInferred++;
    }
  }
  qualityReport.graph.total_corridor_inferred_passing_nodes = totalCorridorInferred;

  // Fares counts
  qualityReport.fares.total_records = updatedFares.length;
  qualityReport.fares.estimated_irca_formula_records = updatedFares.filter(
    (f) => f.fare_type === 'ESTIMATED_FARE'
  ).length;
  qualityReport.fares.component_consistency_passed = updatedFares.filter(
    (f) => f.component_delta_inr === 0
  ).length;
  qualityReport.fares.published_range_midpoint_component_variances = updatedFares.filter(
    (f) => f.component_delta_inr !== 0
  ).length;

  // Sync forensic_audit_report.json high-level counts if present
  if (forensicReport?.train_audit) {
    forensicReport.train_audit.total_trains = trains.length;
    forensicReport.train_audit.active_trains = activeTrains.length;
    forensicReport.train_audit.historical_trains = trains.filter(
      (t) => t.train_status === 'HISTORICAL'
    ).length;
    forensicReport.train_audit.verified_weekly_operating_days_total =
      qualityReport.trains.verified_operating_days_count;
  }
  if (forensicReport?.fare_audit) {
    forensicReport.fare_audit.total_fare_records = updatedFares.length;
    forensicReport.fare_audit.estimated_irca_formula_records =
      qualityReport.fares.estimated_irca_formula_records;
  }
  forensicReport.generated_at = new Date().toISOString();

  // Append provenance record to correction_log.json sample_records
  if (Array.isArray(correctionLog.sample_records)) {
    const alreadyLogged = correctionLog.sample_records.some(
      (r) => r.correction_id === 'LAUNCH_2026_11_23_15595_15596' || r.record_id === 'LAUNCH_2026_11_23_15595_15596'
    );
    if (!alreadyLogged) {
      correctionLog.sample_records.unshift({
        correction_id: 'LAUNCH_2026_11_23_15595_15596',
        dataset_name: 'trains',
        record_id: 'LAUNCH_2026_11_23_15595_15596',
        train_number: '15595, 15596',
        station_code: 'JNKPE',
        original_value: 'NOT_IN_DATASET',
        corrected_value: 'ACTIVE (Saryu-Kamala Express)',
        correction_reason:
          'Jointly flagged off on 2026-11-23 by PM Narendra Modi and Nepal PM Balendra Shah (15595 Sat Janakpur Dham->Ayodhya Cantt; 15596 Mon Ayodhya Cantt->Janakpur Dham; 604 km; 12 commercial stops; 17-coach LHB). Verified across The Hindu, Economic Times, Indian Express, and Hindustan Times.',
        correction_source: 'OFFICIAL_INAUGURATION_VERIFIED_2026',
        correction_date: TODAY,
        verification_status: 'VERIFIED_OFFICIAL'
      });
    }
  }

  // Write all updated artifacts
  writeJson('stations.json', stations);
  writeJson('trains.json', trains);
  writeJson('routes.json', routes);
  writeJson('sections.json', sections);
  writeJson('train_fares.json', updatedFares);
  writeJson('quality_report.json', qualityReport, true);
  writeJson('forensic_audit_report.json', forensicReport, true);
  writeJson('correction_log.json', correctionLog, true);
  fs.writeFileSync(
    path.join(DATA_DIR, 'route_traversal.json.gz'),
    zlib.gzipSync(JSON.stringify(routeTraversal))
  );

  console.log(
    JSON.stringify(
      {
        status: 'SUCCESS',
        date: TODAY,
        station_added: addedNewStation ? 'JNKPE (Janakpur Dham, Nepal)' : 'JNKPE (updated)',
        trains_upserted: ['15595', '15596'],
        totals: {
          stations: stations.length,
          trains: trains.length,
          active_trains: activeTrains.length,
          verified_operating_days: qualityReport.trains.verified_operating_days_count,
          fares: updatedFares.length,
          sections: sections.length,
          new_sections_added: newSectionsAdded
        },
        train_15595: {
          stops: route15595.length,
          corridor_inferred_passing: trav15595.passingCount,
          operating_days: train15595.operating_days
        },
        train_15596: {
          stops: route15596.length,
          corridor_inferred_passing: trav15596.passingCount,
          operating_days: train15596.operating_days
        }
      },
      null,
      2
    )
  );
}

main();
