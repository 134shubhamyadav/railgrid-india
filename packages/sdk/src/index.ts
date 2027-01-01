export interface RailGridClientOptions {
  /** Base URL of a RailGrid India deployment. Defaults to https://railgridindia.vercel.app */
  baseUrl?: string;
  /** Optional custom fetch implementation (defaults to globalThis.fetch). */
  fetchImpl?: typeof fetch;
  /** Request timeout in milliseconds. Defaults to 15000. */
  timeoutMs?: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface ApiEnvelope<T> {
  api_version: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface PaginatedEnvelope<T> extends ApiEnvelope<T[]> {
  pagination: PaginationMeta;
}

export interface SearchEnvelope<T> {
  api_version: string;
  query: string;
  count: number;
  data: T[];
  meta?: Record<string, unknown>;
}

export interface StationSummary {
  station_code: string;
  station_name: string;
  latitude: number | null;
  longitude: number | null;
  state: string | null;
  railway_zone_code: string | null;
  railway_division_name: string | null;
  station_type: string;
  scheduled_train_count: number;
}

export interface TrainSummary {
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  train_status: string;
  origin_code: string;
  destination_code: string;
  zone_code: string | null;
  stop_count: number;
  total_distance_km: number | null;
  operating_days: string[];
  classes: string[];
}

export interface TrainRouteStop {
  stop_sequence: number;
  station_code: string;
  station_name: string;
  arrival_time: string | null;
  departure_time: string | null;
  day_offset: number | null;
  departure_day_offset: number | null;
  halt_minutes: number | null;
  stop_type: string;
  latitude: number | null;
  longitude: number | null;
  railway_zone_code: string | null;
  state: string | null;
}

export interface RailGridErrorBody {
  code: string;
  message: string;
  status: number;
}

export class RailGridApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(err: RailGridErrorBody) {
    super(err.message);
    this.name = 'RailGridApiError';
    this.status = err.status;
    this.code = err.code;
  }
}

export class RailGridClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: RailGridClientOptions = {}) {
    this.baseUrl = (options.baseUrl || 'https://railgridindia.vercel.app').replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('RailGridClient requires Node.js 18+ or a custom fetchImpl.');
    }
  }

  private async request<T>(endpoint: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
    const url = new URL(`${this.baseUrl}${endpoint}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      const json = (await response.json()) as {
        error?: { code?: string; message?: string; status?: number };
      };
      if (!response.ok) {
        throw new RailGridApiError(
          json?.error
            ? {
                code: json.error.code || 'HTTP_ERROR',
                message: json.error.message || `Request failed with HTTP ${response.status}`,
                status: json.error.status ?? response.status
              }
            : {
                code: 'HTTP_ERROR',
                message: `Request failed with HTTP ${response.status}`,
                status: response.status
              }
        );
      }
      return json as T;
    } finally {
      clearTimeout(timer);
    }
  }

  listStations(params?: {
    page?: number;
    limit?: number;
    zone?: string;
    division?: string;
    state?: string;
    stationType?: string;
    geocoded?: boolean;
    sort?: 'code' | 'name' | 'trains' | 'zone';
  }) {
    return this.request<PaginatedEnvelope<StationSummary>>('/api/v1/stations', params);
  }

  searchStations(q: string, limit = 20) {
    return this.request<SearchEnvelope<StationSummary>>('/api/v1/stations/search', { q, limit });
  }

  getStation(code: string) {
    return this.request<ApiEnvelope<StationSummary & Record<string, unknown>>>(
      `/api/v1/stations/${encodeURIComponent(code.trim().toUpperCase())}`
    );
  }

  listTrains(params?: {
    page?: number;
    limit?: number;
    type?: string;
    zone?: string;
    status?: 'ACTIVE' | 'HISTORICAL' | 'ARCHIVED' | 'ALL';
    serviceType?: string;
    day?: string;
    sort?: 'number' | 'name' | 'distance' | 'stops';
  }) {
    return this.request<PaginatedEnvelope<TrainSummary>>('/api/v1/trains', params);
  }

  searchTrains(q: string, limit = 20) {
    return this.request<SearchEnvelope<TrainSummary>>('/api/v1/trains/search', { q, limit });
  }

  getTrain(trainNumber: string) {
    return this.request<ApiEnvelope<TrainSummary & Record<string, unknown>>>(
      `/api/v1/trains/${encodeURIComponent(trainNumber.trim().toUpperCase())}`
    );
  }

  getTrainRoute(trainNumber: string) {
    return this.request<
      ApiEnvelope<{
        train_number: string;
        train_name: string;
        stop_count: number;
        stops: TrainRouteStop[];
      }>
    >(`/api/v1/trains/${encodeURIComponent(trainNumber.trim().toUpperCase())}/route`);
  }

  listZones() {
    return this.request<ApiEnvelope<Array<Record<string, unknown>>> & { count: number }>('/api/v1/zones');
  }

  listDivisions(zone?: string) {
    return this.request<ApiEnvelope<Array<Record<string, unknown>>> & { count: number }>('/api/v1/divisions', { zone });
  }

  findRoutes(params: { from: string; to: string; day?: string; status?: 'ACTIVE' | 'ARCHIVED' | 'ALL' }) {
    return this.request<
      ApiEnvelope<Array<Record<string, unknown>>> & {
        count: number;
        query: Record<string, unknown>;
        average_fares: Record<string, unknown>;
      }
    >('/api/v1/routes', params);
  }

  getManifest() {
    return this.request<ApiEnvelope<Record<string, unknown>>>('/api/v1/manifest');
  }

  getQualityReport() {
    return this.request<ApiEnvelope<Record<string, unknown>>>('/api/v1/quality');
  }

  getDataSources() {
    return this.request<ApiEnvelope<Record<string, unknown>>>('/api/v1/data-sources');
  }

  getChanges(params?: {
    since?: string;
    category?: string;
    entityType?: 'station' | 'train' | 'route' | 'osm_track';
    q?: string;
    page?: number;
    limit?: number;
  }) {
    return this.request<PaginatedEnvelope<Record<string, unknown>> & { summary?: Record<string, unknown> }>(
      '/api/v1/changes',
      params
    );
  }

  getReconciliation(params?: {
    issue?: 'missing_coords' | 'missing_zone' | 'missing_division' | 'missing_state' | 'coord_outlier';
    confidence?: string;
    zone?: string;
    state?: string;
    q?: string;
    page?: number;
    limit?: number;
  }) {
    return this.request<
      PaginatedEnvelope<Record<string, unknown>> & { policy?: string; summary?: Record<string, unknown> }
    >('/api/v1/reconciliation', params);
  }

  getTopology() {
    return this.request<ApiEnvelope<Record<string, unknown>>>('/api/v1/topology');
  }

  getHistory(params?: {
    kind?: 'all' | 'trains' | 'renamings';
    zone?: string;
    type?: string;
    q?: string;
    page?: number;
    limit?: number;
  }) {
    return this.request<
      PaginatedEnvelope<Record<string, unknown>> & {
        kind: string;
        summary: Record<string, unknown>;
        station_renamings?: Array<Record<string, unknown>>;
      }
    >('/api/v1/history', params);
  }

  getDatasetDownloadUrl(artifactId: string): string {
    return `${this.baseUrl}/api/v1/datasets/${encodeURIComponent(artifactId)}`;
  }
}
