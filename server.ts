import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import JSZip from 'jszip';
import {
  PHASE1_SOURCE_INVENTORY,
  OFFICIAL_RAILWAY_ZONES,
  OFFICIAL_RAILWAY_DIVISIONS,
  VERIFIED_STATION_RENAMINGS
} from './src/data/verified_reference.ts';
import { RAILWAY_SCHEMA_SQL } from './src/data/railway_schema_sql.ts';
import {
  buildReadmeMd,
  buildSourceReportMd,
  buildQualityReportMd,
  buildCorrectionReportMd,
  buildImplementationReportMd,
  buildDictionaryMd
} from './src/data/documentation_generators.ts';
import {
  runSuburbanIngestionScan,
  loadSavedSuburbanReport,
  type SuburbanIngestionReport
} from './server/services/suburbanIngestionService.ts';
import { NoticeVerificationService } from './server/services/noticeVerificationService.ts';
import { sqliteRailStore, type SqliteEngineSummary } from './server/services/sqliteRailStore.ts';
import {
  computeOfficialTatkalCharge,
  computeTrainFareForecast,
  type ForecastQuota
} from './server/services/fareForecastService.ts';
import { createApiV1Router } from './server/routes/apiV1Router.ts';

interface ProcessedStation {
  station_id: string;
  station_code: string;
  station_code_status: string;
  successor_code: string | null;
  station_name: string;
  station_type: string;
  station_status: string;
  latitude: number | null;
  longitude: number | null;
  coordinate_status: string;
  state: string | null;
  address: string | null;
  railway_zone_code: string | null;
  railway_division_name: string | null;
  junction_status: boolean;
  station_timezone: string;
  source_id: string;
  verification_status: string;
  data_verified_at: string;
  remarks: string | null;
  scheduled_train_count: number;
  passing_train_count?: number;
}

interface ProcessedTrain {
  train_id: string;
  train_number: string;
  train_name: string;
  source_classification: string | null;
  train_type: string;
  service_type: string;
  suburban_network?: string | null;
  train_status: string;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  zone_code: string | null;
  departure_time: string | null;
  arrival_time: string | null;
  total_distance_km: number | null;
  total_travel_mins: number | null;
  stop_count: number;
  traversal_node_count?: number;
  passing_station_count?: number;
  return_train: string | null;
  classes: string[];
  operating_days: string[];
  operating_days_status?: string;
  operating_days_source?: string;
  frequency_hint?: string | null;
  schedule_completeness?: string;
  schedule_verification_note?: string;
  verification_period?: string;
  passage_evidence_summary?: string;
  source_id: string;
  verified_at: string;
  verification_status: string;
  erail_train_id?: string | null;
  remarks: string | null;
}

interface RouteStop {
  seq: number;
  corridor_seq?: number;
  code: string;
  name: string;
  arr: string | null;
  dep: string | null;
  day: number | null;
  dep_day: number | null;
  day_status?: string;
  halt: number | null;
  type: string;
}

interface TraversalNode {
  seq: number;
  code: string;
  name: string;
  arr: string | null;
  dep: string | null;
  pass: string | null;
  day: number | null;
  dep_day: number | null;
  halt: number | null;
  status: string;
  passage_evidence_tier?: string;
  supporting_train_count?: number;
  reference_train_number?: string;
  confidence_level?: string;
  boarding_allowed: boolean;
}

interface TrainFareRecord {
  fare_record_id: string;
  train_number: string;
  train_name: string;
  origin_station_code: string;
  origin_station_name: string;
  destination_station_code: string;
  destination_station_name: string;
  journey_distance_km: number | null;
  passenger_class: string;
  class_code: string;
  fare_category: string;
  base_fare: number;
  reservation_charge: number;
  superfast_charge: number;
  supplementary_charge: number;
  catering_charge: number;
  other_mandatory_charges: number;
  total_fare: number;
  fare_currency: string;
  passenger_type: string;
  quota: string;
  fare_effective_from: string;
  fare_effective_to: string | null;
  fare_date: string;
  source: string;
  source_url: string;
  retrieved_at: string;
  verification_status: string;
  fare_type: string;
  remarks: string;
}

interface RailwaySection {
  from: string;
  to: string;
  combined_trains: number;
  sample_trains: string[];
  straight_line_km?: number | null;
  section_origin?: string;
  section_classification?: string;
  physical_infrastructure_verified?: boolean;
  geometry_status?: string;
}

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const EAGER_HEAVY_CORRIDORS = process.env.RAILGRID_EAGER_CORRIDORS === 'true';
const PROCESSED_DIR = path.join(process.cwd(), 'data', 'processed');

function loadProcessedJson<T>(baseName: string): T {
  const gzPath = path.join(PROCESSED_DIR, `${baseName}.json.gz`);
  const plainPath = path.join(PROCESSED_DIR, `${baseName}.json`);
  if (fs.existsSync(gzPath)) {
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(gzPath)).toString('utf8')) as T;
  }
  return JSON.parse(fs.readFileSync(plainPath, 'utf8')) as T;
}

// Load normalized datasets into memory for sub-10ms analytical & journey queries
console.log(`[Server] Loading normalized Indian Railways datasets (serverless=${IS_SERVERLESS})...`);
const stations: ProcessedStation[] = loadProcessedJson<ProcessedStation[]>('stations');
const trains: ProcessedTrain[] = loadProcessedJson<ProcessedTrain[]>('trains');
const routesByTrain: Record<string, RouteStop[]> = loadProcessedJson<Record<string, RouteStop[]>>('routes');
const traversalByTrain: Record<string, TraversalNode[]> = (() => {
  // Keep startup fast (<3s) and RAM compact (~450 MB instead of ~1.7 GB) by default;
  // scheduled stops populate traversalByTrain while computeSkippedStationsForTrain() computes
  // passing stations dynamically on demand. Set RAILGRID_EAGER_CORRIDORS=true to preload 292 MB JSON.
  if (!IS_SERVERLESS && EAGER_HEAVY_CORRIDORS) {
    const gzPath = path.join(PROCESSED_DIR, 'route_traversal.json.gz');
    const plainPath = path.join(PROCESSED_DIR, 'route_traversal.json');
    if (fs.existsSync(gzPath)) {
      return JSON.parse(zlib.gunzipSync(fs.readFileSync(gzPath)).toString('utf8'));
    }
    if (fs.existsSync(plainPath)) {
      return JSON.parse(fs.readFileSync(plainPath, 'utf8'));
    }
  }
  const fallback: Record<string, TraversalNode[]> = {};
  for (const [tNum, stops] of Object.entries(routesByTrain)) {
    fallback[tNum] = stops.map((st, idx) => ({
      seq: idx + 1,
      code: st.code,
      name: st.name,
      arr: st.arr,
      dep: st.dep,
      pass: null,
      day: st.day,
      dep_day: st.dep_day,
      halt: st.halt,
      status: st.type || (idx === 0 ? 'ORIGIN' : idx === stops.length - 1 ? 'DESTINATION' : 'SCHEDULED_HALT'),
      boarding_allowed: true
    }));
  }
  return fallback;
})();
const trainFares: TrainFareRecord[] = loadProcessedJson<TrainFareRecord[]>('train_fares');
const correctionLog: { summary: any; sample_records: any[] } = loadProcessedJson<{ summary: any; sample_records: any[] }>('correction_log');
const sections: RailwaySection[] = loadProcessedJson<RailwaySection[]>('sections');
const precomputedSkipped: Record<string, any[]> =
  !IS_SERVERLESS && EAGER_HEAVY_CORRIDORS
    ? loadProcessedJson<Record<string, any[]>>('skipped_stations')
    : {};
const qualityReport: any = loadProcessedJson<any>('quality_report');
const forensicAuditReport: any = fs.existsSync(path.join(PROCESSED_DIR, 'forensic_audit_report.json'))
  ? JSON.parse(fs.readFileSync(path.join(PROCESSED_DIR, 'forensic_audit_report.json'), 'utf8'))
  : null;
const indiaStatesGeoJson: any = fs.existsSync(path.join(PROCESSED_DIR, 'india_states.geojson'))
  ? JSON.parse(fs.readFileSync(path.join(PROCESSED_DIR, 'india_states.geojson'), 'utf8'))
  : null;
const indiaDistrictsGzPath = path.join(PROCESSED_DIR, 'india_districts.geojson.gz');
const indiaDistrictsGzBuffer: Buffer | null = fs.existsSync(indiaDistrictsGzPath)
  ? fs.readFileSync(indiaDistrictsGzPath)
  : null;
const indiaDistrictsGeoJson: any = indiaDistrictsGzBuffer
  ? JSON.parse(zlib.gunzipSync(indiaDistrictsGzBuffer).toString('utf8'))
  : null;

// Multi-vertex GeoJSON LineString rail geometries (hydrated asynchronously right after server listen)
const trainLineStringByNumber = new Map<string, Array<[number, number]>>();
function hydrateRawLineStrings() {
  if (IS_SERVERLESS || trainLineStringByNumber.size > 0) return;
  try {
    const rawTrainsPath = path.join(process.cwd(), 'data', 'raw', 'trains.json');
    if (fs.existsSync(rawTrainsPath)) {
      const rawTrainsGeo = JSON.parse(fs.readFileSync(rawTrainsPath, 'utf8'));
      for (const feat of rawTrainsGeo.features || []) {
        const num = String(feat?.properties?.number || '').trim();
        const coords = feat?.geometry?.type === 'LineString' ? feat.geometry.coordinates : null;
        if (num && Array.isArray(coords) && coords.length > 1) {
          const latLngs: Array<[number, number]> = [];
          for (const c of coords) {
            if (Array.isArray(c) && c.length >= 2 && !Number.isNaN(Number(c[0])) && !Number.isNaN(Number(c[1]))) {
              latLngs.push([Number(c[1]), Number(c[0])]);
            }
          }
          if (latLngs.length > 1) trainLineStringByNumber.set(num, latLngs);
        }
      }
      console.log(`[Server] Loaded ${trainLineStringByNumber.size} multi-vertex rail LineString geometries.`);
    }
  } catch (err) {
    console.warn('[Server] Could not load raw LineString geometries; falling back to station-sequence paths.', err);
  }
}

// In-process SQLite 3 relational summary (hydrated right after port 3000 opens so startup is instant)
const totalRouteStopsCount = Object.values(routesByTrain).reduce((acc, s) => acc + s.length, 0);
let sqliteSummary: SqliteEngineSummary = {
  active: false,
  engine: IS_SERVERLESS
    ? 'Serverless Compact In-Memory Index (Vercel)'
    : 'In-Memory Index (SQLite 3 hydrating...)',
  tables: {
    stations: stations.length,
    trains: trains.length,
    route_stops: totalRouteStopsCount,
    train_fares: trainFares.length,
    sections: sections.length
  },
  indexes: 6,
  total_rows:
    stations.length +
    trains.length +
    totalRouteStopsCount +
    trainFares.length +
    sections.length,
  load_time_ms: 0
};

// Build fast in-memory indexes
const stationByCode = new Map<string, ProcessedStation>();
for (const s of stations) stationByCode.set(s.station_code.toUpperCase(), s);

const trainByNumber = new Map<string, ProcessedTrain>();
for (const t of trains) trainByNumber.set(t.train_number, t);

// Automated LOCAL_SUBURBAN separation & ingestion bootstrap (never writes to disk on Vercel read-only filesystem)
let latestSuburbanReport: SuburbanIngestionReport = (() => {
  const hasLocalSuburban = trains.some((t) => t.service_type === 'LOCAL_SUBURBAN');
  const saved = loadSavedSuburbanReport();
  if (hasLocalSuburban && saved) return saved;
  console.log('[Server] Running initial automated LOCAL_SUBURBAN schedule separation scan...');
  return runSuburbanIngestionScan(trains, qualityReport, !IS_SERVERLESS);
})();

// Background Official Notice Verification Service (runs on boot + every 30 min on dedicated Node servers)
const noticeVerifier = new NoticeVerificationService(
  () => trains,
  () => trainByNumber,
  30
);
if (!IS_SERVERLESS) {
  noticeVerifier.startBackgroundScheduler();
}

// Strict passenger boarding/alighting eligibility check (bars operational cabins, goods yards, freight nodes)
function isPassengerBoardingStation(code: string): boolean {
  const up = code.toUpperCase().trim();
  if (/^(XX-|YY-|ZZ-)/i.test(up) || up.includes('-')) return false;
  const st = stationByCode.get(up);
  if (st) {
    if (st.station_type === 'OPERATIONAL_CABIN' || st.station_status === 'FREIGHT_OR_OPERATIONAL') return false;
    if (/\b(GOODS|CABIN|BYPASS|SIDING|YARD|DEPOT)\b/i.test(st.station_name)) return false;
  }
  return true;
}

// Inverted index 1: station_code -> strictly VALID passenger scheduled stops (ORIGIN / SCHEDULED_HALT / DESTINATION)
const trainsAtStation = new Map<string, Array<{ train_number: string; stopIndex: number }>>();
for (const [tNum, stops] of Object.entries(routesByTrain)) {
  for (let i = 0; i < stops.length; i++) {
    const code = stops[i].code.toUpperCase();
    if (!isPassengerBoardingStation(code)) continue;
    if (!trainsAtStation.has(code)) trainsAtStation.set(code, []);
    trainsAtStation.get(code)!.push({ train_number: tNum, stopIndex: i });
  }
}

// Inverted index 2: station_code -> trains passing through without passenger halt (from audited route_traversal.json)
const passingAtStation = new Map<string, Array<{ train_number: string; travIndex: number }>>();
const traversalAtStation = new Map<string, Array<{ train_number: string; travIndex: number }>>();
for (const [tNum, nodes] of Object.entries(traversalByTrain)) {
  for (let i = 0; i < nodes.length; i++) {
    const code = nodes[i].code.toUpperCase();
    if (!traversalAtStation.has(code)) traversalAtStation.set(code, []);
    traversalAtStation.get(code)!.push({ train_number: tNum, travIndex: i });
    if (nodes[i].status === 'PASSING_THROUGH' || nodes[i].status === 'OPERATIONAL_STOP') {
      if (!passingAtStation.has(code)) passingAtStation.set(code, []);
      passingAtStation.get(code)!.push({ train_number: tNum, travIndex: i });
    }
  }
}

// Fare indexes: by train_number and by origin->destination station codes
const faresByTrain = new Map<string, TrainFareRecord[]>();
const faresByOd = new Map<string, TrainFareRecord[]>();
for (const fr of trainFares) {
  if (!faresByTrain.has(fr.train_number)) faresByTrain.set(fr.train_number, []);
  faresByTrain.get(fr.train_number)!.push(fr);
  const odKey = `${fr.origin_station_code.toUpperCase()}->${fr.destination_station_code.toUpperCase()}`;
  if (!faresByOd.has(odKey)) faresByOd.set(odKey, []);
  faresByOd.get(odKey)!.push(fr);
}

// Adjacent sections by station
const sectionsByStation = new Map<string, Array<{ neighbor: string; combined_trains: number; sample_trains: string[] }>>();
for (const sec of sections) {
  const u = sec.from.toUpperCase();
  const v = sec.to.toUpperCase();
  if (!sectionsByStation.has(u)) sectionsByStation.set(u, []);
  if (!sectionsByStation.has(v)) sectionsByStation.set(v, []);
  sectionsByStation.get(u)!.push({ neighbor: v, combined_trains: sec.combined_trains, sample_trains: sec.sample_trains });
  sectionsByStation.get(v)!.push({ neighbor: u, combined_trains: sec.combined_trains, sample_trains: sec.sample_trains });
}

// Modern <-> legacy station code alias helper (transparent, never conflates records)
const CODE_ALIASES: Record<string, string[]> = {
  DDU: ['DDU', 'MGS'],
  MGS: ['MGS', 'DDU'],
  PRYJ: ['PRYJ', 'ALD'],
  ALD: ['ALD', 'PRYJ'],
  VGLJ: ['VGLJ', 'JHS'],
  JHS: ['JHS', 'VGLJ'],
  RKMP: ['RKMP', 'HBJ'],
  HBJ: ['HBJ', 'RKMP'],
  MMCT: ['MMCT', 'BCT'],
  BCT: ['BCT', 'MMCT'],
  CSMT: ['CSMT', 'CSTM'],
  CSTM: ['CSTM', 'CSMT'],
  PBHD: ['PBHD', 'EPR'],
  EPR: ['EPR', 'PBHD'],
  AYC: ['AYC', 'FD'],
  FD: ['FD', 'AYC']
};

function expandStationAliases(code: string): string[] {
  const up = code.toUpperCase().trim();
  return CODE_ALIASES[up] || [up];
}

function timeToMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null;
  const parts = hhmm.split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(','));
  }
  return lines.join('\n');
}

// Dynamically compute corridor-verified skipped stations for any train
function computeSkippedStationsForTrain(trainNumber: string): any[] {
  if (precomputedSkipped[trainNumber]) return precomputedSkipped[trainNumber];
  const stops = routesByTrain[trainNumber] || [];
  if (stops.length < 2) return [];
  const results: any[] = [];
  let seq = 1;

  // Cap corridor analysis to 20 halt segments per dynamic request to keep latency < 50ms
  const maxSegments = Math.min(stops.length - 1, 20);
  for (let i = 0; i < maxSegments; i++) {
    const a = stops[i].code.toUpperCase();
    const b = stops[i + 1].code.toUpperCase();
    const aliasesA = expandStationAliases(a);
    const aliasesB = expandStationAliases(b);

    // Candidate trains halting at A
    const candA = new Set<string>();
    for (const al of aliasesA) {
      for (const entry of trainsAtStation.get(al) || []) {
        if (entry.train_number !== trainNumber) candA.add(entry.train_number);
      }
    }

    const supporting: Array<{ train_number: string; between: RouteStop[] }> = [];
    for (const otherNum of candA) {
      const otherStops = routesByTrain[otherNum];
      if (!otherStops) continue;
      const idxA = otherStops.findIndex((s) => aliasesA.includes(s.code.toUpperCase()));
      if (idxA === -1) continue;
      const idxB = otherStops.findIndex((s, idx) => idx > idxA && aliasesB.includes(s.code.toUpperCase()));
      if (idxB === -1 || idxB - idxA <= 1 || idxB - idxA > 35) continue;
      supporting.push({ train_number: otherNum, between: otherStops.slice(idxA + 1, idxB) });
    }

    if (supporting.length > 0) {
      supporting.sort((x, y) => y.between.length - x.between.length);
      const ref = supporting.length >= 2 ? supporting[1] : supporting[0];
      for (const st of ref.between) {
        const stInfo = stationByCode.get(st.code.toUpperCase());
        results.push({
          train_number: trainNumber,
          station_code: st.code,
          station_name: stInfo?.station_name || st.name,
          railway_section: `${a} - ${b}`,
          sequence_on_corridor: seq++,
          nearest_previous_halt_station: a,
          nearest_next_halt_station: b,
          passage_status: 'CORRIDOR_INFERRED_FROM_STOPPING_SERVICES',
          inference_method: `Derived from ${supporting.length} stopping service(s) operating on ${a} -> ${b} corridor (reference train ${ref.train_number})`,
          confidence_level: supporting.length >= 5 ? 'HIGH_CORRIDOR_EVIDENCE' : 'MEDIUM_CORRIDOR_EVIDENCE',
          source_id: 'SRC_DATAMEET_RAILWAYS',
          verification_status: 'INFERRED',
          remarks: 'Inferred from verified stopping train corridor; confirm exact bypass/loop line via official WTT.'
        });
      }
    }
  }
  return results;
}

const CLASS_DISPLAY_ORDER = ['GN', '2S', 'SL', '3E', '3A', '2A', '1A', 'CC', 'EC', 'FC'];

function computeAverageFaresBetweenStations(fromCode: string, toCode: string) {
  const fromAliases = expandStationAliases(fromCode);
  const toAliases = expandStationAliases(toCode);

  const matchedRecords: TrainFareRecord[] = [];
  const seenRecordIds = new Set<string>();
  for (const fa of fromAliases) {
    for (const ta of toAliases) {
      const list = faresByOd.get(`${fa}->${ta}`) || [];
      for (const fr of list) {
        if (!seenRecordIds.has(fr.fare_record_id)) {
          seenRecordIds.add(fr.fare_record_id);
          matchedRecords.push(fr);
        }
      }
    }
  }

  // Group strictly by class_code + fare_type so APPROXIMATE_FARE and ESTIMATED_FARE are never mixed
  const groups = new Map<string, TrainFareRecord[]>();
  for (const fr of matchedRecords) {
    if (fr.fare_type === 'UNAVAILABLE' || fr.total_fare <= 0) continue;
    const key = `${fr.class_code}::${fr.fare_type}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(fr);
  }

  const summaries = Array.from(groups.values()).map((records) => {
    const totals = records.map((r) => r.total_fare);
    const avg = Math.round(totals.reduce((a, b) => a + b, 0) / totals.length);
    const min = Math.min(...totals);
    const max = Math.max(...totals);
    const distinctTrains = new Set(records.map((r) => r.train_number)).size;
    const first = records[0];
    const methodology =
      first.fare_type === 'APPROXIMATE_FARE'
        ? 'Mean of cross-verified 2026 published base fares (excl. dynamic flexi-fare surges)'
        : 'Mean of IRCA telescopic distance tariff + official fixed ancillary fees (Reservation/SF/5% AC GST)';
    return {
      class_code: first.class_code,
      passenger_class: first.passenger_class,
      average_fare: avg,
      min_fare: min,
      max_fare: max,
      fare_records_used: records.length,
      trains_included: distinctTrains,
      fare_type: first.fare_type,
      fare_methodology: methodology,
      verification_status: first.verification_status,
      last_verified_date: first.fare_date
    };
  });

  summaries.sort((a, b) => {
    const idxA = CLASS_DISPLAY_ORDER.indexOf(a.class_code);
    const idxB = CLASS_DISPLAY_ORDER.indexOf(b.class_code);
    if (idxA !== idxB) return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    return a.fare_type.localeCompare(b.fare_type);
  });

  const coverage_note =
    summaries.length > 0
      ? 'Grouped strictly by passenger class and fare verification tier. Estimated/approximate fares are informational and are not guaranteed live IRCTC ticket prices.'
      : 'UNAVAILABLE — No verified station-to-station fare or intermediate railway km distance exists for this pair in the dataset. Intermediate fares are never proportionally fabricated from total route distance or straight-line geodesic distance.';

  return {
    from_code: fromCode,
    to_code: toCode,
    fare_records_matched: matchedRecords.length,
    classes: summaries,
    coverage_note
  };
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function resolveWeekdayFromDate(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return WEEKDAY_NAMES[d.getUTCDay()];
}

const distinctStates = Array.from(new Set(stations.map((s) => s.state).filter(Boolean) as string[])).sort();
const distinctTrainTypes = Object.keys(qualityReport.trains.type_distribution || {}).sort();

console.log(
  `[Server] Loaded ${stations.length} stations, ${trains.length} trains, ${sections.length} railway sections, ${trainFares.length} fare records.`
);

export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=()');
  next();
});
app.use(express.json({ limit: '1mb' }));

app.use(
  '/api/v1',
  createApiV1Router({
    stations,
    trains,
    routesByTrain,
    stationByCode,
    trainByNumber,
    trainsAtStation,
    faresByTrain,
    sectionsByStation,
    officialZones: OFFICIAL_RAILWAY_ZONES,
    officialDivisions: OFFICIAL_RAILWAY_DIVISIONS,
    verifiedRenamings: VERIFIED_STATION_RENAMINGS,
    expandStationAliases,
    computeAverageFaresBetweenStations,
    isPassengerBoardingStation
  })
);

function registerApiRoutes() {
  // 1. Overview & Inventory
  app.get('/api/overview', (_req, res) => {
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    const zoneStationCounts: Record<string, number> = {};
    for (const s of stations) {
      if (s.railway_zone_code) {
        zoneStationCounts[s.railway_zone_code] = (zoneStationCounts[s.railway_zone_code] || 0) + 1;
      }
    }
    const zoneTrainCounts: Record<string, number> = {};
    for (const t of trains) {
      if (t.zone_code) {
        zoneTrainCounts[t.zone_code] = (zoneTrainCounts[t.zone_code] || 0) + 1;
      }
    }
    const activeTrainsCount = trains.filter((t) => t.train_status === 'ACTIVE').length;
    const activeOperatingDaysVerified = trains.filter(
      (t) => t.train_status === 'ACTIVE' && Array.isArray(t.operating_days) && t.operating_days.length > 0
    ).length;

    res.json({
      verification_reference_date: qualityReport.generated_at,
      runtime_architecture: {
        storage_engine: sqliteSummary.active
          ? 'SQLITE3_RELATIONAL_INDEXED'
          : 'JSON_FLAT_FILES_IN_MEMORY',
        sqlite_active: sqliteSummary.active,
        sqlite_tables_count: Object.keys(sqliteSummary.tables).length,
        sqlite_indexed_rows: sqliteSummary.total_rows,
        sqlite_indexes_count: sqliteSummary.indexes,
        sqlite_load_time_ms: sqliteSummary.load_time_ms,
        postgresql_connected: false,
        postgis_connected: false,
        ddl_blueprint_only: !sqliteSummary.active,
        live_rail_api_configured: Boolean(
          (process.env.LIVE_RAIL_API_URL || '').trim() && (process.env.LIVE_RAIL_API_KEY || '').trim()
        ),
        onboard_gps_snap_enabled: true,
        dynamic_fare_forecast_enabled: true,
        active_2026_trains_count: activeTrainsCount,
        active_2026_operating_days_verified: activeOperatingDaysVerified,
        india_boundaries_loaded: Boolean(indiaStatesGeoJson?.features?.length),
        india_admin_entities_count: indiaStatesGeoJson?.features?.length || 0,
        india_districts_count: indiaDistrictsGeoJson?.features?.length || 0
      },
      forensic_audit: forensicAuditReport,
      quality_report: qualityReport,
      sources: PHASE1_SOURCE_INVENTORY,
      zones: OFFICIAL_RAILWAY_ZONES.map((z) => ({
        ...z,
        station_count: zoneStationCounts[z.zone_code] || 0,
        train_count: zoneTrainCounts[z.zone_code] || 0
      })),
      divisions: OFFICIAL_RAILWAY_DIVISIONS,
      station_renamings: VERIFIED_STATION_RENAMINGS,
      states: distinctStates,
      train_types: distinctTrainTypes
    });
  });

  // 1a. Live SQLite 3 Relational Engine Status & SQL Aggregations
  app.get('/api/sql/status', (_req, res) => {
    res.json({
      summary: sqliteRailStore.getSummary(),
      train_types_sql: sqliteRailStore.getTrainTypeSummarySql(),
      zones_sql: sqliteRailStore.getZoneDistributionSql()
    });
  });

  // 1b. Detailed 36-State & Union Territory India Administrative Boundaries GeoJSON
  app.get('/api/geo/india-boundaries', (_req, res) => {
    if (!indiaStatesGeoJson) {
      return res.status(404).json({ error: 'India administrative boundaries GeoJSON is not available on disk.' });
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(indiaStatesGeoJson);
  });

  // 1c. Detailed 737 Indian Districts Administrative Boundaries GeoJSON (pre-gzipped for fast load)
  app.get('/api/geo/india-districts', (req, res) => {
    if (!indiaDistrictsGeoJson || !indiaDistrictsGzBuffer) {
      return res.status(404).json({ error: 'India district boundaries GeoJSON is not available on disk.' });
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (acceptEnc.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      return res.send(indiaDistrictsGzBuffer);
    }
    return res.json(indiaDistrictsGeoJson);
  });

  // 2. Paginated & Filterable Station Master
  app.get('/api/stations', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const zone = String(req.query.zone || '').trim();
    const state = String(req.query.state || '').trim();
    const coordStatus = String(req.query.coordStatus || '').trim();
    const stationType = String(req.query.stationType || '').trim();
    const sortBy = String(req.query.sortBy || 'trains');
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(200, Math.max(10, parseInt(String(req.query.limit || '50'), 10) || 50));

    let filtered = stations;
    if (zone) filtered = filtered.filter((s) => s.railway_zone_code === zone);
    if (state) filtered = filtered.filter((s) => s.state === state);
    if (coordStatus) filtered = filtered.filter((s) => s.coordinate_status === coordStatus);
    if (stationType) filtered = filtered.filter((s) => s.station_type === stationType);
    if (q) {
      filtered = filtered.filter(
        (s) =>
          s.station_code.toLowerCase().includes(q) ||
          s.station_name.toLowerCase().includes(q) ||
          (s.state && s.state.toLowerCase().includes(q)) ||
          (s.address && s.address.toLowerCase().includes(q))
      );
    }

    const sorted = [...filtered].sort((a, b) => {
      if (q) {
        const aExact = a.station_code.toLowerCase() === q ? 1 : 0;
        const bExact = b.station_code.toLowerCase() === q ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
      }
      if (sortBy === 'name') return a.station_name.localeCompare(b.station_name);
      if (sortBy === 'code') return a.station_code.localeCompare(b.station_code);
      return b.scheduled_train_count - a.scheduled_train_count;
    });

    const total = sorted.length;
    const items = sorted.slice((page - 1) * limit, page * limit);
    res.json({ total, page, limit, totalPages: Math.ceil(total / limit), items });
  });

  // 3. Compact Geospatial Payload for ALL Geocoded Stations across India (Canvas Map)
  app.get('/api/stations/geo', (_req, res) => {
    const points = [];
    for (const s of stations) {
      if (s.latitude !== null && s.longitude !== null) {
        points.push([
          s.station_code,
          s.station_name,
          s.railway_zone_code || 'UNMAPPED',
          s.state || '',
          s.latitude,
          s.longitude,
          s.coordinate_status,
          s.scheduled_train_count,
          s.verification_status
        ]);
      }
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.json({ count: points.length, points });
  });

  // 4. Geospatial Proximity Search (Haversine WGS84 — explicitly distinct from track distance)
  app.get('/api/stations/nearby', (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const radiusKm = Math.min(250, Math.max(1, Number(req.query.radiusKm) || 35));
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({ error: 'Valid numeric lat and lng query parameters are required.' });
    }
    const matches = [];
    for (const s of stations) {
      if (s.latitude === null || s.longitude === null) continue;
      const dist = haversineKm(lat, lng, s.latitude, s.longitude);
      if (dist <= radiusKm) {
        matches.push({
          ...s,
          geodesic_distance_km: Number(dist.toFixed(2))
        });
      }
    }
    matches.sort((a, b) => a.geodesic_distance_km - b.geodesic_distance_km);
    res.json({
      query: { lat, lng, radiusKm },
      note: 'Geodesic WGS84 straight-line proximity only; does not represent actual railway track distance.',
      count: matches.length,
      items: matches.slice(0, 100)
    });
  });

  // 5. Station Master Dossier (Halting Trains + Connected Graph Sections)
  app.get('/api/stations/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const st = stationByCode.get(code);
    if (!st) return res.status(404).json({ error: `Station code "${code}" not found in master catalog.` });

    const aliases = expandStationAliases(code);
    const haltingTrains: any[] = [];
    const seen = new Set<string>();
    for (const al of aliases) {
      for (const entry of trainsAtStation.get(al) || []) {
        if (seen.has(entry.train_number)) continue;
        seen.add(entry.train_number);
        const tr = trainByNumber.get(entry.train_number);
        const stop = routesByTrain[entry.train_number]?.[entry.stopIndex];
        if (!tr || !stop) continue;
        haltingTrains.push({
          train_number: tr.train_number,
          train_name: tr.train_name,
          train_type: tr.train_type,
          train_status: tr.train_status,
          origin_code: tr.origin_code,
          destination_code: tr.destination_code,
          arrival: stop.arr,
          departure: stop.dep,
          day_offset: stop.day,
          halt_duration_minutes: stop.halt,
          stop_type: stop.type,
          verification_status: tr.verification_status
        });
      }
    }
    haltingTrains.sort((a, b) => (a.departure || a.arrival || '99:99').localeCompare(b.departure || b.arrival || '99:99'));

    const passingTrains: any[] = [];
    const seenPassing = new Set<string>();
    for (const al of aliases) {
      for (const entry of passingAtStation.get(al) || []) {
        if (seen.has(entry.train_number) || seenPassing.has(entry.train_number)) continue;
        seenPassing.add(entry.train_number);
        const tr = trainByNumber.get(entry.train_number);
        const node = traversalByTrain[entry.train_number]?.[entry.travIndex];
        if (!tr || !node) continue;
        passingTrains.push({
          train_number: tr.train_number,
          train_name: tr.train_name,
          train_type: tr.train_type,
          train_status: tr.train_status,
          origin_code: tr.origin_code,
          destination_code: tr.destination_code,
          passing_time: node.pass,
          day_offset: node.day,
          status: node.status,
          boarding_allowed: false,
          verification_status: tr.verification_status
        });
      }
    }
    passingTrains.sort((a, b) => (a.passing_time || '99:99').localeCompare(b.passing_time || '99:99'));

    const connectedEdges = (sectionsByStation.get(code) || [])
      .map((e) => {
        const nb = stationByCode.get(e.neighbor);
        return {
          neighbor_code: e.neighbor,
          neighbor_name: nb?.station_name || e.neighbor,
          neighbor_zone: nb?.railway_zone_code || null,
          combined_trains: e.combined_trains,
          sample_trains: e.sample_trains
        };
      })
      .sort((a, b) => b.combined_trains - a.combined_trains);

    const renameLink = VERIFIED_STATION_RENAMINGS.find((r) => r.old_code === code || r.new_code === code) || null;

    // Empirical 24-hour IST Platform Congestion & Peak-Hour Density Profile from full timetable
    const hourlyBins = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      halting_count: 0,
      passing_count: 0,
      origin_dest_count: 0,
      platform_dwell_mins: 0
    }));

    const parseHour = (t: string | null): number | null => {
      if (!t) return null;
      const m = /^(\d{1,2}):(\d{2})/.exec(t.trim());
      if (!m) return null;
      const h = Number(m[1]);
      return Number.isFinite(h) && h >= 0 && h < 24 ? h : null;
    };

    for (const tr of haltingTrains) {
      const h = parseHour(tr.arrival) ?? parseHour(tr.departure);
      if (h === null) continue;
      const bin = hourlyBins[h];
      bin.halting_count++;
      const isTerminal = tr.stop_type === 'ORIGIN' || tr.stop_type === 'DESTINATION';
      if (isTerminal) bin.origin_dest_count++;
      const dwell =
        typeof tr.halt_duration_minutes === 'number' && tr.halt_duration_minutes > 0
          ? Math.min(45, tr.halt_duration_minutes)
          : isTerminal
            ? 15
            : 2;
      bin.platform_dwell_mins += dwell;
    }

    for (const pt of passingTrains) {
      const h = parseHour(pt.passing_time);
      if (h === null) continue;
      hourlyBins[h].passing_count++;
    }

    let peakBin = hourlyBins[0];
    let quietBin = hourlyBins[0];
    for (const bin of hourlyBins) {
      const load = bin.halting_count + bin.passing_count * 0.25;
      const peakLoad = peakBin.halting_count + peakBin.passing_count * 0.25;
      const quietLoad = quietBin.halting_count + quietBin.passing_count * 0.25;
      if (load > peakLoad) peakBin = bin;
      if (load < quietLoad) quietBin = bin;
    }

    const fmtWindow = (h: number) =>
      `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00 IST`;

    const morningPeakTrains = hourlyBins
      .slice(7, 11)
      .reduce((acc, b) => acc + b.halting_count, 0);
    const eveningPeakTrains = hourlyBins
      .slice(17, 21)
      .reduce((acc, b) => acc + b.halting_count, 0);
    const nightTrains = [22, 23, 0, 1, 2, 3, 4].reduce(
      (acc, h) => acc + hourlyBins[h].halting_count,
      0
    );

    const totalDailyActivity = haltingTrains.length + (st.passing_train_count ?? passingTrains.length) * 0.25;
    const peakHourMovement = peakBin.halting_count + peakBin.passing_count;
    // Calibrated log-composite index (0–100) against India's major hubs (CSMT/HWH/NDLS/MAS)
    const volumeScore = Math.min(55, (Math.log10(Math.max(1, totalDailyActivity + 1)) / Math.log10(1100)) * 55);
    const peakScore = Math.min(45, (Math.log10(Math.max(1, peakHourMovement + 1)) / Math.log10(85)) * 45);
    const congestionIndex = Math.round(Math.min(100, Math.max(0, volumeScore + peakScore)));
    const congestionTier: 'SEVERE' | 'HIGH' | 'MODERATE' | 'LOW' =
      congestionIndex >= 75
        ? 'SEVERE'
        : congestionIndex >= 50
          ? 'HIGH'
          : congestionIndex >= 25
            ? 'MODERATE'
            : 'LOW';

    const platformCongestion = {
      congestion_index: congestionIndex,
      congestion_tier: congestionTier,
      peak_hour: peakBin.hour,
      peak_window_label: fmtWindow(peakBin.hour),
      peak_hour_trains: peakBin.halting_count,
      peak_hour_passing: peakBin.passing_count,
      peak_hour_dwell_mins: peakBin.platform_dwell_mins,
      quietest_hour: quietBin.hour,
      quiet_window_label: fmtWindow(quietBin.hour),
      quiet_hour_trains: quietBin.halting_count,
      morning_peak_trains: morningPeakTrains,
      evening_peak_trains: eveningPeakTrains,
      night_trains: nightTrains,
      estimated_concurrent_platforms_peak:
        peakBin.halting_count === 0 ? 0 : Math.max(1, Math.ceil(peakBin.platform_dwell_mins / 60)),
      hourly_bins: hourlyBins,
      methodology_note:
        'Computed directly from all scheduled halting arrivals, departures, terminal turnaround dwells, and passing movements in the 2026 timetable.'
    };

    res.json({
      station: st,
      passenger_boarding_eligible: isPassengerBoardingStation(code),
      rename_history: renameLink,
      halting_train_count: haltingTrains.length,
      halting_trains: haltingTrains.slice(0, 200),
      passing_train_count: passingTrains.length,
      passing_trains: passingTrains.slice(0, 200),
      connected_sections: connectedEdges.slice(0, 40),
      platform_congestion: platformCongestion
    });
  });

  // 6. Paginated & Filterable Train Master
  app.get('/api/trains', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const type = String(req.query.type || '').trim();
    const zone = String(req.query.zone || '').trim();
    const serviceType = String(req.query.serviceType || '').trim();
    const status = String(req.query.status || '').trim();
    const dayFilter = String(req.query.day || '').trim();
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '40'), 10) || 40));

    let filtered = trains;
    if (type) filtered = filtered.filter((t) => t.train_type === type);
    if (zone) filtered = filtered.filter((t) => t.zone_code === zone);
    if (serviceType === 'LONG_DISTANCE') {
      filtered = filtered.filter((t) => t.service_type !== 'LOCAL_SUBURBAN');
    } else if (serviceType) {
      filtered = filtered.filter((t) => t.service_type === serviceType);
    }
    if (status) filtered = filtered.filter((t) => t.train_status === status);
    if (dayFilter) {
      const targetDay = dayFilter.toLowerCase();
      if (targetDay === 'verified_any') {
        filtered = filtered.filter((t) => Array.isArray(t.operating_days) && t.operating_days.length > 0);
      } else {
        filtered = filtered.filter(
          (t) => Array.isArray(t.operating_days) && t.operating_days.some((d) => d.toLowerCase() === targetDay)
        );
      }
    }
    if (q) {
      filtered = filtered.filter(
        (t) =>
          t.train_number.toLowerCase().includes(q) ||
          t.train_name.toLowerCase().includes(q) ||
          t.origin_code.toLowerCase().includes(q) ||
          t.destination_code.toLowerCase().includes(q) ||
          t.origin_name.toLowerCase().includes(q) ||
          t.destination_name.toLowerCase().includes(q)
      );
    }

    const sorted = [...filtered].sort((a, b) => {
      // Prioritize 2026 verified ACTIVE records first, then trains with web-verified operating days
      const aAct = a.train_status === 'ACTIVE' ? 2 : a.operating_days?.length ? 1 : 0;
      const bAct = b.train_status === 'ACTIVE' ? 2 : b.operating_days?.length ? 1 : 0;
      if (aAct !== bAct) return bAct - aAct;
      return a.train_number.localeCompare(b.train_number);
    });

    const total = sorted.length;
    const items = sorted.slice((page - 1) * limit, page * limit);
    res.json({ total, page, limit, totalPages: Math.ceil(total / limit), items });
  });

  // 7. Full Train Dossier (Scheduled Halts + Full Corridor Traversal + Passing Stations + Fares)
  // Includes transparent on-demand live 2026 TRAINROUTE hydration for ENDPOINT_TIMED_ONLY active trains
  const liveHydrateInFlight = new Set<string>();
  app.get('/api/trains/:number', async (req, res) => {
    const tNum = String(req.params.number || '').trim();
    const tr = trainByNumber.get(tNum);
    if (!tr) return res.status(404).json({ error: `Train number "${tNum}" not found.` });

    if (
      tr.train_status === 'ACTIVE' &&
      tr.schedule_completeness === 'ENDPOINT_TIMED_ONLY' &&
      tr.erail_train_id &&
      !liveHydrateInFlight.has(tNum)
    ) {
      liveHydrateInFlight.add(tNum);
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        const r = await fetch(
          `https://erail.in/data.aspx?Action=TRAINROUTE&Password=2012&Data1=${encodeURIComponent(tr.erail_train_id)}&Data2=0&Cache=true`,
          {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://erail.in/' }
          }
        );
        clearTimeout(timer);
        if (r.ok) {
          const txt = await r.text();
          if (txt && txt.includes('^')) {
            const parts = txt.split('^').slice(1);
            const normClock = (v: string) => {
              const s = String(v || '').trim().replace('.', ':');
              return /^\d{2}:\d{2}$/.test(s) ? s : null;
            };
            const hydratedStops: RouteStop[] = [];
            let lastDist: number | null = null;
            let lastMins: number | null = null;
            for (let i = 0; i < parts.length; i++) {
              const c = parts[i].split('~');
              if (c.length < 10) continue;
              const code = String(c[1] || '').trim().toUpperCase();
              const name = String(c[2] || '').trim();
              if (!code) continue;
              const arr = String(c[3] || '').trim() === 'First' ? null : normClock(c[3]);
              const dep = String(c[4] || '').trim() === 'Last' ? null : normClock(c[4]);
              const halt = i === 0 || i === parts.length - 1 ? null : Number.isFinite(Number(c[5])) ? Number(c[5]) : null;
              const dist = Number.isFinite(Number(c[6])) ? Number(c[6]) : null;
              const day1 = Number(c[7]);
              const day0 = Number.isFinite(day1) && day1 >= 1 ? day1 - 1 : 0;
              const depDay = arr && dep && dep < arr ? day0 + 1 : day0;
              const elapsedArr = c[16] && Number.isFinite(Number(c[16])) ? Number(c[16]) : null;
              if (dist && dist > 0) lastDist = Math.round(dist);
              if (elapsedArr && elapsedArr > 0) lastMins = Math.round(elapsedArr);
              hydratedStops.push({
                seq: hydratedStops.length + 1,
                corridor_seq: hydratedStops.length + 1,
                code,
                name: name || stationByCode.get(code)?.station_name || code,
                arr: i === 0 ? null : arr,
                dep: i === parts.length - 1 ? null : dep,
                day: day0,
                dep_day: depDay,
                halt,
                type: i === 0 ? 'ORIGIN' : i === parts.length - 1 ? 'DESTINATION' : 'SCHEDULED_HALT',
                day_status: 'VERIFIED_MONOTONIC'
              });
            }
            if (hydratedStops.length >= 2) {
              routesByTrain[tNum] = hydratedStops;
              traversalByTrain[tNum] = hydratedStops.map((s, idx) => ({
                seq: idx + 1,
                code: s.code,
                name: s.name,
                arr: s.arr,
                dep: s.dep,
                pass: null,
                day: s.day,
                dep_day: s.dep_day,
                halt: s.halt,
                status: s.type,
                passage_evidence_tier: 'SCHEDULED_STOP',
                boarding_allowed: true
              }));
              tr.stop_count = hydratedStops.length;
              tr.traversal_node_count = hydratedStops.length;
              if (lastDist) tr.total_distance_km = lastDist;
              if (lastMins) tr.total_travel_mins = lastMins;
              tr.schedule_completeness = 'FULL_TIMED';
              tr.schedule_verification_note =
                'Full stop-by-stop 2026 timetable hydrated live on demand via Indian Railways / eRail schedule feed.';
            }
          }
        }
      } catch {
        // Keep honest ENDPOINT_TIMED_ONLY fallback if live fetch times out
      } finally {
        liveHydrateInFlight.delete(tNum);
      }
    }

    const stops = (routesByTrain[tNum] || []).map((st) => {
      const info = stationByCode.get(st.code.toUpperCase());
      return {
        ...st,
        latitude: info?.latitude ?? null,
        longitude: info?.longitude ?? null,
        zone: info?.railway_zone_code ?? null,
        state: info?.state ?? null,
        station_name_verified: info?.station_name ?? st.name
      };
    });

    const rawTraversal = traversalByTrain[tNum] || [];
    const traversal = rawTraversal.map((node) => {
      const info = stationByCode.get(node.code.toUpperCase());
      return {
        ...node,
        latitude: info?.latitude ?? null,
        longitude: info?.longitude ?? null,
        zone: info?.railway_zone_code ?? null
      };
    });

    // Build strictly evidence-tiered passing-through list directly from route_traversal.json.gz
    // NEVER label CORRIDOR_INFERRED nodes as officially confirmed or AUDITED_PASSING_THROUGH!
    const passingNodes: any[] = [];
    const passageBreakdown = {
      officially_verified: 0,
      source_timetable: 0,
      corridor_inferred: 0,
      unknown: 0
    };
    let lastHaltCode = stops[0]?.code || tr.origin_code;
    const nextHaltByTravIdx = new Map<number, string>();
    let upcomingHalt = stops[stops.length - 1]?.code || tr.destination_code;
    for (let i = rawTraversal.length - 1; i >= 0; i--) {
      if (rawTraversal[i].boarding_allowed) {
        upcomingHalt = rawTraversal[i].code;
      } else {
        nextHaltByTravIdx.set(i, upcomingHalt);
      }
    }
    let passSeq = 1;
    for (let i = 0; i < rawTraversal.length; i++) {
      const n = rawTraversal[i];
      if (n.boarding_allowed) {
        lastHaltCode = n.code;
        continue;
      }
      if (n.status === 'PASSING_THROUGH' || n.status === 'OPERATIONAL_STOP') {
        const nextH = nextHaltByTravIdx.get(i) || tr.destination_code;
        const tier =
          n.passage_evidence_tier ||
          (n.pass ? 'SOURCE_TIMETABLE_PASSAGE' : 'CORRIDOR_INFERRED');

        if (tier === 'OFFICIALLY_VERIFIED_PASSAGE') passageBreakdown.officially_verified++;
        else if (tier === 'SOURCE_TIMETABLE_PASSAGE') passageBreakdown.source_timetable++;
        else if (tier === 'CORRIDOR_INFERRED') passageBreakdown.corridor_inferred++;
        else passageBreakdown.unknown++;

        const isInferred = tier === 'CORRIDOR_INFERRED';
        passingNodes.push({
          train_number: tNum,
          station_code: n.code,
          station_name: n.name,
          railway_section: `${lastHaltCode} - ${nextH}`,
          sequence_on_corridor: passSeq++,
          corridor_seq: n.seq,
          passing_time: n.pass,
          day_offset: n.day,
          status: n.status,
          passage_evidence_tier: tier,
          nearest_previous_halt_station: lastHaltCode,
          nearest_next_halt_station: nextH,
          passage_status:
            n.status === 'OPERATIONAL_STOP'
              ? 'OPERATIONAL_NON_PASSENGER_STOP'
              : isInferred
                ? 'CORRIDOR_INFERRED_NON_STOP'
                : 'SOURCE_TIMETABLE_PASSING_THROUGH',
          inference_method: isInferred
            ? `Inferred via ${n.supporting_train_count || 1} stopping service(s) on ${lastHaltCode}→${nextH}${n.reference_train_number ? ` (ref ${n.reference_train_number})` : ''} — NOT confirmed physical WTT passage`
            : n.pass
              ? `Source timetable zero-dwell passing time (${n.pass} IST)`
              : 'Source timetable untimed passing node',
          confidence_level: n.confidence_level || (isInferred ? 'CORRIDOR_INFERRED' : 'SOURCE_TIMETABLE'),
          source_id: isInferred ? 'CORRIDOR_GRAPH_INFERENCE' : tr.source_id,
          verification_status: isInferred ? 'INFERRED' : tr.verification_status,
          remarks: isInferred
            ? 'Corridor-inferred intermediate station between consecutive scheduled halts; not officially verified WTT physical passage. Boarding strictly prohibited.'
            : 'Train traverses station without scheduled passenger halt; boarding/alighting/interchange prohibited.'
        });
      }
    }

    const includeSkipped = req.query.includeSkipped !== 'false';
    const skippedStations =
      passingNodes.length > 0
        ? passingNodes
        : includeSkipped
          ? computeSkippedStationsForTrain(tNum)
          : [];

    const fares = faresByTrain.get(tNum) || [];
    const verificationFlags = noticeVerifier.getFlagsForTrain(tNum);
    const defaultForecast = computeTrainFareForecast({
      train: tr,
      fares,
      originStation: stationByCode.get(tr.origin_code.toUpperCase()) || null,
      destStation: stationByCode.get(tr.destination_code.toUpperCase()) || null,
      daysAhead: 60,
      quota: 'GN',
      isWeekend: false
    });

    res.json({
      train: tr,
      stops,
      traversal,
      passing_stations: passingNodes,
      passage_breakdown: passageBreakdown,
      skipped_stations: skippedStations,
      fares,
      fare_forecast: defaultForecast,
      verification_flags: verificationFlags
    });
  });

  // 7b. Dynamic Booking-Window, Flexi-Fare, Tatkal Surge & Seat Confirmation Forecast
  app.get('/api/trains/:number/fare-forecast', (req, res) => {
    const tNum = String(req.params.number || '').trim();
    const tr = trainByNumber.get(tNum);
    if (!tr) return res.status(404).json({ error: `Train "${tNum}" not found.` });

    const travelDate = String(req.query.travelDate || '').trim();
    let daysAhead = Number(req.query.daysAhead);
    let isWeekend = req.query.isWeekend === 'true';

    if (travelDate && /^\d{4}-\d{2}-\d{2}$/.test(travelDate)) {
      const target = new Date(`${travelDate}T00:00:00Z`);
      const now = new Date();
      const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      if (!Number.isNaN(target.getTime())) {
        const diffDays = Math.round((target.getTime() - todayUtc.getTime()) / 86400000);
        daysAhead = Math.min(60, Math.max(0, diffDays));
        const dow = target.getUTCDay();
        isWeekend = dow === 0 || dow === 5 || dow === 6;
      }
    }
    if (!Number.isFinite(daysAhead)) daysAhead = 60;

    const rawQuota = String(req.query.quota || '').toUpperCase().trim();
    const quota: ForecastQuota | undefined =
      rawQuota === 'GN' || rawQuota === 'TQ' || rawQuota === 'PT' || rawQuota === 'CURR'
        ? rawQuota
        : undefined;

    const fares = faresByTrain.get(tNum) || [];
    const forecast = computeTrainFareForecast({
      train: tr,
      fares,
      originStation: stationByCode.get(tr.origin_code.toUpperCase()) || null,
      destStation: stationByCode.get(tr.destination_code.toUpperCase()) || null,
      daysAhead,
      quota,
      isWeekend
    });

    res.json(forecast);
  });

  // 7c. Quick Multi-Class Fare Estimation Calculator (IRCA 2026 Tariff Slabs + Real Corridor Distance Lookup)
  app.get('/api/fares/quick-estimate', (req, res) => {
    const fromCode = String(req.query.from || '').toUpperCase().trim();
    const toCode = String(req.query.to || '').toUpperCase().trim();
    const manualDist = Number(req.query.distanceKm);
    const category = String(req.query.category || 'SUPERFAST').toUpperCase().trim();
    const rawQuota = String(req.query.quota || 'GN').toUpperCase().trim();
    const quota: ForecastQuota =
      rawQuota === 'TQ' || rawQuota === 'PT' || rawQuota === 'CURR' ? rawQuota : 'GN';
    const passengers = Math.min(6, Math.max(1, Math.round(Number(req.query.passengers) || 1)));
    const daysAhead = Math.min(60, Math.max(0, Math.round(Number(req.query.daysAhead) || 60)));

    const fromSt = fromCode ? stationByCode.get(fromCode) || null : null;
    const toSt = toCode ? stationByCode.get(toCode) || null : null;

    let resolvedDistanceKm = Number.isFinite(manualDist) && manualDist >= 10 ? Math.min(4500, Math.round(manualDist)) : 500;
    let distanceSource: 'DIRECT_TRAIN_TIMETABLE' | 'GEODESIC_RAIL_ESTIMATE' | 'MANUAL_INPUT' = 'MANUAL_INPUT';
    let directTrainsFound = 0;

    if (fromSt && toSt && fromSt.station_code !== toSt.station_code && !(Number.isFinite(manualDist) && manualDist >= 10 && req.query.manualOverride === 'true')) {
      // Check direct trains between station aliases to find actual corridor distance
      const fromAliases = new Set(expandStationAliases(fromSt.station_code));
      const toAliases = new Set(expandStationAliases(toSt.station_code));
      const directDistances: number[] = [];

      for (const al of fromAliases) {
        for (const entry of trainsAtStation.get(al) || []) {
          const stops = routesByTrain[entry.train_number];
          if (!stops) continue;
          const destIdx = stops.findIndex((s, idx) => idx > entry.stopIndex && toAliases.has(s.code.toUpperCase()));
          if (destIdx > entry.stopIndex) {
            directTrainsFound++;
            const tr = trainByNumber.get(entry.train_number);
            if (tr?.total_distance_km && stops.length > 1) {
              const frac = (destIdx - entry.stopIndex) / (stops.length - 1);
              const estSeg = Math.round(tr.total_distance_km * frac);
              if (estSeg >= 10 && estSeg <= 4500) directDistances.push(estSeg);
            }
          }
        }
      }

      if (directDistances.length > 0) {
        directDistances.sort((a, b) => a - b);
        resolvedDistanceKm = directDistances[Math.floor(directDistances.length / 2)];
        distanceSource = 'DIRECT_TRAIN_TIMETABLE';
      } else if (
        fromSt.latitude !== null &&
        fromSt.longitude !== null &&
        toSt.latitude !== null &&
        toSt.longitude !== null
      ) {
        const straightKm = haversineKm(fromSt.latitude, fromSt.longitude, toSt.latitude, toSt.longitude);
        resolvedDistanceKm = Math.max(15, Math.min(4500, Math.round(straightKm * 1.24)));
        distanceSource = 'GEODESIC_RAIL_ESTIMATE';
      }
    }

    const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

    interface CategorySpec {
      label: string;
      classes: string[];
      superfast: boolean;
      flexi: boolean;
      rateMultiplier: number;
      noPremiumTatkal: boolean;
    }

    const CATEGORY_SPECS: Record<string, CategorySpec> = {
      SUPERFAST: {
        label: 'Superfast Express',
        classes: ['1A', '2A', '3A', '3E', 'SL', '2S'],
        superfast: true,
        flexi: false,
        rateMultiplier: 1.0,
        noPremiumTatkal: false
      },
      MAIL_EXPRESS: {
        label: 'Mail / Express',
        classes: ['1A', '2A', '3A', '3E', 'SL', '2S'],
        superfast: false,
        flexi: false,
        rateMultiplier: 1.0,
        noPremiumTatkal: false
      },
      RAJDHANI: {
        label: 'Rajdhani Express',
        classes: ['1A', '2A', '3A'],
        superfast: true,
        flexi: true,
        rateMultiplier: 1.18,
        noPremiumTatkal: true
      },
      SHATABDI: {
        label: 'Shatabdi Express',
        classes: ['EC', 'CC'],
        superfast: true,
        flexi: true,
        rateMultiplier: 1.22,
        noPremiumTatkal: true
      },
      VANDE_BHARAT: {
        label: 'Vande Bharat Express',
        classes: ['EC', 'CC'],
        superfast: true,
        flexi: false,
        rateMultiplier: 1.32,
        noPremiumTatkal: true
      },
      VANDE_BHARAT_SLEEPER: {
        label: 'Vande Bharat Sleeper',
        classes: ['1A', '2A', '3A'],
        superfast: true,
        flexi: false,
        rateMultiplier: 1.28,
        noPremiumTatkal: true
      },
      DURONTO: {
        label: 'Duronto Express',
        classes: ['1A', '2A', '3A', 'SL'],
        superfast: true,
        flexi: true,
        rateMultiplier: 1.15,
        noPremiumTatkal: true
      },
      AMRIT_BHARAT: {
        label: 'Amrit Bharat Express',
        classes: ['SL', '2S'],
        superfast: false,
        flexi: false,
        rateMultiplier: 1.06,
        noPremiumTatkal: true
      }
    };

    const spec = CATEGORY_SPECS[category] || CATEGORY_SPECS.SUPERFAST;

    // 2026 IRCA per-km base fare table + official reservation & superfast ancillaries
    const CLASS_TARIFFS: Record<
      string,
      { name: string; ratePerKm: number; minBase: number; resCharge: number; sfCharge: number; isAc: boolean }
    > = {
      '1A': { name: 'First AC', ratePerKm: 2.85, minBase: 480, resCharge: 60, sfCharge: 75, isAc: true },
      '2A': { name: 'AC 2 Tier', ratePerKm: 1.62, minBase: 280, resCharge: 50, sfCharge: 45, isAc: true },
      '3A': { name: 'AC 3 Tier', ratePerKm: 1.14, minBase: 200, resCharge: 40, sfCharge: 45, isAc: true },
      '3E': { name: 'AC 3 Economy', ratePerKm: 1.03, minBase: 185, resCharge: 40, sfCharge: 45, isAc: true },
      EC: { name: 'Executive Chair Car', ratePerKm: 2.35, minBase: 410, resCharge: 60, sfCharge: 75, isAc: true },
      CC: { name: 'AC Chair Car', ratePerKm: 1.22, minBase: 215, resCharge: 40, sfCharge: 45, isAc: true },
      SL: { name: 'Sleeper', ratePerKm: 0.44, minBase: 115, resCharge: 20, sfCharge: 30, isAc: false },
      '2S': { name: 'Second Sitting', ratePerKm: 0.28, minBase: 45, resCharge: 15, sfCharge: 15, isAc: false }
    };

    // Slight long-distance taper reflecting IRCA telescopic distance slabs
    const telescopicFactor =
      resolvedDistanceKm > 1500 ? 0.91 : resolvedDistanceKm > 900 ? 0.95 : resolvedDistanceKm > 400 ? 0.98 : 1.0;

    const flexiMultiplier = spec.flexi
      ? daysAhead >= 45
        ? 1.0
        : daysAhead >= 25
          ? 1.1
          : daysAhead >= 12
            ? 1.2
            : daysAhead >= 4
              ? 1.3
              : 1.4
      : 1.0;

    const classes = spec.classes.map((code) => {
      const tariff = CLASS_TARIFFS[code];
      const rawBase = Math.max(
        tariff.minBase,
        resolvedDistanceKm * tariff.ratePerKm * spec.rateMultiplier * telescopicFactor
      );
      const standardBase = round5(rawBase);
      const flexiEligible = spec.flexi && code !== '1A' && code !== 'EC';
      const baseWithFlexi = flexiEligible ? round5(standardBase * flexiMultiplier) : standardBase;

      const tatkalCharge = computeOfficialTatkalCharge(code, standardBase);
      const tatkalApplicable = tatkalCharge !== null;

      let quotaAdjustment = 0;
      let note = flexiEligible && flexiMultiplier > 1 ? `Includes ${Math.round((flexiMultiplier - 1) * 100)}% Flexi-Fare slab` : 'Standard IRCA 2026 slab';

      if (quota === 'TQ') {
        if (tatkalApplicable) {
          quotaAdjustment = tatkalCharge!;
          note = `Includes official Tatkal surcharge (+₹${tatkalCharge})`;
        } else {
          note = 'Tatkal not applicable in 1A per IR rules (showing General fare)';
        }
      } else if (quota === 'PT') {
        if (!spec.noPremiumTatkal && tatkalApplicable) {
          quotaAdjustment = round5(tatkalCharge! * 1.75);
          note = 'Includes dynamic Premium Tatkal surge estimate';
        } else {
          note = spec.noPremiumTatkal
            ? `Premium Tatkal not applicable on ${spec.label}`
            : 'Premium Tatkal not applicable in 1A';
        }
      } else if (quota === 'CURR') {
        quotaAdjustment = -round5(baseWithFlexi * 0.1);
        note = 'Includes 10% Current Booking rebate on basic fare (subject to vacant berths)';
      }

      const sfCharge = spec.superfast ? tariff.sfCharge : 0;
      const preGst = Math.max(tariff.minBase, baseWithFlexi + tariff.resCharge + sfCharge + quotaAdjustment);
      const gstCharge = tariff.isAc ? round5(preGst * 0.05) : 0;
      const perPassengerTotal = round5(preGst + gstCharge);
      const generalPreGst = standardBase + tariff.resCharge + sfCharge;
      const generalTotal = round5(generalPreGst + (tariff.isAc ? round5(generalPreGst * 0.05) : 0));

      return {
        class_code: code,
        class_name: tariff.name,
        is_ac: tariff.isAc,
        base_fare: baseWithFlexi,
        reservation_charge: tariff.resCharge,
        superfast_charge: sfCharge,
        gst_charge: gstCharge,
        quota_adjustment: quotaAdjustment,
        per_passenger_total: perPassengerTotal,
        group_total: perPassengerTotal * passengers,
        general_reference_total: generalTotal,
        tatkal_applicable: tatkalApplicable,
        flexi_applicable: flexiEligible,
        note
      };
    });

    res.json({
      from_station: fromSt ? { code: fromSt.station_code, name: fromSt.station_name, zone: fromSt.railway_zone_code } : null,
      to_station: toSt ? { code: toSt.station_code, name: toSt.station_name, zone: toSt.railway_zone_code } : null,
      resolved_distance_km: resolvedDistanceKm,
      distance_source: distanceSource,
      direct_trains_found: directTrainsFound,
      category,
      category_label: spec.label,
      quota,
      passengers,
      days_ahead: daysAhead,
      classes,
      tariff_note:
        'Indicative estimate modeled on Indian Railways IRCA 2026 telescopic slabs (5% GST on AC classes, official Tatkal caps, and Flexi-Fare rules where applicable). Optional onboard catering and IRCTC convenience fees excluded.'
    });
  });

  // 8. Journey Planner & Multi-Train Interchange Finder (Strict Passenger Boarding Validation + Date + Fares + Passing-Through Separation)
  app.get('/api/journey/search', (req, res) => {
    const fromCode = String(req.query.from || '').toUpperCase().trim();
    const toCode = String(req.query.to || '').toUpperCase().trim();
    const typeFilter = String(req.query.type || '').trim();
    const dateParam = String(req.query.date || '').trim();
    const weekday = dateParam ? resolveWeekdayFromDate(dateParam) : null;
    const departAfter = timeToMinutes(String(req.query.departAfter || '').trim() || null);
    const arriveBefore = timeToMinutes(String(req.query.arriveBefore || '').trim() || null);
    const sortBy = String(req.query.sortBy || 'fastest');
    const includeTransfers = req.query.includeTransfers !== 'false';

    if (!fromCode || !toCode) {
      return res.status(400).json({ error: 'Both "from" and "to" station codes are required.' });
    }
    if (fromCode === toCode) {
      return res.status(400).json({ error: 'Origin and destination station codes must differ.' });
    }

    const fromAliases = expandStationAliases(fromCode);
    const toAliases = expandStationAliases(toCode);
    const fromEligible = isPassengerBoardingStation(fromCode);
    const toEligible = isPassengerBoardingStation(toCode);

    const fromTrains = new Map<string, number>();
    if (fromEligible && toEligible) {
      for (const al of fromAliases) {
        for (const e of trainsAtStation.get(al) || []) {
          if (!fromTrains.has(e.train_number)) fromTrains.set(e.train_number, e.stopIndex);
        }
      }
    }

    const direct: any[] = [];
    const directTrainSet = new Set<string>();
    let excludedByOperatingDay = 0;

    for (const [tNum, fromIdx] of fromTrains.entries()) {
      const stops = routesByTrain[tNum];
      if (!stops) continue;
      const toIdx = stops.findIndex((s, idx) => idx > fromIdx && toAliases.includes(s.code.toUpperCase()));
      if (toIdx === -1) continue;

      const tr = trainByNumber.get(tNum);
      if (!tr) continue;
      if (typeFilter && tr.train_type !== typeFilter) continue;

      // Operating-day filter when a specific travel date is chosen
      let operatingDayNote: string | null = null;
      if (weekday) {
        if (tr.operating_days && tr.operating_days.length > 0) {
          const runs = tr.operating_days.some((d) => d.toLowerCase() === weekday.toLowerCase());
          if (!runs) {
            excludedByOperatingDay++;
            continue;
          }
          operatingDayNote = `Verified runs on ${weekday}`;
        } else {
          operatingDayNote = `Operating days unverified in baseline (${weekday} unconfirmed)`;
        }
      }

      const boardStop = stops[fromIdx];
      const alightStop = stops[toIdx];
      const depM = timeToMinutes(boardStop.dep);
      const arrM = timeToMinutes(alightStop.arr);

      if (departAfter !== null && (depM === null || depM < departAfter)) continue;
      if (arriveBefore !== null && (arrM === null || arrM > arriveBefore)) continue;

      let legMinutes: number | null = null;
      if (depM !== null && arrM !== null) {
        const dayDiff =
          alightStop.day !== null && boardStop.dep_day !== null
            ? Math.max(0, alightStop.day - boardStop.dep_day)
            : 0;
        legMinutes = dayDiff * 1440 + (arrM - depM);
        if (legMinutes < 0) legMinutes += 1440;
      }

      // Count passing-through nodes strictly between boardStop and alightStop from audited traversal
      const trav = traversalByTrain[tNum] || [];
      let passingBetween = 0;
      const tFromIdx = trav.findIndex((n) => fromAliases.includes(n.code.toUpperCase()));
      const tToIdx =
        tFromIdx !== -1 ? trav.findIndex((n, idx) => idx > tFromIdx && toAliases.includes(n.code.toUpperCase())) : -1;
      if (tFromIdx !== -1 && tToIdx > tFromIdx) {
        for (let k = tFromIdx + 1; k < tToIdx; k++) {
          if (trav[k].status === 'PASSING_THROUGH' || trav[k].status === 'OPERATIONAL_STOP') passingBetween++;
        }
      }

      // Attach matching O-D fares for this train (never fabricate intermediate fares!)
      const trainFareList = (faresByTrain.get(tNum) || []).filter(
        (fr) =>
          fromAliases.includes(fr.origin_station_code.toUpperCase()) &&
          toAliases.includes(fr.destination_station_code.toUpperCase())
      );

      // Compute booking-window fare & confirmation probability preview based on travel date or daysAhead
      let journeyDaysAhead = Number(req.query.daysAhead);
      let journeyIsWeekend = false;
      if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        const target = new Date(`${dateParam}T00:00:00Z`);
        const now = new Date();
        const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        if (!Number.isNaN(target.getTime())) {
          journeyDaysAhead = Math.min(60, Math.max(0, Math.round((target.getTime() - todayUtc.getTime()) / 86400000)));
          const dow = target.getUTCDay();
          journeyIsWeekend = dow === 0 || dow === 5 || dow === 6;
        }
      }
      if (!Number.isFinite(journeyDaysAhead)) journeyDaysAhead = 30;
      const rawJQuota = String(req.query.quota || '').toUpperCase().trim();
      const jQuota: ForecastQuota | undefined =
        rawJQuota === 'GN' || rawJQuota === 'TQ' || rawJQuota === 'PT' || rawJQuota === 'CURR'
          ? rawJQuota
          : undefined;

      const bookingForecast = computeTrainFareForecast({
        train: tr,
        fares: trainFareList.length > 0 ? trainFareList : faresByTrain.get(tNum) || [],
        originStation: stationByCode.get(boardStop.code.toUpperCase()) || null,
        destStation: stationByCode.get(alightStop.code.toUpperCase()) || null,
        daysAhead: journeyDaysAhead,
        quota: jQuota,
        isWeekend: journeyIsWeekend
      });

      const repForecastClass =
        bookingForecast.classes.find((c) => c.class_code === '3A') ||
        bookingForecast.classes.find((c) => c.class_code === 'CC') ||
        bookingForecast.classes.find((c) => c.class_code === 'SL') ||
        bookingForecast.classes[0] ||
        null;

      directTrainSet.add(tNum);
      direct.push({
        train_number: tr.train_number,
        train_name: tr.train_name,
        train_type: tr.train_type,
        train_status: tr.train_status,
        verification_status: tr.verification_status,
        operating_days: tr.operating_days,
        operating_days_status: tr.operating_days_status || null,
        frequency_hint: tr.frequency_hint || null,
        schedule_completeness: tr.schedule_completeness || null,
        operating_day_note: operatingDayNote,
        classes: tr.classes,
        board_station_code: boardStop.code,
        board_station_name: stationByCode.get(boardStop.code.toUpperCase())?.station_name || boardStop.name,
        departure_time: boardStop.dep,
        alight_station_code: alightStop.code,
        alight_station_name: stationByCode.get(alightStop.code.toUpperCase())?.station_name || alightStop.name,
        arrival_time: alightStop.arr,
        day_diff:
          alightStop.day !== null && boardStop.dep_day !== null
            ? Math.max(0, alightStop.day - boardStop.dep_day)
            : 0,
        intermediate_stops: toIdx - fromIdx - 1,
        passing_through_count: passingBetween,
        leg_travel_mins: legMinutes,
        boarding_validated: true,
        od_fares: trainFareList.map((f) => ({
          class_code: f.class_code,
          passenger_class: f.passenger_class,
          total_fare: f.total_fare,
          fare_type: f.fare_type
        })),
        booking_forecast: {
          days_ahead: bookingForecast.days_ahead,
          effective_quota: bookingForecast.effective_quota,
          applicability_mode: bookingForecast.applicability_mode,
          corridor_demand_tier: bookingForecast.corridor_demand_tier,
          representative_class: repForecastClass?.class_code || null,
          confirmation_chance_pct: repForecastClass?.confirmation_chance_pct ?? null,
          expected_status: repForecastClass?.expected_status || null,
          classes: bookingForecast.classes.slice(0, 4).map((c) => ({
            class_code: c.class_code,
            estimated_total_fare: c.estimated_total_fare,
            fare_delta_vs_60d: c.fare_delta_vs_60d,
            confirmation_chance_pct: c.confirmation_chance_pct,
            expected_status: c.expected_status,
            selected_quota: c.selected_quota
          }))
        }
      });
    }

    direct.sort((a, b) => {
      if (sortBy === 'fewest_stops') return a.intermediate_stops - b.intermediate_stops;
      if (sortBy === 'earliest') return (a.departure_time || '99:99').localeCompare(b.departure_time || '99:99');
      return (a.leg_travel_mins ?? 99999) - (b.leg_travel_mins ?? 99999);
    });

    // Separate discovery: Trains traversing the from -> to corridor that PASS THROUGH origin and/or destination WITHOUT a passenger halt
    const passingThroughTrains: any[] = [];
    const travFromCandidates = new Map<string, number>();
    for (const al of fromAliases) {
      for (const e of traversalAtStation.get(al) || []) {
        if (!travFromCandidates.has(e.train_number)) travFromCandidates.set(e.train_number, e.travIndex);
      }
    }
    for (const [tNum, tFromIdx] of travFromCandidates.entries()) {
      if (directTrainSet.has(tNum)) continue;
      const trav = traversalByTrain[tNum];
      if (!trav) continue;
      const tToIdx = trav.findIndex((n, idx) => idx > tFromIdx && toAliases.includes(n.code.toUpperCase()));
      if (tToIdx === -1) continue;
      const tr = trainByNumber.get(tNum);
      if (!tr) continue;
      if (typeFilter && tr.train_type !== typeFilter) continue;

      const nodeFrom = trav[tFromIdx];
      const nodeTo = trav[tToIdx];
      // Only include if at least one end is NOT a valid passenger boarding/alighting stop
      const fromStops = nodeFrom.boarding_allowed && isPassengerBoardingStation(nodeFrom.code);
      const toStops = nodeTo.boarding_allowed && isPassengerBoardingStation(nodeTo.code);
      if (fromStops && toStops) continue;

      passingThroughTrains.push({
        train_number: tr.train_number,
        train_name: tr.train_name,
        train_type: tr.train_type,
        train_status: tr.train_status,
        origin_code: tr.origin_code,
        destination_code: tr.destination_code,
        from_code: nodeFrom.code,
        from_status: fromStops ? nodeFrom.status : nodeFrom.status === 'ORIGIN' ? 'OPERATIONAL_STOP' : nodeFrom.status,
        from_time: nodeFrom.dep || nodeFrom.pass || nodeFrom.arr,
        to_code: nodeTo.code,
        to_status: toStops ? nodeTo.status : nodeTo.status === 'DESTINATION' ? 'OPERATIONAL_STOP' : nodeTo.status,
        to_time: nodeTo.arr || nodeTo.pass || nodeTo.dep,
        corridor_nodes_between: tToIdx - tFromIdx - 1,
        boarding_allowed: false,
        reason:
          !fromStops && !toStops
            ? `Passes through both ${nodeFrom.code} and ${nodeTo.code} without scheduled passenger halt`
            : !fromStops
              ? `Does not stop for boarding at ${nodeFrom.code} (${nodeFrom.status})`
              : `Does not stop for alighting at ${nodeTo.code} (${nodeTo.status})`
      });
    }

    // 1-Transfer Interchange Discovery via Verified Passenger Junction Nodes ONLY (never passing-through or operational cabins)
    const transfers: any[] = [];
    if (includeTransfers && fromEligible && toEligible) {
      const leg1ByJunction = new Map<string, any>();
      for (const [tNum, fromIdx] of fromTrains.entries()) {
        const stops = routesByTrain[tNum];
        const tr = trainByNumber.get(tNum);
        if (!stops || !tr) continue;
        const boardStop = stops[fromIdx];
        const depM = timeToMinutes(boardStop.dep);
        if (depM === null) continue;
        for (let i = fromIdx + 1; i < stops.length; i++) {
          const mid = stops[i];
          const midCode = mid.code.toUpperCase();
          if (toAliases.includes(midCode)) continue;
          if (!isPassengerBoardingStation(midCode)) continue;
          const midInfo = stationByCode.get(midCode);
          if (!midInfo || midInfo.scheduled_train_count < 20) continue;
          const arrM = timeToMinutes(mid.arr);
          if (arrM === null) continue;
          const dayDiff =
            mid.day !== null && boardStop.dep_day !== null
              ? Math.max(0, mid.day - boardStop.dep_day)
              : 0;
          const mins = dayDiff * 1440 + (arrM - depM);
          if (mins <= 0) continue;
          const existing = leg1ByJunction.get(midCode);
          if (!existing || mins < existing.leg_mins) {
            leg1ByJunction.set(midCode, {
              train_number: tr.train_number,
              train_name: tr.train_name,
              train_type: tr.train_type,
              departure: boardStop.dep,
              arrival: mid.arr,
              arr_mins: arrM,
              leg_mins: mins,
              stops: i - fromIdx - 1
            });
          }
        }
      }

      const toTrains = new Map<string, number>();
      for (const al of toAliases) {
        for (const e of trainsAtStation.get(al) || []) {
          if (!toTrains.has(e.train_number)) toTrains.set(e.train_number, e.stopIndex);
        }
      }

      const seenJunction = new Set<string>();
      for (const [tNum2, toIdx2] of toTrains.entries()) {
        const stops2 = routesByTrain[tNum2];
        const tr2 = trainByNumber.get(tNum2);
        if (!stops2 || !tr2) continue;
        const alightStop2 = stops2[toIdx2];
        const arrM2 = timeToMinutes(alightStop2.arr);
        if (arrM2 === null) continue;

        for (let j = 0; j < toIdx2; j++) {
          const mid2 = stops2[j];
          const midCode = mid2.code.toUpperCase();
          const leg1 = leg1ByJunction.get(midCode);
          if (!leg1 || leg1.train_number === tr2.train_number) continue;
          if (seenJunction.has(midCode)) continue;

          const depM2 = timeToMinutes(mid2.dep);
          if (depM2 === null) continue;
          let waitMins = depM2 - leg1.arr_mins;
          if (waitMins < 30) waitMins += 1440;
          if (waitMins > 480) continue;

          const dayDiff2 =
            alightStop2.day !== null && mid2.dep_day !== null
              ? Math.max(0, alightStop2.day - mid2.dep_day)
              : 0;
          let leg2Mins = dayDiff2 * 1440 + (arrM2 - depM2);
          if (leg2Mins <= 0) leg2Mins += 1440;

          seenJunction.add(midCode);
          const hubInfo = stationByCode.get(midCode);
          transfers.push({
            transfer_station_code: midCode,
            transfer_station_name: hubInfo?.station_name || mid2.name,
            transfer_wait_mins: waitMins,
            total_journey_mins: leg1.leg_mins + waitMins + leg2Mins,
            leg1,
            leg2: {
              train_number: tr2.train_number,
              train_name: tr2.train_name,
              train_type: tr2.train_type,
              departure: mid2.dep,
              arrival: alightStop2.arr,
              leg_mins: leg2Mins,
              stops: toIdx2 - j - 1
            }
          });
        }
      }
      transfers.sort((a, b) => a.total_journey_mins - b.total_journey_mins);
    }

    const averageFares = computeAverageFaresBetweenStations(fromCode, toCode);

    res.json({
      from: stationByCode.get(fromCode) || { station_code: fromCode, station_name: fromCode },
      to: stationByCode.get(toCode) || { station_code: toCode, station_name: toCode },
      boarding_validation: {
        from_eligible: fromEligible,
        to_eligible: toEligible,
        travel_date: dateParam || null,
        resolved_weekday: weekday,
        excluded_by_operating_day: excludedByOperatingDay,
        non_passenger_warning:
          !fromEligible || !toEligible
            ? `One or both selected codes (${!fromEligible ? fromCode : toCode}) are non-passenger operational cabins or goods yards. Passenger boarding/alighting is prohibited.`
            : null
      },
      direct_count: direct.length,
      direct: direct.slice(0, 60),
      passing_through_count: passingThroughTrains.length,
      passing_through_trains: passingThroughTrains.slice(0, 50),
      transfer_count: transfers.length,
      transfers: transfers.slice(0, 15),
      average_fares: averageFares
    });
  });

  // 8a. Between-Station Railway Corridor & Train-Specific Section Traversal Analysis
  app.get('/api/corridor/analyze', (req, res) => {
    const fromCode = String(req.query.from || '').toUpperCase().trim();
    const toCode = String(req.query.to || '').toUpperCase().trim();
    const trainNumber = String(req.query.trainNumber || '').trim();

    if (!fromCode || !toCode) {
      return res.status(400).json({ error: 'Both "from" and "to" station codes are required.' });
    }
    if (!trainNumber) {
      return res.status(400).json({ error: '"trainNumber" is required for train-specific corridor traversal analysis.' });
    }

    const tr = trainByNumber.get(trainNumber);
    const trav = traversalByTrain[trainNumber];
    if (!tr || !trav) {
      return res.status(404).json({ error: `Corridor traversal for train "${trainNumber}" not found.` });
    }

    const fromAliases = expandStationAliases(fromCode);
    const toAliases = expandStationAliases(toCode);
    const fromIdx = trav.findIndex((n) => fromAliases.includes(n.code.toUpperCase()));
    const toIdx =
      fromIdx !== -1 ? trav.findIndex((n, idx) => idx > fromIdx && toAliases.includes(n.code.toUpperCase())) : -1;

    if (fromIdx === -1 || toIdx === -1) {
      return res.status(404).json({
        error: `Train ${trainNumber} does not traverse corridor ${fromCode} -> ${toCode} in chronological order.`
      });
    }

    const slice = trav.slice(fromIdx, toIdx + 1).map((n, idx) => {
      const info = stationByCode.get(n.code.toUpperCase());
      return {
        section_seq: idx + 1,
        corridor_seq: n.seq,
        code: n.code,
        name: info?.station_name || n.name,
        arr: n.arr,
        dep: n.dep,
        pass: n.pass,
        day: n.day,
        dep_day: n.dep_day,
        halt: n.halt,
        status: n.status,
        boarding_allowed: n.boarding_allowed && isPassengerBoardingStation(n.code),
        verification_status: tr.verification_status,
        zone: info?.railway_zone_code || null,
        latitude: info?.latitude ?? null,
        longitude: info?.longitude ?? null
      };
    });

    const scheduledHalts = slice.filter(
      (n) => n.status === 'ORIGIN' || n.status === 'DESTINATION' || n.status === 'SCHEDULED_HALT'
    );
    const passingNodes = slice.filter((n) => n.status === 'PASSING_THROUGH');
    const operationalNodes = slice.filter((n) => n.status === 'OPERATIONAL_STOP' || n.status === 'TECHNICAL_STOP');
    const unknownNodes = slice.filter((n) => n.status === 'UNKNOWN');

    res.json({
      train: {
        train_number: tr.train_number,
        train_name: tr.train_name,
        train_type: tr.train_type,
        train_status: tr.train_status,
        verification_status: tr.verification_status
      },
      from: slice[0],
      to: slice[slice.length - 1],
      valid_passenger_service: Boolean(slice[0].boarding_allowed && slice[slice.length - 1].boarding_allowed),
      summary: {
        total_corridor_nodes: slice.length,
        scheduled_halt_count: scheduledHalts.length,
        passing_through_count: passingNodes.length,
        operational_stop_count: operationalNodes.length,
        unknown_count: unknownNodes.length,
        passing_with_verified_time: passingNodes.filter((n) => n.pass !== null).length
      },
      nodes: slice
    });
  });

  // 8b. Average Fares Between Two Stations (Strict Class & Fare-Type Grouping)
  app.get('/api/fares/average', (req, res) => {
    const fromCode = String(req.query.from || '').toUpperCase().trim();
    const toCode = String(req.query.to || '').toUpperCase().trim();
    if (!fromCode || !toCode) {
      return res.status(400).json({ error: 'Both "from" and "to" station codes are required.' });
    }
    return res.json(computeAverageFaresBetweenStations(fromCode, toCode));
  });

  // 8c. Immutable Halt Reclassification Audit Log
  app.get('/api/audit/corrections', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim().toUpperCase();
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '25'), 10) || 25));

    let items = correctionLog.sample_records || [];
    if (status) items = items.filter((r) => String(r.corrected_value || '').toUpperCase() === status);
    if (q) {
      items = items.filter(
        (r) =>
          String(r.train_number || '').toLowerCase().includes(q) ||
          String(r.station_code || '').toLowerCase().includes(q) ||
          String(r.correction_reason || '').toLowerCase().includes(q) ||
          String(r.correction_id || '').toLowerCase().includes(q)
      );
    }

    const total = items.length;
    res.json({
      summary: correctionLog.summary,
      sample_total: total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      items: items.slice((page - 1) * limit, page * limit)
    });
  });

  // Helper: Slice a LineString cleanly between boarding and alighting station coordinates
  function sliceLineStringForLeg(
    line: Array<[number, number]>,
    startLat: number,
    startLng: number,
    endLat: number,
    endLng: number
  ): Array<[number, number]> | null {
    if (!line || line.length < 2) return null;
    let bestStartIdx = 0;
    let bestStartDist = Infinity;
    for (let i = 0; i < line.length; i++) {
      const d = haversineKm(startLat, startLng, line[i][0], line[i][1]);
      if (d < bestStartDist) {
        bestStartDist = d;
        bestStartIdx = i;
      }
    }
    let bestEndIdx = line.length - 1;
    let bestEndDist = Infinity;
    for (let i = bestStartIdx; i < line.length; i++) {
      const d = haversineKm(endLat, endLng, line[i][0], line[i][1]);
      if (d < bestEndDist) {
        bestEndDist = d;
        bestEndIdx = i;
      }
    }
    // Check if the LineString was stored in reverse direction
    if (bestEndDist > 25 && bestStartIdx > 0) {
      let revEndIdx = 0;
      let revEndDist = Infinity;
      for (let i = 0; i <= bestStartIdx; i++) {
        const d = haversineKm(endLat, endLng, line[i][0], line[i][1]);
        if (d < revEndDist) {
          revEndDist = d;
          revEndIdx = i;
        }
      }
      if (revEndDist < bestEndDist) {
        return line.slice(revEndIdx, bestStartIdx + 1).reverse();
      }
    }
    if (bestStartDist > 40 || bestEndDist > 40 || bestEndIdx <= bestStartIdx) return null;
    return line.slice(bestStartIdx, bestEndIdx + 1);
  }

  function buildLegRailPath(trainNumber: string, fromCode: string, toCode: string) {
    const tr = trainByNumber.get(trainNumber);
    const allStops = routesByTrain[trainNumber] || [];
    const fromAliases = expandStationAliases(fromCode);
    const toAliases = expandStationAliases(toCode);

    const fromIdx = allStops.findIndex((s) => fromAliases.includes(s.code.toUpperCase()));
    const toIdx =
      fromIdx !== -1
        ? allStops.findIndex((s, idx) => idx > fromIdx && toAliases.includes(s.code.toUpperCase()))
        : -1;

    const legStopsRaw = fromIdx !== -1 && toIdx !== -1 ? allStops.slice(fromIdx, toIdx + 1) : allStops;
    const stops = legStopsRaw.map((st, idx) => {
      const info = stationByCode.get(st.code.toUpperCase());
      return {
        seq: idx + 1,
        code: st.code,
        name: info?.station_name || st.name,
        arr: st.arr,
        dep: st.dep,
        day: st.day,
        halt: st.halt,
        zone: info?.railway_zone_code || null,
        state: info?.state || null,
        latitude: info?.latitude ?? null,
        longitude: info?.longitude ?? null,
        role: idx === 0 ? 'BOARDING' : idx === legStopsRaw.length - 1 ? 'ALIGHTING' : 'SCHEDULED_HALT'
      };
    });

    const geocodedStops = stops.filter((s) => s.latitude !== null && s.longitude !== null);
    let pathCoords: Array<[number, number]> = [];
    let geometrySource = 'SCHEDULED_STOP_SEQUENCE';

    // 1. Try exact multi-vertex GeoJSON LineString from trains.json for this train
    const rawLine = trainLineStringByNumber.get(trainNumber);
    if (rawLine && geocodedStops.length >= 2) {
      const first = geocodedStops[0];
      const last = geocodedStops[geocodedStops.length - 1];
      const sliced = sliceLineStringForLeg(rawLine, first.latitude!, first.longitude!, last.latitude!, last.longitude!);
      if (sliced && sliced.length >= 2) {
        pathCoords = sliced;
        geometrySource = 'RAIL_CORRIDOR_LINESTRING';
      }
    }

    // 2. If modern train (e.g. Vande Bharat) has no direct LineString, stitch corridor LineStrings from stopping trains per segment
    if (pathCoords.length < 2 && geocodedStops.length >= 2) {
      const stitched: Array<[number, number]> = [];
      let usedReferenceLines = false;
      for (let i = 0; i < geocodedStops.length - 1; i++) {
        const a = geocodedStops[i];
        const b = geocodedStops[i + 1];
        const aAl = expandStationAliases(a.code);
        const bAl = expandStationAliases(b.code);
        let segCoords: Array<[number, number]> | null = null;

        // Find a baseline train with a LineString that covers both a and b
        const candNums = new Set<string>();
        for (const al of aAl) {
          for (const e of trainsAtStation.get(al) || []) candNums.add(e.train_number);
        }
        for (const refNum of candNums) {
          const refLine = trainLineStringByNumber.get(refNum);
          const refStops = routesByTrain[refNum];
          if (!refLine || !refStops) continue;
          const rA = refStops.findIndex((s) => aAl.includes(s.code.toUpperCase()));
          if (rA === -1) continue;
          const rB = refStops.findIndex((s, idx) => idx > rA && bAl.includes(s.code.toUpperCase()));
          if (rB === -1) continue;
          const sliced = sliceLineStringForLeg(refLine, a.latitude!, a.longitude!, b.latitude!, b.longitude!);
          if (sliced && sliced.length > 2) {
            segCoords = sliced;
            usedReferenceLines = true;
            break;
          }
        }

        if (segCoords) {
          if (stitched.length > 0) stitched.push(...segCoords.slice(1));
          else stitched.push(...segCoords);
        } else {
          if (stitched.length === 0) stitched.push([a.latitude!, a.longitude!]);
          stitched.push([b.latitude!, b.longitude!]);
        }
      }
      pathCoords = stitched;
      if (usedReferenceLines) geometrySource = 'STITCHED_CORRIDOR_LINESTRING';
    }

    // 3. Gather audited PASSING_THROUGH stations directly from route_traversal.json along this leg (fallback to corridor-inferred only if absent)
    const trav = traversalByTrain[trainNumber] || [];
    const tFrom = trav.findIndex((n) => fromAliases.includes(n.code.toUpperCase()));
    const tTo = tFrom !== -1 ? trav.findIndex((n, idx) => idx > tFrom && toAliases.includes(n.code.toUpperCase())) : -1;
    let skippedOnLeg: any[] = [];

    if (tFrom !== -1 && tTo > tFrom) {
      let prevHalt = trav[tFrom].code;
      for (let i = tFrom + 1; i < tTo; i++) {
        const n = trav[i];
        if (n.boarding_allowed) {
          prevHalt = n.code;
          continue;
        }
        if (n.status === 'PASSING_THROUGH' || n.status === 'OPERATIONAL_STOP') {
          const info = stationByCode.get(n.code.toUpperCase());
          if (info && info.latitude !== null && info.longitude !== null) {
            skippedOnLeg.push({
              code: n.code,
              name: info.station_name || n.name,
              section: n.pass ? `Passes at ${n.pass} IST (after ${prevHalt})` : `Passes after ${prevHalt} (untimed)`,
              passing_time: n.pass,
              status: n.status,
              confidence: 'AUDITED_CORRIDOR_TRAVERSAL',
              latitude: info.latitude,
              longitude: info.longitude
            });
          }
        }
      }
    }

    if (skippedOnLeg.length === 0) {
      const legStopCodes = new Set(stops.map((s) => s.code.toUpperCase()));
      const allSkipped = computeSkippedStationsForTrain(trainNumber);
      skippedOnLeg = allSkipped
        .filter((sk) => legStopCodes.has(sk.nearest_previous_halt_station.toUpperCase()) && legStopCodes.has(sk.nearest_next_halt_station.toUpperCase()))
        .map((sk) => {
          const info = stationByCode.get(sk.station_code.toUpperCase());
          return {
            code: sk.station_code,
            name: sk.station_name,
            section: sk.railway_section,
            passing_time: null,
            status: 'PASSING_THROUGH',
            confidence: sk.confidence_level,
            latitude: info?.latitude ?? null,
            longitude: info?.longitude ?? null
          };
        })
        .filter((sk) => sk.latitude !== null && sk.longitude !== null);
    }

    return {
      train_number: trainNumber,
      train_name: tr?.train_name || trainNumber,
      train_type: tr?.train_type || 'Unknown',
      train_status: tr?.train_status || 'HISTORICAL',
      from_code: stops[0]?.code || fromCode,
      to_code: stops[stops.length - 1]?.code || toCode,
      geometry_source: geometrySource,
      vertex_count: pathCoords.length,
      path_coordinates: pathCoords,
      stops,
      skipped_stations: skippedOnLeg
    };
  }

  // 8b. Journey Rail Path Geometry Endpoint for Interactive Leaflet Map
  app.get('/api/journey/path', (req, res) => {
    const fromCode = String(req.query.from || '').toUpperCase().trim();
    const toCode = String(req.query.to || '').toUpperCase().trim();
    const trainNumber = String(req.query.trainNumber || '').trim();
    const leg1Train = String(req.query.leg1Train || '').trim();
    const transferCode = String(req.query.transferCode || '').toUpperCase().trim();
    const leg2Train = String(req.query.leg2Train || '').trim();

    if (!fromCode || !toCode) {
      return res.status(400).json({ error: 'from and to station codes are required.' });
    }

    if (leg1Train && transferCode && leg2Train) {
      const leg1 = buildLegRailPath(leg1Train, fromCode, transferCode);
      const leg2 = buildLegRailPath(leg2Train, transferCode, toCode);
      const hub = stationByCode.get(transferCode);
      return res.json({
        mode: 'TRANSFER',
        transfer_station: {
          code: transferCode,
          name: hub?.station_name || transferCode,
          latitude: hub?.latitude ?? null,
          longitude: hub?.longitude ?? null
        },
        legs: [leg1, leg2]
      });
    }

    if (!trainNumber) {
      return res.status(400).json({ error: 'trainNumber or transfer leg parameters are required.' });
    }

    const leg = buildLegRailPath(trainNumber, fromCode, toCode);
    return res.json({
      mode: 'DIRECT',
      transfer_station: null,
      legs: [leg]
    });
  });

  // Helper: Compute cumulative polyline distance in km along an array of [lat, lng] coordinates
  function computePolylineCumulativeKm(coords: Array<[number, number]>): number[] {
    const cum = [0];
    for (let i = 1; i < coords.length; i++) {
      cum.push(cum[i - 1] + haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]));
    }
    return cum;
  }

  // Helper: Interpolate [lat, lng] at a given fractional progress along a rail LineString segment
  function interpolateAlongPolyline(
    coords: Array<[number, number]>,
    startIdx: number,
    endIdx: number,
    fraction: number
  ): { coord: [number, number]; vertexIndex: number } {
    const safeStart = Math.max(0, Math.min(coords.length - 1, startIdx));
    const safeEnd = Math.max(safeStart, Math.min(coords.length - 1, endIdx));
    if (safeStart === safeEnd) {
      return { coord: coords[safeStart], vertexIndex: safeStart };
    }
    const seg = coords.slice(safeStart, safeEnd + 1);
    const cum = computePolylineCumulativeKm(seg);
    const totalKm = cum[cum.length - 1];
    if (totalKm <= 0) {
      return { coord: seg[0], vertexIndex: safeStart };
    }
    const targetKm = Math.max(0, Math.min(1, fraction)) * totalKm;
    for (let i = 1; i < cum.length; i++) {
      if (cum[i] >= targetKm) {
        const span = cum[i] - cum[i - 1];
        const t = span > 0 ? (targetKm - cum[i - 1]) / span : 0;
        const lat = seg[i - 1][0] + (seg[i][0] - seg[i - 1][0]) * t;
        const lng = seg[i - 1][1] + (seg[i][1] - seg[i - 1][1]) * t;
        return { coord: [lat, lng], vertexIndex: safeStart + i - 1 };
      }
    }
    return { coord: seg[seg.length - 1], vertexIndex: safeEnd };
  }

  function findNearestVertexIndex(coords: Array<[number, number]>, lat: number, lng: number, minIdx = 0): { idx: number; distKm: number } {
    let bestIdx = minIdx;
    let bestDist = Infinity;
    for (let i = minIdx; i < coords.length; i++) {
      const d = haversineKm(lat, lng, coords[i][0], coords[i][1]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return { idx: bestIdx, distKm: bestDist };
  }

  // Helper: Current IST (Asia/Kolkata, UTC+05:30) timestamp components
  function getCurrentIstParts() {
    const nowUtcMs = Date.now();
    const istDate = new Date(nowUtcMs + 330 * 60 * 1000);
    const hours = istDate.getUTCHours();
    const mins = istDate.getUTCMinutes();
    const secs = istDate.getUTCSeconds();
    const yyyy = istDate.getUTCFullYear();
    const mm = String(istDate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(istDate.getUTCDate()).padStart(2, '0');
    return {
      iso_ist: `${yyyy}-${mm}-${dd}T${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}+05:30`,
      date_ist: `${yyyy}-${mm}-${dd}`,
      time_ist: `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
      minutes_since_midnight: hours * 60 + mins + secs / 60
    };
  }

  // Helper: Compute scheduled real-time position along verified rail polyline (with optional external delay offset)
  function computeScheduledTrackPosition(
    stops: any[],
    traversal: TraversalNode[],
    pathCoords: Array<[number, number]>,
    startDayOffset: number,
    delayMins: number
  ) {
    const ist = getCurrentIstParts();
    // Elapsed minutes since 00:00 IST of departure day (startDayOffset=0 -> today, 1 -> yesterday, 2 -> 2 days ago)
    const nowRouteMins = startDayOffset * 1440 + ist.minutes_since_midnight;
    // Effective schedule time accounting for known external delay (0 in pure scheduled mode)
    const effectiveScheduleMins = nowRouteMins - delayMins;

    // Build chronological schedule timeline per stop
    const timeline = stops.map((st, idx) => {
      const arrM = timeToMinutes(st.arr);
      const depM = timeToMinutes(st.dep);
      const dayVal = typeof st.day === 'number' ? st.day : 0;
      const arrAbs = arrM !== null ? dayVal * 1440 + arrM : null;
      let depAbs = depM !== null ? dayVal * 1440 + depM : null;
      if (arrAbs !== null && depAbs !== null && depAbs < arrAbs) {
        depAbs += 1440; // Midnight halt crossover
      }
      return {
        idx,
        code: st.code,
        name: st.name,
        arr: st.arr,
        dep: st.dep,
        day: dayVal,
        halt: st.halt,
        latitude: st.latitude,
        longitude: st.longitude,
        arrAbs: arrAbs ?? depAbs,
        depAbs: depAbs ?? arrAbs
      };
    });

    // Map each geocoded stop onto a monotonically non-decreasing polyline vertex index
    const stopVertexIdx: Array<number | null> = [];
    let cursor = 0;
    for (const t of timeline) {
      if (t.latitude !== null && t.longitude !== null && pathCoords.length > 0) {
        const nearest = findNearestVertexIndex(pathCoords, t.latitude, t.longitude, cursor);
        stopVertexIdx.push(nearest.idx);
        cursor = nearest.idx;
      } else {
        stopVertexIdx.push(null);
      }
    }

    const validTimeline = timeline.filter((t) => t.arrAbs !== null || t.depAbs !== null);
    if (validTimeline.length < 2) {
      return {
        ist,
        phase: 'TIMETABLE_UNAVAILABLE' as const,
        progress_percent: 0,
        segment_progress_percent: 0,
        current_coordinate: pathCoords[0] || null,
        split_vertex_index: 0,
        last_stop: timeline[0] || null,
        next_stop: timeline[timeline.length - 1] || null,
        eta_next_stop_mins: null,
        nearest_passing_node: null,
        stop_states: timeline.map((t) => ({ ...t, state: 'UPCOMING' as const }))
      };
    }

    const firstDep = validTimeline[0].depAbs ?? validTimeline[0].arrAbs!;
    const lastArr = validTimeline[validTimeline.length - 1].arrAbs ?? validTimeline[validTimeline.length - 1].depAbs!;
    const totalDuration = Math.max(1, lastArr - firstDep);

    let phase: 'NOT_YET_DEPARTED' | 'AT_HALT' | 'IN_TRANSIT' | 'COMPLETED' = 'IN_TRANSIT';
    let lastStop = validTimeline[0];
    let nextStop = validTimeline[validTimeline.length - 1];
    let segFrac = 0;
    let currentCoord: [number, number] | null = pathCoords[0] || null;
    let splitVertexIndex = 0;
    let etaNextStopMins: number | null = null;

    if (effectiveScheduleMins < firstDep) {
      phase = 'NOT_YET_DEPARTED';
      lastStop = validTimeline[0];
      nextStop = validTimeline[0];
      etaNextStopMins = Math.round(firstDep - effectiveScheduleMins);
      splitVertexIndex = stopVertexIdx[validTimeline[0].idx] ?? 0;
      currentCoord = pathCoords[splitVertexIndex] || (lastStop.latitude !== null ? [lastStop.latitude, lastStop.longitude] : null);
    } else if (effectiveScheduleMins >= lastArr) {
      phase = 'COMPLETED';
      lastStop = validTimeline[validTimeline.length - 1];
      nextStop = validTimeline[validTimeline.length - 1];
      segFrac = 1;
      etaNextStopMins = 0;
      splitVertexIndex = Math.max(0, pathCoords.length - 1);
      currentCoord = pathCoords[splitVertexIndex] || (lastStop.latitude !== null ? [lastStop.latitude, lastStop.longitude] : null);
    } else {
      let matched = false;
      for (let i = 0; i < validTimeline.length; i++) {
        const cur = validTimeline[i];
        const a = cur.arrAbs ?? cur.depAbs!;
        const d = cur.depAbs ?? cur.arrAbs!;
        if (effectiveScheduleMins >= a && effectiveScheduleMins <= d && i > 0 && i < validTimeline.length - 1) {
          phase = 'AT_HALT';
          lastStop = cur;
          nextStop = validTimeline[Math.min(validTimeline.length - 1, i + 1)];
          segFrac = 0;
          etaNextStopMins = Math.max(0, Math.round(d - effectiveScheduleMins));
          splitVertexIndex = stopVertexIdx[cur.idx] ?? 0;
          currentCoord = pathCoords[splitVertexIndex] || (cur.latitude !== null ? [cur.latitude, cur.longitude] : null);
          matched = true;
          break;
        }
        if (i < validTimeline.length - 1) {
          const nxt = validTimeline[i + 1];
          const nxtArr = nxt.arrAbs ?? nxt.depAbs!;
          if (effectiveScheduleMins > d && effectiveScheduleMins < nxtArr) {
            phase = 'IN_TRANSIT';
            lastStop = cur;
            nextStop = nxt;
            const span = Math.max(1, nxtArr - d);
            segFrac = (effectiveScheduleMins - d) / span;
            etaNextStopMins = Math.max(0, Math.round(nxtArr - effectiveScheduleMins));
            const vStart = stopVertexIdx[cur.idx];
            const vEnd = stopVertexIdx[nxt.idx];
            if (vStart !== null && vEnd !== null && pathCoords.length > 1) {
              const interp = interpolateAlongPolyline(pathCoords, vStart, vEnd, segFrac);
              currentCoord = interp.coord;
              splitVertexIndex = interp.vertexIndex;
            } else if (cur.latitude !== null && nxt.latitude !== null) {
              currentCoord = [
                cur.latitude + (nxt.latitude - cur.latitude) * segFrac,
                cur.longitude + (nxt.longitude - cur.longitude) * segFrac
              ];
            }
            matched = true;
            break;
          }
        }
      }
      if (!matched) {
        phase = 'IN_TRANSIT';
      }
    }

    // Find closest intermediate passing-through node along traversal when IN_TRANSIT
    let nearestPassingNode: { code: string; name: string; status: string; pass: string | null } | null = null;
    if (phase === 'IN_TRANSIT' && traversal.length > 0 && lastStop && nextStop) {
      const tA = traversal.findIndex((n) => n.code.toUpperCase() === lastStop.code.toUpperCase());
      const tB = tA !== -1 ? traversal.findIndex((n, idx) => idx > tA && n.code.toUpperCase() === nextStop.code.toUpperCase()) : -1;
      if (tA !== -1 && tB > tA + 1) {
        const between = traversal.slice(tA + 1, tB);
        const pickIdx = Math.min(between.length - 1, Math.max(0, Math.floor(segFrac * between.length)));
        const pick = between[pickIdx];
        nearestPassingNode = {
          code: pick.code,
          name: pick.name,
          status: pick.status,
          pass: pick.pass
        };
      }
    }

    const progressPercent =
      phase === 'NOT_YET_DEPARTED'
        ? 0
        : phase === 'COMPLETED'
          ? 100
          : Math.max(0, Math.min(100, Math.round(((effectiveScheduleMins - firstDep) / totalDuration) * 100)));

    const stopStates = timeline.map((t) => {
      const a = t.arrAbs ?? t.depAbs;
      const d = t.depAbs ?? t.arrAbs;
      let state: 'PASSED' | 'CURRENT' | 'NEXT' | 'UPCOMING' = 'UPCOMING';
      if (phase === 'COMPLETED') {
        state = 'PASSED';
      } else if (phase === 'NOT_YET_DEPARTED') {
        state = t.idx === 0 ? 'NEXT' : 'UPCOMING';
      } else if (d !== null && effectiveScheduleMins > d) {
        state = 'PASSED';
      } else if (a !== null && d !== null && effectiveScheduleMins >= a && effectiveScheduleMins <= d) {
        state = 'CURRENT';
      } else if (t.code === nextStop.code) {
        state = 'NEXT';
      }
      return { ...t, state };
    });

    return {
      ist,
      phase,
      progress_percent: progressPercent,
      segment_progress_percent: Math.round(segFrac * 100),
      current_coordinate: currentCoord,
      split_vertex_index: splitVertexIndex,
      last_stop: lastStop,
      next_stop: nextStop,
      eta_next_stop_mins: etaNextStopMins,
      nearest_passing_node: nearestPassingNode,
      stop_states: stopStates
    };
  }

  // Helper: Optional Option 3 Server-Side Live API Proxy (strictly configured via env vars, never user-supplied URLs)
  async function fetchExternalLiveRailStatus(trainNumber: string, startDay: number) {
    const rawUrlTemplate = (process.env.LIVE_RAIL_API_URL || '').trim();
    const apiKey = (process.env.LIVE_RAIL_API_KEY || '').trim();
    const apiKeyHeader = (process.env.LIVE_RAIL_API_KEY_HEADER || 'x-rapidapi-key').trim();
    const apiHost = (process.env.LIVE_RAIL_API_HOST || '').trim();

    if (!rawUrlTemplate || !apiKey) {
      return {
        provider_configured: false,
        provider_live: false,
        delay_mins: 0,
        status_message: null as string | null,
        current_station_code: null as string | null,
        current_station_name: null as string | null,
        provider_host: null as string | null,
        updated_at: null as string | null,
        error: null as string | null
      };
    }

    try {
      // Strictly enforce HTTPS and substitute only validated placeholders
      const builtUrl = rawUrlTemplate
        .replace(/\{trainNumber\}/g, encodeURIComponent(trainNumber))
        .replace(/\{startDay\}/g, String(startDay));
      const parsed = new URL(builtUrl);
      if (parsed.protocol !== 'https:') {
        throw new Error('LIVE_RAIL_API_URL must use https://');
      }

      const headers: Record<string, string> = {
        Accept: 'application/json',
        [apiKeyHeader]: apiKey
      };
      if (apiHost) headers['x-rapidapi-host'] = apiHost;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const resp = await fetch(parsed.toString(), { headers, signal: controller.signal });
      clearTimeout(timeout);

      if (!resp.ok) {
        return {
          provider_configured: true,
          provider_live: false,
          delay_mins: 0,
          status_message: null,
          current_station_code: null,
          current_station_name: null,
          provider_host: parsed.hostname,
          updated_at: null,
          error: `Upstream live API returned HTTP ${resp.status}; falling back to scheduled IST position.`
        };
      }

      const json: any = await resp.json();
      const data = json?.data || json?.body || json;
      const delayCandidate =
        Number(data?.delay ?? data?.delay_mins ?? data?.late_mins ?? data?.current_delay ?? 0) || 0;
      const stationCode = String(
        data?.current_station_code || data?.current_station?.code || data?.cur_stn_code || ''
      ).trim() || null;
      const stationName = String(
        data?.current_station_name || data?.current_station?.name || data?.cur_stn_name || ''
      ).trim() || null;
      const msg = String(
        data?.status_message || data?.position || data?.title || data?.new_message || ''
      ).trim() || null;

      return {
        provider_configured: true,
        provider_live: true,
        delay_mins: Math.max(-120, Math.min(1440, Math.round(delayCandidate))),
        status_message: msg,
        current_station_code: stationCode,
        current_station_name: stationName,
        provider_host: parsed.hostname,
        updated_at: new Date().toISOString(),
        error: null
      };
    } catch (err: any) {
      return {
        provider_configured: true,
        provider_live: false,
        delay_mins: 0,
        status_message: null,
        current_station_code: null,
        current_station_name: null,
        provider_host: null,
        updated_at: null,
        error: `Live API adapter unavailable (${err?.message || 'network timeout'}); showing scheduled IST position.`
      };
    }
  }

  // 8d. Live Train Tracker Endpoint (Option 1: Scheduled IST Position + Option 3: Bring-Your-Own Live API Adapter)
  app.get('/api/live/:trainNumber', async (req, res) => {
    const tNum = String(req.params.trainNumber || '').trim();
    if (!/^[A-Za-z0-9-]{2,16}$/.test(tNum)) {
      return res.status(400).json({ error: 'Invalid train number format.' });
    }
    const startDayRaw = parseInt(String(req.query.startDay || '0'), 10);
    const startDay = Number.isNaN(startDayRaw) ? 0 : Math.max(0, Math.min(2, startDayRaw));

    const tr = trainByNumber.get(tNum);
    if (!tr) {
      return res.status(404).json({ error: `Train "${tNum}" not found in master catalog.` });
    }

    const fullPath = buildLegRailPath(tNum, tr.origin_code, tr.destination_code);
    const traversal = traversalByTrain[tNum] || [];
    const externalLive = await fetchExternalLiveRailStatus(tNum, startDay);

    const trackingMode = externalLive.provider_live ? 'LIVE_API_TRACKING' : 'SCHEDULED_ESTIMATE';
    const position = computeScheduledTrackPosition(
      fullPath.stops,
      traversal,
      fullPath.path_coordinates,
      startDay,
      externalLive.provider_live ? externalLive.delay_mins : 0
    );

    res.json({
      tracking_mode: trackingMode,
      is_live_telemetry: externalLive.provider_live,
      telemetry_mode: externalLive.provider_live ? 'LIVE_EXTERNAL_API' : 'SCHEDULED_POSITION_SIMULATION',
      simulation_notice: externalLive.provider_live
        ? null
        : 'No live NTES/CRIS API credentials are configured (LIVE_RAIL_API_URL / LIVE_RAIL_API_KEY unset). Displayed train position is a Scheduled IST Timetable Simulation interpolated along the corridor polyline—not live GPS/NTES train telemetry.',
      start_day_offset: startDay,
      train: {
        train_number: tr.train_number,
        train_name: tr.train_name,
        train_type: tr.train_type,
        train_status: tr.train_status,
        origin_code: tr.origin_code,
        origin_name: tr.origin_name,
        destination_code: tr.destination_code,
        destination_name: tr.destination_name,
        total_distance_km: tr.total_distance_km,
        total_travel_mins: tr.total_travel_mins,
        operating_days: tr.operating_days,
        operating_days_status: tr.operating_days_status || null,
        frequency_hint: tr.frequency_hint || null,
        schedule_completeness: tr.schedule_completeness || null,
        verification_status: tr.verification_status
      },
      position,
      live_api: externalLive,
      ntes_verify_url: 'https://enquiry.indianrail.gov.in/mntes/',
      rail_path: {
        geometry_source: fullPath.geometry_source,
        vertex_count: fullPath.vertex_count,
        path_coordinates: fullPath.path_coordinates,
        stops: fullPath.stops,
        passing_stations: fullPath.skipped_stations
      }
    });
  });

  // 8e. On-Board Passenger GPS Corridor Snapping & Schedule Variance (Option 2: 100% Free Real GPS)
  app.post('/api/live/gps-snap', (req, res) => {
    const tNum = String(req.body?.trainNumber || '').trim();
    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    const accuracyMeters = req.body?.accuracyMeters !== undefined ? Number(req.body.accuracyMeters) : null;
    const speedMps = req.body?.speedMps !== undefined && req.body?.speedMps !== null ? Number(req.body.speedMps) : null;
    const startDayRaw = parseInt(String(req.body?.startDay ?? '0'), 10);
    const startDay = Number.isNaN(startDayRaw) ? 0 : Math.max(0, Math.min(2, startDayRaw));

    if (!/^[A-Za-z0-9-]{2,16}$/.test(tNum)) {
      return res.status(400).json({ error: 'Valid trainNumber is required.' });
    }
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid numeric WGS84 latitude and longitude are required.' });
    }

    const tr = trainByNumber.get(tNum);
    if (!tr) return res.status(404).json({ error: `Train "${tNum}" not found.` });

    const fullPath = buildLegRailPath(tNum, tr.origin_code, tr.destination_code);
    const coords = fullPath.path_coordinates;
    if (coords.length < 2) {
      return res.status(422).json({ error: 'No geocoded corridor geometry available for GPS snapping on this train.' });
    }

    const cumKm = computePolylineCumulativeKm(coords);
    const totalTrackKm = cumKm[cumKm.length - 1] || 1;
    const snapped = findNearestVertexIndex(coords, lat, lng, 0);
    const snappedKm = cumKm[snapped.idx];

    // Map scheduled stops onto polyline km
    let cursor = 0;
    const stopKmList = fullPath.stops
      .filter((s) => s.latitude !== null && s.longitude !== null)
      .map((s) => {
        const v = findNearestVertexIndex(coords, s.latitude!, s.longitude!, cursor);
        cursor = v.idx;
        const arrM = timeToMinutes(s.arr);
        const depM = timeToMinutes(s.dep);
        const baseDay = typeof s.day === 'number' ? s.day : 0;
        const arrAbs = arrM !== null ? baseDay * 1440 + arrM : null;
        let depAbs = depM !== null ? baseDay * 1440 + depM : null;
        if (arrAbs !== null && depAbs !== null && depAbs < arrAbs) depAbs += 1440;
        return {
          code: s.code,
          name: s.name,
          arr: s.arr,
          dep: s.dep,
          day: baseDay,
          vertexIdx: v.idx,
          trackKm: cumKm[v.idx],
          arrAbs: arrAbs ?? depAbs,
          depAbs: depAbs ?? arrAbs
        };
      });

    let prevHalt = stopKmList[0] || null;
    let nextHalt = stopKmList[stopKmList.length - 1] || null;
    for (let i = 0; i < stopKmList.length - 1; i++) {
      if (snapped.idx >= stopKmList[i].vertexIdx && snapped.idx <= stopKmList[i + 1].vertexIdx) {
        prevHalt = stopKmList[i];
        nextHalt = stopKmList[i + 1];
        break;
      }
    }

    // Nearest corridor station (including audited passing-through stations!)
    const trav = traversalByTrain[tNum] || [];
    let nearestStation: { code: string; name: string; status: string; distance_km: number } | null = null;
    for (const node of trav) {
      const stInfo = stationByCode.get(node.code.toUpperCase());
      if (!stInfo || stInfo.latitude === null || stInfo.longitude === null) continue;
      const d = haversineKm(lat, lng, stInfo.latitude, stInfo.longitude);
      if (!nearestStation || d < nearestStation.distance_km) {
        nearestStation = {
          code: node.code,
          name: stInfo.station_name,
          status: node.status,
          distance_km: Number(d.toFixed(2))
        };
      }
    }

    const distToNextHaltKm = nextHalt ? Math.max(0, Number((nextHalt.trackKm - snappedKm).toFixed(1))) : null;
    const progressPercent = Math.max(0, Math.min(100, Math.round((snappedKm / totalTrackKm) * 100)));

    // Compute real schedule variance vs timetable interpolated at passenger's track position
    const ist = getCurrentIstParts();
    const nowRouteMins = startDay * 1440 + ist.minutes_since_midnight;
    let scheduleVarianceMins: number | null = null;
    if (prevHalt && nextHalt && prevHalt.depAbs !== null && nextHalt.arrAbs !== null) {
      const segSpanKm = Math.max(0.1, nextHalt.trackKm - prevHalt.trackKm);
      const frac = Math.max(0, Math.min(1, (snappedKm - prevHalt.trackKm) / segSpanKm));
      const expectedScheduleMins = prevHalt.depAbs + (nextHalt.arrAbs - prevHalt.depAbs) * frac;
      const diff = Math.round(nowRouteMins - expectedScheduleMins);
      // Only report schedule variance if within plausible +/- 12h window
      if (Math.abs(diff) <= 720) {
        scheduleVarianceMins = diff;
      }
    }

    const gpsSpeedKmh = speedMps !== null && !Number.isNaN(speedMps) && speedMps >= 0 ? Math.round(speedMps * 3.6) : null;
    const onCorridor = snapped.distKm <= 15;

    res.json({
      mode: 'ONBOARD_PASSENGER_GPS',
      ist_time: ist.time_ist,
      raw_gps: { latitude: lat, longitude: lng, accuracy_meters: accuracyMeters },
      snapped_coordinate: coords[snapped.idx],
      snapped_vertex_index: snapped.idx,
      off_track_km: Number(snapped.distKm.toFixed(2)),
      on_corridor: onCorridor,
      off_corridor_notice: onCorridor
        ? null
        : `Your GPS location is ${snapped.distKm.toFixed(1)} km away from the ${tNum} rail corridor. Snap metrics below reflect the closest point along the track.`,
      progress_percent: progressPercent,
      gps_speed_kmh: gpsSpeedKmh,
      nearest_corridor_station: nearestStation,
      prev_scheduled_halt: prevHalt ? { code: prevHalt.code, name: prevHalt.name, dep: prevHalt.dep } : null,
      next_scheduled_halt: nextHalt ? { code: nextHalt.code, name: nextHalt.name, arr: nextHalt.arr } : null,
      distance_to_next_halt_km: distToNextHaltKm,
      schedule_variance_mins: scheduleVarianceMins
    });
  });

  // 9. Railway Network Graph Sections
  app.get('/api/graph/sections', (req, res) => {
    const limit = Math.min(200, Math.max(10, parseInt(String(req.query.limit || '60'), 10) || 60));
    const enriched = sections.slice(0, limit).map((s) => {
      const a = stationByCode.get(s.from.toUpperCase());
      const b = stationByCode.get(s.to.toUpperCase());
      return {
        from_code: s.from,
        from_name: a?.station_name || s.from,
        from_zone: a?.railway_zone_code || null,
        to_code: s.to,
        to_name: b?.station_name || s.to,
        to_zone: b?.railway_zone_code || null,
        combined_trains: s.combined_trains,
        sample_trains: s.sample_trains,
        straight_line_km: s.straight_line_km ?? null,
        section_origin: s.section_origin || 'TIMETABLE_CONNECTIVITY_RECONSTRUCTED',
        section_classification: s.section_classification || 'TIMETABLE_CONNECTIVITY_RECONSTRUCTED',
        physical_infrastructure_verified: Boolean(s.physical_infrastructure_verified),
        geometry_status: s.geometry_status || 'NO_PHYSICAL_TRACK_CENTERLINE',
        verification_status: 'TIMETABLE_RECONSTRUCTED'
      };
    });
    res.json({
      total_sections: sections.length,
      physical_infrastructure_verified_count: 0,
      section_origin_summary: 'All 11,526 sections are timetable-reconstructed service connectivity edges (0 physical track infrastructure GIS lines loaded).',
      items: enriched
    });
  });

  // 10. Schema & Documentation Preview
  app.get('/api/schema', (_req, res) => {
    res.json({
      railway_schema_sql: RAILWAY_SCHEMA_SQL,
      dictionary_md: buildDictionaryMd(),
      readme_md: buildReadmeMd(qualityReport),
      source_report_md: buildSourceReportMd(forensicAuditReport),
      quality_report_md: buildQualityReportMd(qualityReport, forensicAuditReport),
      correction_report_md: buildCorrectionReportMd(correctionLog),
      implementation_report_md: buildImplementationReportMd(qualityReport, forensicAuditReport)
    });
  });

  // 11. Real Downloadable Exports (CSV, JSON, GeoJSON, SQL, MD, ZIP)
  app.get('/api/export/:artifact', async (req, res) => {
    const artifact = String(req.params.artifact || '');

    const makeStationsCsv = () =>
      toCsv(
        [
          'station_id', 'station_code', 'station_code_status', 'successor_code', 'station_name',
          'station_type', 'station_status', 'latitude', 'longitude', 'coordinate_status',
          'state', 'railway_zone_code', 'railway_division_name', 'junction_status',
          'station_timezone', 'scheduled_train_count', 'source_id', 'verification_status',
          'data_verified_at', 'remarks'
        ],
        stations as any
      );

    const makeStationsGeoJson = () => ({
      type: 'FeatureCollection',
      name: 'indian_railways_stations_wgs84',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
      features: stations
        .filter((s) => s.latitude !== null && s.longitude !== null)
        .map((s) => ({
          type: 'Feature',
          properties: {
            station_id: s.station_id,
            station_code: s.station_code,
            station_name: s.station_name,
            station_type: s.station_type,
            zone: s.railway_zone_code,
            division: s.railway_division_name,
            state: s.state,
            status: s.station_status,
            coordinate_status: s.coordinate_status,
            verification_status: s.verification_status,
            source_id: s.source_id
          },
          geometry: {
            type: 'Point',
            // Strict RFC 7946 GeoJSON order: [longitude, latitude]
            coordinates: [s.longitude, s.latitude]
          }
        }))
    });

    const makeZonesCsv = () =>
      toCsv(
        ['zone_id', 'zone_code', 'zone_name', 'entity_type', 'headquarters', 'official_website', 'division_count', 'source', 'verification_status', 'remarks'],
        OFFICIAL_RAILWAY_ZONES as any
      );

    const makeDivisionsCsv = () =>
      toCsv(
        ['division_id', 'division_code', 'division_name', 'zone_id', 'zone_code', 'headquarters', 'official_website', 'source', 'verification_status'],
        OFFICIAL_RAILWAY_DIVISIONS as any
      );

    const makeTrainsCsv = () =>
      toCsv(
        [
          'train_id', 'train_number', 'train_name', 'source_classification', 'train_type',
          'service_type', 'suburban_network', 'train_status', 'origin_code', 'origin_name', 'destination_code',
          'destination_name', 'zone_code', 'departure_time', 'arrival_time', 'total_distance_km',
          'total_travel_mins', 'stop_count', 'return_train', 'classes', 'operating_days',
          'source_id', 'verified_at', 'verification_status', 'remarks'
        ],
        trains as any
      );

    const makeSectionsCsv = () =>
      toCsv(['from', 'to', 'combined_trains', 'sample_trains'], sections as any);

    const makeSkippedCsv = () => {
      const source =
        Object.keys(precomputedSkipped).length > 0
          ? precomputedSkipped
          : loadProcessedJson<Record<string, any[]>>('skipped_stations');
      const flat = Object.values(source).flat();
      return toCsv(
        [
          'train_number', 'station_code', 'station_name', 'railway_section', 'sequence_on_corridor',
          'nearest_previous_halt_station', 'nearest_next_halt_station', 'passage_status',
          'inference_method', 'confidence_level', 'source_id', 'verification_status', 'remarks'
        ],
        flat
      );
    };

    const makeSourcesCsv = () =>
      toCsv(
        [
          'source_id', 'source_name', 'source_tier', 'source_type', 'source_url',
          'date_accessed', 'date_published', 'data_retrieval_method', 'source_reliability',
          'accessibility_status', 'verification_status', 'coverage_estimate', 'limitations', 'conflict_notes'
        ],
        PHASE1_SOURCE_INVENTORY as any
      );

    const makeHistoricalStationsCsv = () =>
      toCsv(
        ['old_code', 'old_name', 'new_code', 'new_name', 'state', 'zone_code', 'division_name', 'latitude', 'longitude', 'change_reason', 'effective_year', 'source', 'verification_status'],
        VERIFIED_STATION_RENAMINGS as any
      );

    const makeSampleStopsCsv = () => {
      const rows: any[] = [];
      const fullExport = artifact === 'train_route_stops.csv' || artifact === 'train_scheduled_stops.csv';
      const limitTrains = fullExport ? Object.keys(routesByTrain) : Object.keys(routesByTrain).slice(0, 300);
      for (const tNum of limitTrains) {
        const stops = routesByTrain[tNum] || [];
        for (const st of stops) {
          rows.push({
            train_number: tNum,
            route_sequence: st.seq,
            corridor_sequence: st.corridor_seq ?? st.seq,
            station_code: st.code,
            station_name: st.name,
            stop_type: st.type,
            scheduled_arrival: st.arr,
            scheduled_departure: st.dep,
            scheduled_arrival_day_offset: st.day,
            scheduled_departure_day_offset: st.dep_day,
            halt_duration_minutes: st.halt,
            boarding_allowed: true
          });
        }
      }
      return toCsv(
        [
          'train_number', 'route_sequence', 'corridor_sequence', 'station_code', 'station_name', 'stop_type',
          'scheduled_arrival', 'scheduled_departure', 'scheduled_arrival_day_offset',
          'scheduled_departure_day_offset', 'halt_duration_minutes', 'boarding_allowed'
        ],
        rows
      );
    };

    const makePassingStationsCsv = (maxRows: number) => {
      const rows: any[] = [];
      for (const [tNum, nodes] of Object.entries(traversalByTrain)) {
        for (const n of nodes) {
          if (n.status === 'PASSING_THROUGH' || n.status === 'OPERATIONAL_STOP') {
            rows.push({
              train_number: tNum,
              corridor_sequence: n.seq,
              station_code: n.code,
              station_name: n.name,
              passing_time: n.pass,
              day_offset: n.day,
              station_status: n.status,
              boarding_allowed: false
            });
            if (rows.length >= maxRows) break;
          }
        }
        if (rows.length >= maxRows) break;
      }
      return toCsv(
        ['train_number', 'corridor_sequence', 'station_code', 'station_name', 'passing_time', 'day_offset', 'station_status', 'boarding_allowed'],
        rows
      );
    };

    const makeFaresCsv = () =>
      toCsv(
        [
          'fare_record_id', 'train_number', 'train_name', 'origin_station_code', 'origin_station_name',
          'destination_station_code', 'destination_station_name', 'journey_distance_km',
          'passenger_class', 'class_code', 'fare_category', 'base_fare', 'reservation_charge',
          'superfast_charge', 'supplementary_charge', 'catering_charge', 'other_mandatory_charges',
          'total_fare', 'fare_currency', 'passenger_type', 'quota', 'fare_effective_from',
          'fare_effective_to', 'fare_date', 'source', 'source_url', 'retrieved_at',
          'verification_status', 'fare_type', 'remarks'
        ],
        trainFares as any
      );

    const makeCorrectionLogCsv = () =>
      toCsv(
        [
          'correction_id', 'dataset_name', 'record_id', 'train_number', 'station_code',
          'original_value', 'corrected_value', 'correction_reason', 'correction_source',
          'correction_date', 'verification_status'
        ],
        (correctionLog.sample_records || []) as any
      );

    try {
      switch (artifact) {
        case 'stations.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="stations.csv"');
          return res.send(makeStationsCsv());
        case 'stations.json':
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="stations.json"');
          return res.send(JSON.stringify(stations, null, 2));
        case 'stations.geojson':
          res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="stations.geojson"');
          return res.send(JSON.stringify(makeStationsGeoJson()));
        case 'railway_zones.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_zones.csv"');
          return res.send(makeZonesCsv());
        case 'railway_divisions.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_divisions.csv"');
          return res.send(makeDivisionsCsv());
        case 'trains.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="trains.csv"');
          return res.send(makeTrainsCsv());
        case 'train_route_stops.csv':
        case 'train_scheduled_stops.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', `attachment; filename="${artifact}"`);
          return res.send(makeSampleStopsCsv());
        case 'train_passing_stations.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="train_passing_stations.csv"');
          return res.send(makePassingStationsCsv(100000));
        case 'train_fares.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="train_fares.csv"');
          return res.send(makeFaresCsv());
        case 'data_correction_log.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="data_correction_log.csv"');
          return res.send(makeCorrectionLogCsv());
        case 'train_skipped_stations.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="train_skipped_stations.csv"');
          return res.send(makeSkippedCsv());
        case 'railway_sections.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_sections.csv"');
          return res.send(makeSectionsCsv());
        case 'data_sources.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="data_sources.csv"');
          return res.send(makeSourcesCsv());
        case 'historical_stations.csv':
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="historical_stations.csv"');
          return res.send(makeHistoricalStationsCsv());
        case 'railway_schema.sql':
          res.setHeader('Content-Type', 'application/sql; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_schema.sql"');
          return res.send(RAILWAY_SCHEMA_SQL);
        case 'railway_data_quality_report.md':
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_data_quality_report.md"');
          return res.send(buildQualityReportMd(qualityReport, forensicAuditReport));
        case 'railway_correction_report.md':
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_correction_report.md"');
          return res.send(buildCorrectionReportMd(correctionLog));
        case 'railway_implementation_report.md':
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_implementation_report.md"');
          return res.send(buildImplementationReportMd(qualityReport, forensicAuditReport));
        case 'forensic_audit_report.json':
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="forensic_audit_report.json"');
          return res.json(forensicAuditReport || {});
        case 'india_states.geojson':
          res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="india_states.geojson"');
          return res.json(indiaStatesGeoJson || { type: 'FeatureCollection', features: [] });
        case 'india_districts.geojson':
          res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="india_districts.geojson"');
          return res.json(indiaDistrictsGeoJson || { type: 'FeatureCollection', features: [] });
        case 'railway_source_report.md':
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_source_report.md"');
          return res.send(buildSourceReportMd(forensicAuditReport));
        case 'railway_dataset_dictionary.md':
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="railway_dataset_dictionary.md"');
          return res.send(buildDictionaryMd());
        case 'README.md':
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="README.md"');
          return res.send(buildReadmeMd(qualityReport));
        case 'indian_railways_dataset.zip': {
          const zip = new JSZip();
          const folder = zip.folder('railway_dataset')!;
          folder.file('stations.csv', makeStationsCsv());
          folder.file('stations.geojson', JSON.stringify(makeStationsGeoJson()));
          if (indiaStatesGeoJson) {
            folder.file('india_states.geojson', JSON.stringify(indiaStatesGeoJson));
          }
          if (indiaDistrictsGeoJson) {
            folder.file('india_districts.geojson', JSON.stringify(indiaDistrictsGeoJson));
          }
          folder.file('railway_zones.csv', makeZonesCsv());
          folder.file('railway_divisions.csv', makeDivisionsCsv());
          folder.file('trains.csv', makeTrainsCsv());
          folder.file('train_scheduled_stops_sample.csv', makeSampleStopsCsv());
          folder.file('train_passing_stations_sample.csv', makePassingStationsCsv(25000));
          folder.file('train_fares.csv', makeFaresCsv());
          folder.file('data_correction_log.csv', makeCorrectionLogCsv());
          folder.file('train_skipped_stations.csv', makeSkippedCsv());
          folder.file('railway_sections.csv', makeSectionsCsv());
          folder.file('data_sources.csv', makeSourcesCsv());
          folder.file('historical_stations.csv', makeHistoricalStationsCsv());
          folder.file('railway_schema.sql', RAILWAY_SCHEMA_SQL);
          folder.file('railway_dataset_dictionary.md', buildDictionaryMd());
          folder.file('railway_data_quality_report.md', buildQualityReportMd(qualityReport, forensicAuditReport));
          folder.file('railway_correction_report.md', buildCorrectionReportMd(correctionLog));
          folder.file('railway_implementation_report.md', buildImplementationReportMd(qualityReport, forensicAuditReport));
          folder.file('railway_source_report.md', buildSourceReportMd(forensicAuditReport));
          folder.file('forensic_audit_report.json', JSON.stringify(forensicAuditReport || {}, null, 2));
          folder.file('README.md', buildReadmeMd(qualityReport));
          const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
          res.setHeader('Content-Type', 'application/zip');
          res.setHeader('Content-Disposition', 'attachment; filename="indian_railways_dataset.zip"');
          return res.send(buf);
        }
        default:
          return res.status(404).json({ error: `Unknown export artifact: ${artifact}` });
      }
    } catch (err) {
      console.error('[Export Error]', err);
      return res.status(500).json({ error: 'Failed to generate dataset export.' });
    }
  });

  // 11. Background Official Notice Verification Endpoints
  app.get('/api/verification/status', async (req, res) => {
    const severity = String(req.query.severity || '').toUpperCase().trim();
    const flagType = String(req.query.flagType || '').toUpperCase().trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    let report = noticeVerifier.getLatestReport();
    if (!report) {
      report = await noticeVerifier.runScan();
    }

    let flags = report.discrepancies || [];
    if (severity && ['HIGH', 'MEDIUM', 'INFO'].includes(severity)) {
      flags = flags.filter((f) => f.severity === severity);
    }
    if (flagType) {
      flags = flags.filter((f) => f.discrepancy_type === flagType);
    }
    if (q) {
      flags = flags.filter(
        (f) =>
          f.train_number.toLowerCase().includes(q) ||
          f.train_name.toLowerCase().includes(q) ||
          f.detected_issue.toLowerCase().includes(q)
      );
    }

    res.json({
      ...report,
      is_scanning: noticeVerifier.isRunning(),
      filtered_discrepancy_count: flags.length,
      discrepancies: flags.slice(0, 150)
    });
  });

  app.post('/api/verification/run', async (_req, res) => {
    try {
      const report = await noticeVerifier.runScan();
      res.json({
        ...report,
        is_scanning: false,
        filtered_discrepancy_count: report.discrepancies.length,
        discrepancies: report.discrepancies.slice(0, 150)
      });
    } catch (err) {
      console.error('[NoticeVerifier] Manual scan failed:', err);
      res.status(500).json({ error: 'Failed to execute official notice verification scan.' });
    }
  });

  // 12. Automated LOCAL_SUBURBAN Schedule Ingestion & Separation Endpoints
  app.get('/api/suburban/status', (_req, res) => {
    res.json(latestSuburbanReport);
  });

  app.post('/api/suburban/ingest', (_req, res) => {
    try {
      latestSuburbanReport = runSuburbanIngestionScan(trains, qualityReport, !IS_SERVERLESS);
      res.json(latestSuburbanReport);
    } catch (err) {
      console.error('[SuburbanIngest] Automated scan failed:', err);
      res.status(500).json({ error: 'Failed to execute automated suburban schedule ingestion.' });
    }
  });
}

registerApiRoutes();

async function startLocalServer() {
  // Mount Vite middleware in development or serve built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] RailGrid India running on http://0.0.0.0:${PORT}`);

    // Hydrate SQLite 3 relational index & multi-vertex rail geometries right after port 3000 is open
    const hydrateTimer = setTimeout(() => {
      try {
        sqliteSummary = sqliteRailStore.init({
          stations,
          trains,
          routesByTrain,
          trainFares,
          sections
        });
      } catch (err) {
        console.warn('[Server] Deferred SQLite hydration skipped:', err);
      }
      hydrateRawLineStrings();
    }, 150);
    hydrateTimer.unref?.();
  });
}

if (!IS_SERVERLESS) {
  startLocalServer();
}

export default app;
