import express, { type Request, type Response, type NextFunction, type Router } from 'express';
import fs from 'fs';
import path from 'path';
import { loadStationAliasIndex, scoreAndFilterStations } from '../services/stationSearchService.js';

export interface ApiV1Deps {
  stations: any[];
  trains: any[];
  routesByTrain: Record<string, any[]>;
  stationByCode: Map<string, any>;
  trainByNumber: Map<string, any>;
  trainsAtStation: Map<string, Array<{ train_number: string; stopIndex: number }>>;
  faresByTrain: Map<string, any[]>;
  sectionsByStation: Map<string, Array<{ neighbor: string; combined_trains: number; sample_trains: string[] }>>;
  officialZones: any[];
  officialDivisions: any[];
  verifiedRenamings: any[];
  expandStationAliases: (code: string) => string[];
  computeAverageFaresBetweenStations: (fromCode: string, toCode: string) => any;
  isPassengerBoardingStation: (code: string) => boolean;
}

const API_VERSION = '1.0.0';
function resolveDatasetVersion(): string {
  const manifest = loadJsonArtifact('datasets/manifest.json');
  return typeof manifest?.dataset_version === 'string' && manifest.dataset_version.trim()
    ? manifest.dataset_version.trim()
    : '2027.01.01';
}
function loadAliasRegistryByCode(): Map<string, any> {
  return loadStationAliasIndex().byCode;
}
const DAY_SHORT_TO_FULL: Record<string, string> = {
  mon: 'Monday',
  monday: 'Monday',
  tue: 'Tuesday',
  tuesday: 'Tuesday',
  wed: 'Wednesday',
  wednesday: 'Wednesday',
  thu: 'Thursday',
  thursday: 'Thursday',
  fri: 'Friday',
  friday: 'Friday',
  sat: 'Saturday',
  saturday: 'Saturday',
  sun: 'Sunday',
  sunday: 'Sunday'
};

interface RateBucket {
  count: number;
  resetAt: number;
}

function normalizeIp(raw: string): string {
  const cleaned = raw.trim().replace(/^::ffff:/i, '');
  return cleaned || 'anonymous';
}

/**
 * Extracts a client IP safely without trusting client-spoofed leftmost X-Forwarded-For values:
 * - On Vercel, reads platform-managed `x-vercel-forwarded-for` or `x-real-ip` (overwritten by Vercel Edge).
 * - When `TRUST_PROXY_HOPS` >= 1 is configured behind a known reverse proxy, reads the entry N hops
 *   from the RIGHT of `x-forwarded-for` (the hop appended by the trusted proxy).
 * - Otherwise, uses `req.socket.remoteAddress` directly and ignores client-supplied forwarding headers.
 */
export function extractTrustedClientIp(req: Request): string {
  if (process.env.VERCEL) {
    const vercelIp = String(req.headers['x-vercel-forwarded-for'] || '').split(',')[0].trim();
    if (vercelIp) return normalizeIp(vercelIp);
    const realIp = String(req.headers['x-real-ip'] || '').trim();
    if (realIp) return normalizeIp(realIp);
  }

  const trustedHops = Math.max(0, parseInt(String(process.env.TRUST_PROXY_HOPS || '0'), 10) || 0);
  if (trustedHops > 0) {
    const xff = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (xff.length > 0) {
      const idx = Math.max(0, xff.length - trustedHops);
      return normalizeIp(xff[idx]);
    }
  }

  return normalizeIp(String(req.socket?.remoteAddress || req.ip || 'anonymous'));
}

async function incrementDistributedCounter(
  redisUrl: string,
  redisToken: string,
  key: string,
  windowSec: number
): Promise<{ count: number; ttlSec: number } | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const base = redisUrl.replace(/\/+$/, '');
    const res = await fetch(`${base}/pipeline`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, String(windowSec), 'NX'],
        ['TTL', key]
      ])
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const body = (await res.json()) as Array<{ result?: number }>;
    const count = Number(body?.[0]?.result);
    const ttl = Number(body?.[2]?.result);
    if (!Number.isFinite(count)) return null;
    return { count, ttlSec: Number.isFinite(ttl) && ttl > 0 ? ttl : windowSec };
  } catch {
    return null;
  }
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();
  let lastPrune = Date.now();
  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));

  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'OPTIONS') return next();
    const now = Date.now();
    const clientKey = extractTrustedClientIp(req);

    const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
    const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

    if (redisUrl && redisToken) {
      const windowBucket = Math.floor(now / windowMs);
      const dist = await incrementDistributedCounter(
        redisUrl,
        redisToken,
        `railgrid:v1:rl:${clientKey}:${windowBucket}`,
        windowSec
      );
      if (dist) {
        const remaining = Math.max(0, maxRequests - dist.count);
        res.setHeader('X-RateLimit-Scope', 'distributed');
        res.setHeader('X-RateLimit-Limit', String(maxRequests));
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(now / 1000) + dist.ttlSec));
        if (dist.count > maxRequests) {
          res.setHeader('Retry-After', String(dist.ttlSec));
          return res.status(429).json({
            api_version: API_VERSION,
            error: {
              code: 'RATE_LIMIT_EXCEEDED',
              message: `Rate limit of ${maxRequests} requests per minute exceeded. Retry after ${dist.ttlSec}s.`,
              status: 429
            }
          });
        }
        return next();
      }
    }

    // Best-effort process-local fallback (per Node/serverless instance)
    if (now - lastPrune > windowMs * 2) {
      for (const [key, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(key);
      }
      lastPrune = now;
    }

    let bucket = buckets.get(clientKey);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(clientKey, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(0, maxRequests - bucket.count);
    res.setHeader('X-RateLimit-Scope', 'process-local');
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        api_version: API_VERSION,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: `Process-local rate limit of ${maxRequests} requests per minute exceeded. Retry after ${retryAfterSec}s.`,
          status: 429
        }
      });
    }
    return next();
  };
}

function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({
    api_version: API_VERSION,
    error: { code, message, status }
  });
}

function parsePagination(req: Request, defaultLimit = 50, maxLimit = 200) {
  const rawPage = req.query.page !== undefined ? Number(req.query.page) : 1;
  const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : defaultLimit;
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 ? Math.min(maxLimit, rawLimit) : defaultLimit;
  return { page, limit };
}

function paginate<T>(items: T[], page: number, limit: number) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const slice = items.slice((page - 1) * limit, page * limit);
  return {
    data: slice,
    pagination: {
      page,
      limit,
      total,
      total_pages: totalPages,
      has_next: page < totalPages,
      has_prev: page > 1
    }
  };
}

function loadJsonArtifact(relativePath: string): any | null {
  const abs = path.resolve(process.cwd(), relativePath);
  if (!fs.existsSync(abs)) return null;
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch {
    return null;
  }
}

export function createApiV1Router(deps: ApiV1Deps): Router {
  const router = express.Router();
  const rootDir = process.cwd();
  const DATASET_VERSION = resolveDatasetVersion();
  const aliasRegistryByCode = loadAliasRegistryByCode();

  const maxPerMin = Math.max(10, Number(process.env.API_V1_RATE_LIMIT) || 120);
  const rateLimitMiddleware = createRateLimiter(maxPerMin, 60_000);

  // Public open-data CORS, caching defaults, and API version headers
  router.use((req, res, next) => {
    res.setHeader('X-API-Version', API_VERSION);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'API v1 is strictly read-only. Only GET and HEAD are supported.');
    }
    return next();
  });

  router.use(rateLimitMiddleware);

  // Precompute zone & division counts once at boot
  const stationCountByZone: Record<string, number> = {};
  const stationCountByDivision: Record<string, number> = {};
  for (const s of deps.stations) {
    if (s.railway_zone_code) {
      stationCountByZone[s.railway_zone_code] = (stationCountByZone[s.railway_zone_code] || 0) + 1;
    }
    if (s.railway_division_name) {
      const divKey = `${s.railway_zone_code || ''}::${String(s.railway_division_name).toLowerCase()}`;
      stationCountByDivision[divKey] = (stationCountByDivision[divKey] || 0) + 1;
    }
  }
  const trainCountByZone: Record<string, number> = {};
  for (const t of deps.trains) {
    if (t.zone_code) {
      trainCountByZone[t.zone_code] = (trainCountByZone[t.zone_code] || 0) + 1;
    }
  }

  // 0. API v1 Root Discovery
  router.get('/', (_req, res) => {
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.json({
      api_version: API_VERSION,
      dataset_version: DATASET_VERSION,
      name: 'RailGrid India Open-Data REST API v1',
      repository: 'https://github.com/134shubhamyadav/railgrid-india',
      openapi_spec: '/api/v1/openapi.yaml',
      endpoints: {
        health: '/api/v1/health',
        stations: '/api/v1/stations',
        stations_search: '/api/v1/stations/search?q=Mumbai',
        station_detail: '/api/v1/stations/:code',
        trains: '/api/v1/trains',
        trains_search: '/api/v1/trains/search?q=Rajdhani',
        train_detail: '/api/v1/trains/:number',
        train_route: '/api/v1/trains/:number/route',
        zones: '/api/v1/zones',
        divisions: '/api/v1/divisions',
        routes: '/api/v1/routes?from=CSMT&to=NDLS',
        manifest: '/api/v1/manifest',
        quality: '/api/v1/quality',
        verification: '/api/v1/verification',
        changes: '/api/v1/changes?since=2026-12-01',
        reconciliation: '/api/v1/reconciliation?issue=missing_coords',
        topology: '/api/v1/topology',
        history: '/api/v1/history?kind=all',
        data_sources: '/api/v1/data-sources',
        dataset_download: '/api/v1/datasets/:artifactId'
      }
    });
  });

  // 0a. API v1 Health & Readiness
  router.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      api_version: API_VERSION,
      dataset_version: DATASET_VERSION,
      uptime_seconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      counts: {
        stations: deps.stations.length,
        trains: deps.trains.length,
        zones: deps.officialZones.length,
        divisions: deps.officialDivisions.length
      }
    });
  });

  // 1. GET /api/v1/stations
  router.get('/stations', (req, res) => {
    const { page, limit } = parsePagination(req, 50, 200);
    const zone = String(req.query.zone || '').trim().toUpperCase();
    const division = String(req.query.division || '').trim().toLowerCase();
    const state = String(req.query.state || '').trim().toLowerCase();
    const stationType = String(req.query.stationType || '').trim().toUpperCase();
    const geocoded = String(req.query.geocoded || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'code').trim().toLowerCase();

    if (geocoded && geocoded !== 'true' && geocoded !== 'false') {
      return sendError(res, 400, 'INVALID_PARAMETER', 'Query parameter "geocoded" must be "true" or "false".');
    }

    let list = deps.stations;
    if (zone) list = list.filter((s) => String(s.railway_zone_code || '').toUpperCase() === zone);
    if (division) list = list.filter((s) => String(s.railway_division_name || '').toLowerCase().includes(division));
    if (state) list = list.filter((s) => String(s.state || '').toLowerCase() === state);
    if (stationType) list = list.filter((s) => String(s.station_type || '').toUpperCase() === stationType);
    if (geocoded === 'true') list = list.filter((s) => s.latitude !== null && s.longitude !== null);
    if (geocoded === 'false') list = list.filter((s) => s.latitude === null || s.longitude === null);

    const sorted = [...list].sort((a, b) => {
      if (sort === 'name') return String(a.station_name).localeCompare(String(b.station_name));
      if (sort === 'trains') return (b.scheduled_train_count || 0) - (a.scheduled_train_count || 0);
      if (sort === 'zone') return String(a.railway_zone_code || 'ZZZ').localeCompare(String(b.railway_zone_code || 'ZZZ'));
      return String(a.station_code).localeCompare(String(b.station_code));
    });

    const paged = paginate(sorted, page, limit);
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      ...paged,
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 2. GET /api/v1/stations/search
  router.get('/stations/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q || q.length > 80) {
      return sendError(res, 400, 'INVALID_QUERY', 'Query parameter "q" is required and must be 1–80 characters.');
    }
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
    const aliasIndex = loadStationAliasIndex(rootDir);

    const matches = scoreAndFilterStations(deps.stations, q, {
      includeAddress: false,
      sortBy: 'trains',
      rootDir
    })
      .slice(0, limit)
      .map(({ station, matched_alias }) => {
        const altNames = aliasIndex.alternateNamesByCode.get(String(station.station_code).toUpperCase());
        return {
          ...station,
          ...(matched_alias ? { matched_alias } : {}),
          ...(altNames && altNames.length ? { alternate_names: altNames } : {})
        };
      });

    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    return res.json({
      api_version: API_VERSION,
      query: q,
      count: matches.length,
      data: matches,
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 3. GET /api/v1/stations/:code
  router.get('/stations/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,12}$/.test(code)) {
      return sendError(res, 400, 'INVALID_STATION_CODE', `Station code "${code}" contains invalid characters.`);
    }
    const st = deps.stationByCode.get(code);
    if (!st) {
      return sendError(res, 404, 'STATION_NOT_FOUND', `Station "${code}" does not exist in RailGrid India.`);
    }

    const aliases = deps.expandStationAliases(code);
    const seen = new Set<string>();
    const haltingTrains: any[] = [];
    for (const al of aliases) {
      for (const entry of deps.trainsAtStation.get(al) || []) {
        if (seen.has(entry.train_number)) continue;
        seen.add(entry.train_number);
        const tr = deps.trainByNumber.get(entry.train_number);
        const stop = deps.routesByTrain[entry.train_number]?.[entry.stopIndex];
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
          halt_minutes: stop.halt
        });
      }
    }
    haltingTrains.sort((a, b) => (a.departure || a.arrival || '99:99').localeCompare(b.departure || b.arrival || '99:99'));

    const connected = (deps.sectionsByStation.get(code) || [])
      .map((e) => ({
        neighbor_code: e.neighbor,
        neighbor_name: deps.stationByCode.get(e.neighbor)?.station_name || e.neighbor,
        combined_trains: e.combined_trains,
        physical_track_verified: false
      }))
      .sort((a, b) => b.combined_trains - a.combined_trains)
      .slice(0, 30);

    const rename = deps.verifiedRenamings.find((r) => r.old_code === code || r.new_code === code) || null;
    const aliasInfo = loadStationAliasIndex(rootDir).byCode.get(code) || aliasRegistryByCode.get(code) || null;
    const alternateNames = loadStationAliasIndex(rootDir).alternateNamesByCode.get(code) || [];

    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      data: {
        ...st,
        passenger_boarding_eligible: deps.isPassengerBoardingStation(code),
        code_aliases: aliases,
        alternate_names: alternateNames,
        alias_info: aliasInfo,
        rename_history: rename,
        halting_train_count: haltingTrains.length,
        halting_trains_sample: haltingTrains.slice(0, 100),
        connected_network_links: connected
      },
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 4. GET /api/v1/trains
  router.get('/trains', (req, res) => {
    const { page, limit } = parsePagination(req, 50, 200);
    const type = String(req.query.type || '').trim().toUpperCase();
    const zone = String(req.query.zone || '').trim().toUpperCase();
    const status = String(req.query.status || '').trim().toUpperCase();
    const serviceType = String(req.query.serviceType || '').trim().toUpperCase();
    const rawDay = String(req.query.day || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'number').trim().toLowerCase();

    let list = deps.trains;
    if (type) list = list.filter((t) => String(t.train_type || '').toUpperCase() === type);
    if (zone) list = list.filter((t) => String(t.zone_code || '').toUpperCase() === zone);
    if (status && status !== 'ALL') list = list.filter((t) => String(t.train_status || '').toUpperCase() === status);
    if (serviceType) list = list.filter((t) => String(t.service_type || '').toUpperCase() === serviceType);
    if (rawDay) {
      const targetDay = DAY_SHORT_TO_FULL[rawDay];
      if (!targetDay) {
        return sendError(
          res,
          400,
          'INVALID_DAY',
          'Query parameter "day" must be one of Mon, Tue, Wed, Thu, Fri, Sat, Sun (or full weekday name).'
        );
      }
      list = list.filter((t) => Array.isArray(t.operating_days) && t.operating_days.includes(targetDay));
    }

    const sorted = [...list].sort((a, b) => {
      if (sort === 'name') return String(a.train_name).localeCompare(String(b.train_name));
      if (sort === 'distance') return (b.total_distance_km || 0) - (a.total_distance_km || 0);
      if (sort === 'stops') return (b.stop_count || 0) - (a.stop_count || 0);
      return String(a.train_number).localeCompare(String(b.train_number));
    });

    const paged = paginate(sorted, page, limit);
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      ...paged,
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 5. GET /api/v1/trains/search
  router.get('/trains/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q || q.length > 80) {
      return sendError(res, 400, 'INVALID_QUERY', 'Query parameter "q" is required and must be 1–80 characters.');
    }
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
    const qLower = q.toLowerCase();

    const matches = deps.trains
      .filter(
        (t) =>
          String(t.train_number).toLowerCase().includes(qLower) ||
          String(t.train_name).toLowerCase().includes(qLower) ||
          String(t.origin_code).toLowerCase() === qLower ||
          String(t.destination_code).toLowerCase() === qLower ||
          String(t.origin_name).toLowerCase().includes(qLower) ||
          String(t.destination_name).toLowerCase().includes(qLower)
      )
      .sort((a, b) => {
        const aExact = String(a.train_number).toLowerCase() === qLower ? 2 : a.train_status === 'ACTIVE' ? 1 : 0;
        const bExact = String(b.train_number).toLowerCase() === qLower ? 2 : b.train_status === 'ACTIVE' ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return String(a.train_number).localeCompare(String(b.train_number));
      })
      .slice(0, limit);

    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    return res.json({
      api_version: API_VERSION,
      query: q,
      count: matches.length,
      data: matches,
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 6. GET /api/v1/trains/:number
  router.get('/trains/:number', (req, res) => {
    const tNum = String(req.params.number || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{2,10}$/.test(tNum)) {
      return sendError(res, 400, 'INVALID_TRAIN_NUMBER', `Train number "${tNum}" is not a valid format.`);
    }
    const tr = deps.trainByNumber.get(tNum);
    if (!tr) {
      return sendError(res, 404, 'TRAIN_NOT_FOUND', `Train "${tNum}" does not exist in RailGrid India.`);
    }

    const stops = deps.routesByTrain[tNum] || [];
    const fares = deps.faresByTrain.get(tNum) || [];

    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      data: {
        ...tr,
        scheduled_stop_count: stops.length,
        route_endpoint: `/api/v1/trains/${tNum}/route`,
        fares
      },
      meta: {
        dataset_version: DATASET_VERSION,
        fare_disclaimer:
          'Fare records are informational (ESTIMATED_FARE via IRCA telescopic model or APPROXIMATE_FARE) and are NOT guaranteed live IRCTC ticket prices.'
      }
    });
  });

  // 7. GET /api/v1/trains/:number/route
  router.get('/trains/:number/route', (req, res) => {
    const tNum = String(req.params.number || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{2,10}$/.test(tNum)) {
      return sendError(res, 400, 'INVALID_TRAIN_NUMBER', `Train number "${tNum}" is not a valid format.`);
    }
    const tr = deps.trainByNumber.get(tNum);
    if (!tr) {
      return sendError(res, 404, 'TRAIN_NOT_FOUND', `Train "${tNum}" does not exist in RailGrid India.`);
    }

    const stops = (deps.routesByTrain[tNum] || []).map((st, idx) => {
      const info = deps.stationByCode.get(String(st.code).toUpperCase());
      return {
        stop_sequence: st.seq ?? idx + 1,
        station_code: st.code,
        station_name: info?.station_name || st.name,
        arrival_time: st.arr ?? null,
        departure_time: st.dep ?? null,
        day_offset: st.day ?? null,
        departure_day_offset: st.dep_day ?? st.day ?? null,
        halt_minutes: st.halt ?? null,
        stop_type: st.type || (idx === 0 ? 'ORIGIN' : idx === (deps.routesByTrain[tNum]?.length || 1) - 1 ? 'DESTINATION' : 'SCHEDULED_HALT'),
        latitude: info?.latitude ?? null,
        longitude: info?.longitude ?? null,
        railway_zone_code: info?.railway_zone_code ?? null,
        state: info?.state ?? null
      };
    });

    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      data: {
        train_number: tr.train_number,
        train_name: tr.train_name,
        train_status: tr.train_status,
        schedule_completeness: tr.schedule_completeness,
        origin_code: tr.origin_code,
        destination_code: tr.destination_code,
        stop_count: stops.length,
        stops
      },
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 8. GET /api/v1/zones
  router.get('/zones', (_req, res) => {
    const data = deps.officialZones.map((z) => ({
      ...z,
      station_count: stationCountByZone[z.zone_code] || 0,
      train_count: trainCountByZone[z.zone_code] || 0,
      division_count: deps.officialDivisions.filter((d) => d.zone_code === z.zone_code).length
    }));
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      count: data.length,
      data,
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 9. GET /api/v1/divisions
  router.get('/divisions', (req, res) => {
    const zone = String(req.query.zone || '').trim().toUpperCase();
    let list = deps.officialDivisions;
    if (zone) {
      list = list.filter((d) => String(d.zone_code).toUpperCase() === zone);
    }
    const data = list.map((d) => ({
      ...d,
      station_count: stationCountByDivision[`${d.zone_code}::${String(d.division_name).toLowerCase()}`] || 0
    }));
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      count: data.length,
      data,
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 10. GET /api/v1/routes (Point-to-point direct trains OR paginated route catalog)
  router.get('/routes', (req, res) => {
    const from = String(req.query.from || '').trim().toUpperCase();
    const to = String(req.query.to || '').trim().toUpperCase();
    const status = String(req.query.status || 'ACTIVE').trim().toUpperCase();
    const rawDay = String(req.query.day || '').trim().toLowerCase();

    if ((from && !to) || (!from && to)) {
      return sendError(
        res,
        400,
        'INCOMPLETE_OD_QUERY',
        'Provide both "from" and "to" station codes for point-to-point route search, or omit both to browse the route catalog.'
      );
    }

    if (from && to) {
      if (!/^[A-Z0-9-]{1,12}$/.test(from) || !/^[A-Z0-9-]{1,12}$/.test(to)) {
        return sendError(res, 400, 'INVALID_STATION_CODE', 'Station codes must be 1–12 alphanumeric characters.');
      }
      const targetDay = rawDay ? DAY_SHORT_TO_FULL[rawDay] : null;
      if (rawDay && !targetDay) {
        return sendError(res, 400, 'INVALID_DAY', 'Query parameter "day" must be Mon..Sun (or full weekday name).');
      }

      const fromAliases = deps.expandStationAliases(from);
      const toAliases = deps.expandStationAliases(to);
      const candTrains = new Set<string>();
      for (const fa of fromAliases) {
        for (const entry of deps.trainsAtStation.get(fa) || []) {
          candTrains.add(entry.train_number);
        }
      }

      const results: any[] = [];
      for (const tNum of candTrains) {
        const tr = deps.trainByNumber.get(tNum);
        const stops = deps.routesByTrain[tNum];
        if (!tr || !stops) continue;
        if (status !== 'ALL' && String(tr.train_status).toUpperCase() !== status) continue;
        if (targetDay && (!Array.isArray(tr.operating_days) || !tr.operating_days.includes(targetDay))) continue;

        const idxFrom = stops.findIndex((s) => fromAliases.includes(String(s.code).toUpperCase()));
        if (idxFrom === -1) continue;
        const idxTo = stops.findIndex((s, i) => i > idxFrom && toAliases.includes(String(s.code).toUpperCase()));
        if (idxTo === -1) continue;

        const fromStop = stops[idxFrom];
        const toStop = stops[idxTo];
        results.push({
          train_number: tr.train_number,
          train_name: tr.train_name,
          train_type: tr.train_type,
          service_type: tr.service_type,
          train_status: tr.train_status,
          boarding_station: fromStop.code,
          alighting_station: toStop.code,
          departure_time: fromStop.dep || fromStop.arr || null,
          arrival_time: toStop.arr || toStop.dep || null,
          intermediate_halts: idxTo - idxFrom - 1,
          operating_days: tr.operating_days || [],
          classes: tr.classes || [],
          route_endpoint: `/api/v1/trains/${tr.train_number}/route`
        });
      }

      results.sort((a, b) => (a.departure_time || '99:99').localeCompare(b.departure_time || '99:99'));
      const fareSummary = deps.computeAverageFaresBetweenStations(from, to);

      res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
      return res.json({
        api_version: API_VERSION,
        query: { from, to, status, day: targetDay || null },
        count: results.length,
        data: results,
        average_fares: fareSummary,
        meta: { dataset_version: DATASET_VERSION }
      });
    }

    // Catalog browse mode
    const { page, limit } = parsePagination(req, 50, 200);
    const catalog = deps.trains.map((t) => ({
      train_number: t.train_number,
      train_name: t.train_name,
      train_status: t.train_status,
      origin_code: t.origin_code,
      destination_code: t.destination_code,
      stop_count: t.stop_count,
      total_distance_km: t.total_distance_km,
      schedule_completeness: t.schedule_completeness,
      route_endpoint: `/api/v1/trains/${t.train_number}/route`
    }));
    const paged = paginate(catalog, page, limit);
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      ...paged,
      meta: { dataset_version: DATASET_VERSION }
    });
  });

  // 11. GET /api/v1/manifest
  router.get('/manifest', (_req, res) => {
    const manifest = loadJsonArtifact('datasets/manifest.json');
    if (!manifest) {
      return sendError(res, 503, 'MANIFEST_UNAVAILABLE', 'Dataset manifest has not been generated yet.');
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({ api_version: API_VERSION, data: manifest });
  });

  // 12. GET /api/v1/quality
  router.get('/quality', (_req, res) => {
    const quality = loadJsonArtifact('datasets/quality-reports/dataset-quality.json');
    if (!quality) {
      return sendError(res, 503, 'QUALITY_REPORT_UNAVAILABLE', 'Quality report has not been generated yet.');
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({ api_version: API_VERSION, data: quality });
  });

  // 12b. GET /api/v1/verification (Independent cross-verification audit report)
  router.get('/verification', (_req, res) => {
    const verification = loadJsonArtifact('datasets/quality-reports/independent-verification.json');
    if (!verification) {
      return sendError(
        res,
        503,
        'VERIFICATION_REPORT_UNAVAILABLE',
        'Independent verification audit report has not been generated yet.'
      );
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({ api_version: API_VERSION, data: verification });
  });

  // 12c. GET /api/v1/changes (Incremental Change Intelligence feed)
  router.get('/changes', (req, res) => {
    const feed = loadJsonArtifact('datasets/quality-reports/changelog-feed.json');
    if (!feed || !Array.isArray(feed.events)) {
      return sendError(
        res,
        503,
        'CHANGES_FEED_UNAVAILABLE',
        'Change intelligence feed has not been generated yet. Run node scripts/build_railgrid_intelligence.mjs.'
      );
    }
    const since = String(req.query.since || '').trim();
    const category = String(req.query.category || '').trim().toUpperCase();
    const entityType = String(req.query.entityType || '').trim().toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const { page, limit } = parsePagination(req, 50, 200);

    if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
      return sendError(res, 400, 'INVALID_DATE', 'Query parameter "since" must use YYYY-MM-DD format.');
    }

    let events = feed.events as any[];
    if (since) events = events.filter((e) => String(e.detected_at || '') >= since);
    if (category) events = events.filter((e) => String(e.category || '').toUpperCase() === category);
    if (entityType) events = events.filter((e) => String(e.entity_type || '').toLowerCase() === entityType);
    if (q) {
      events = events.filter(
        (e) =>
          String(e.entity_id || '').toLowerCase().includes(q) ||
          String(e.rationale || '').toLowerCase().includes(q) ||
          String(e.new_value || '').toLowerCase().includes(q) ||
          String(e.previous_value || '').toLowerCase().includes(q)
      );
    }

    const paged = paginate(events, page, limit);
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      dataset_version: feed.dataset_version || DATASET_VERSION,
      snapshot_window: feed.snapshot_window || null,
      summary: feed.summary || null,
      filters: { since: since || null, category: category || null, entity_type: entityType || null, q: q || null },
      ...paged
    });
  });

  // 12d. GET /api/v1/reconciliation (Proposal-only station reconciliation queue)
  router.get('/reconciliation', (req, res) => {
    const report = loadJsonArtifact('datasets/quality-reports/station-reconciliation.json');
    if (!report || !Array.isArray(report.proposals)) {
      return sendError(
        res,
        503,
        'RECONCILIATION_UNAVAILABLE',
        'Station reconciliation report has not been generated yet. Run node scripts/build_railgrid_intelligence.mjs.'
      );
    }
    const issue = String(req.query.issue || '').trim().toLowerCase();
    const confidence = String(req.query.confidence || '').trim().toUpperCase();
    const zone = String(req.query.zone || '').trim().toUpperCase();
    const state = String(req.query.state || '').trim().toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const { page, limit } = parsePagination(req, 50, 200);

    const allowedIssues = new Set(['missing_coords', 'missing_zone', 'missing_division', 'missing_state', 'coord_outlier']);
    if (issue && !allowedIssues.has(issue)) {
      return sendError(
        res,
        400,
        'INVALID_ISSUE',
        'Query parameter "issue" must be one of missing_coords, missing_zone, missing_division, missing_state, coord_outlier.'
      );
    }

    let proposals = report.proposals as any[];
    if (issue) proposals = proposals.filter((p) => String(p.issue || '').toLowerCase() === issue);
    if (confidence) proposals = proposals.filter((p) => String(p.confidence || '').toUpperCase() === confidence);
    if (zone) proposals = proposals.filter((p) => String(p.evidence?.zone || '').toUpperCase() === zone);
    if (state) proposals = proposals.filter((p) => String(p.evidence?.state || '').toLowerCase() === state);
    if (q) {
      proposals = proposals.filter(
        (p) =>
          String(p.station_code || '').toLowerCase().includes(q) ||
          String(p.station_name || '').toLowerCase().includes(q)
      );
    }

    const paged = paginate(proposals, page, limit);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({
      api_version: API_VERSION,
      dataset_version: report.dataset_version || DATASET_VERSION,
      policy: report.policy || 'PROPOSAL_ONLY',
      summary: report.summary || null,
      ...paged
    });
  });

  // 12e. GET /api/v1/topology (Physical OSM track layer vs timetable link layer analysis)
  router.get('/topology', (_req, res) => {
    const topology = loadJsonArtifact('datasets/quality-reports/network-topology.json');
    if (!topology) {
      return sendError(
        res,
        503,
        'TOPOLOGY_UNAVAILABLE',
        'Network topology report has not been generated yet. Run node scripts/build_railgrid_intelligence.mjs.'
      );
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({ api_version: API_VERSION, data: topology });
  });

  // 12f. GET /api/v1/history (Historical trains + official station renamings explorer)
  router.get('/history', (req, res) => {
    const kind = String(req.query.kind || 'all').trim().toLowerCase();
    const zone = String(req.query.zone || '').trim().toUpperCase();
    const type = String(req.query.type || '').trim().toUpperCase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const { page, limit } = parsePagination(req, 50, 200);

    if (kind !== 'all' && kind !== 'trains' && kind !== 'renamings') {
      return sendError(res, 400, 'INVALID_KIND', 'Query parameter "kind" must be "all", "trains", or "renamings".');
    }

    let historicalTrains = deps.trains.filter((t) => String(t.train_status || '').toUpperCase() === 'HISTORICAL');
    const byZone: Record<string, number> = {};
    const byType: Record<string, number> = {};
    for (const t of historicalTrains) {
      const z = t.zone_code || 'UNKNOWN';
      const tp = t.train_type || 'UNKNOWN';
      byZone[z] = (byZone[z] || 0) + 1;
      byType[tp] = (byType[tp] || 0) + 1;
    }

    if (zone) historicalTrains = historicalTrains.filter((t) => String(t.zone_code || '').toUpperCase() === zone);
    if (type) historicalTrains = historicalTrains.filter((t) => String(t.train_type || '').toUpperCase() === type);
    if (q) {
      historicalTrains = historicalTrains.filter(
        (t) =>
          String(t.train_number || '').toLowerCase().includes(q) ||
          String(t.train_name || '').toLowerCase().includes(q) ||
          String(t.origin_code || '').toLowerCase().includes(q) ||
          String(t.destination_code || '').toLowerCase().includes(q)
      );
    }

    let renamings = deps.verifiedRenamings || [];
    if (q) {
      renamings = renamings.filter(
        (r) =>
          String(r.old_code || '').toLowerCase().includes(q) ||
          String(r.new_code || '').toLowerCase().includes(q) ||
          String(r.old_name || '').toLowerCase().includes(q) ||
          String(r.new_name || '').toLowerCase().includes(q)
      );
    }

    const totalHistoricalAll = deps.trains.filter((t) => String(t.train_status || '').toUpperCase() === 'HISTORICAL').length;
    const summary = {
      historical_trains_total: totalHistoricalAll,
      station_renamings_total: (deps.verifiedRenamings || []).length,
      by_zone: byZone,
      by_type: byType
    };

    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    if (kind === 'renamings') {
      return res.json({
        api_version: API_VERSION,
        dataset_version: DATASET_VERSION,
        kind,
        summary,
        ...paginate(renamings, page, limit)
      });
    }

    const pagedTrains = paginate(
      historicalTrains.map((t) => ({
        train_number: t.train_number,
        train_name: t.train_name,
        train_type: t.train_type,
        service_type: t.service_type,
        train_status: t.train_status,
        zone_code: t.zone_code ?? null,
        origin_code: t.origin_code,
        destination_code: t.destination_code,
        stop_count: t.stop_count ?? 0,
        total_distance_km: t.total_distance_km ?? null,
        validity_status: t.validity_status ?? null,
        route_endpoint: `/api/v1/trains/${t.train_number}/route`
      })),
      page,
      limit
    );

    return res.json({
      api_version: API_VERSION,
      dataset_version: DATASET_VERSION,
      kind,
      summary,
      ...(kind === 'trains' ? pagedTrains : { ...pagedTrains, station_renamings: renamings })
    });
  });

  // 13. GET /api/v1/data-sources
  router.get('/data-sources', (_req, res) => {
    const sources = loadJsonArtifact('datasets/data-sources.json');
    if (!sources) {
      return sendError(res, 503, 'SOURCES_UNAVAILABLE', 'Data sources registry has not been generated yet.');
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.json({ api_version: API_VERSION, data: sources });
  });

  // 14. GET /api/v1/openapi.yaml
  router.get('/openapi.yaml', (_req, res) => {
    const specPath = path.resolve(rootDir, 'docs', 'openapi.yaml');
    if (!fs.existsSync(specPath)) {
      return sendError(res, 404, 'OPENAPI_NOT_FOUND', 'OpenAPI 3.1 specification not found.');
    }
    res.setHeader('Content-Type', 'application/yaml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.send(fs.readFileSync(specPath, 'utf8'));
  });

  // 15. GET /api/v1/datasets/:artifactId (Strict manifest allowlist — zero path traversal)
  router.get('/datasets/:artifactId', (req, res) => {
    const artifactId = String(req.params.artifactId || '').trim();
    const manifest = loadJsonArtifact('datasets/manifest.json');
    if (!manifest || !Array.isArray(manifest.artifacts)) {
      return sendError(res, 503, 'MANIFEST_UNAVAILABLE', 'Dataset manifest is not available.');
    }
    const norm = (v: string) => v.toLowerCase().replace(/-/g, '_');
    const entry = manifest.artifacts.find((a: any) => a.id === artifactId || norm(String(a.id)) === norm(artifactId));
    if (!entry) {
      return sendError(
        res,
        404,
        'ARTIFACT_NOT_FOUND',
        `Unknown dataset artifact "${artifactId}". See /api/v1/manifest for valid artifact IDs.`
      );
    }

    const absTarget = path.resolve(rootDir, entry.path);
    const allowedBases = [path.resolve(rootDir, 'datasets'), path.resolve(rootDir, 'data', 'processed')];
    if (!allowedBases.some((base) => absTarget.startsWith(base + path.sep))) {
      return sendError(res, 403, 'FORBIDDEN_PATH', 'Resolved artifact path is outside allowed dataset directories.');
    }
    if (!fs.existsSync(absTarget)) {
      return sendError(res, 404, 'FILE_MISSING', `Artifact file for "${artifactId}" is not present on disk.`);
    }

    const filename = path.basename(absTarget);
    res.setHeader('X-Content-SHA256', entry.sha256);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    if (filename.endsWith('.csv')) res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    else if (filename.endsWith('.geojson')) res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    else if (filename.endsWith('.gz')) res.setHeader('Content-Type', 'application/gzip');
    else res.setHeader('Content-Type', 'application/json; charset=utf-8');

    return res.sendFile(absTarget);
  });

  // Catch-all 404 for unknown /api/v1/* paths
  router.use((req, res) => {
    return sendError(res, 404, 'ENDPOINT_NOT_FOUND', `Unknown API v1 endpoint: ${req.path}`);
  });

  return router;
}
