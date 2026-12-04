import React, { useEffect, useState, useCallback } from 'react';
import { Search, Crosshair, ChevronLeft, ChevronRight, X, ArrowUpRight } from 'lucide-react';
import { IndiaRailCanvasMap } from './IndiaRailCanvasMap';
import type { GeoPointTuple, OverviewResponse, StationRecord } from '../types/railway';

interface StationsExplorerViewProps {
  overview: OverviewResponse;
  geoPoints: GeoPointTuple[];
  initialStationCode?: string | null;
  onInspectTrain: (trainNumber: string) => void;
}

interface StationDossier {
  station: StationRecord;
  passenger_boarding_eligible?: boolean;
  rename_history: any;
  halting_train_count: number;
  halting_trains: Array<{
    train_number: string;
    train_name: string;
    train_type: string;
    train_status: string;
    origin_code: string;
    destination_code: string;
    arrival: string | null;
    departure: string | null;
    day_offset: number;
    halt_duration_minutes: number | null;
    stop_type: string;
    verification_status: string;
  }>;
  passing_train_count?: number;
  passing_trains?: Array<{
    train_number: string;
    train_name: string;
    train_type: string;
    train_status: string;
    origin_code: string;
    destination_code: string;
    passing_time: string | null;
    day_offset: number | null;
    status: string;
    boarding_allowed: boolean;
    verification_status: string;
  }>;
  connected_sections: Array<{
    neighbor_code: string;
    neighbor_name: string;
    neighbor_zone: string | null;
    combined_trains: number;
    sample_trains: string[];
  }>;
}

export const StationsExplorerView: React.FC<StationsExplorerViewProps> = ({
  overview,
  geoPoints,
  initialStationCode,
  onInspectTrain
}) => {
  const [query, setQuery] = useState('');
  const [zone, setZone] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [coordStatus, setCoordStatus] = useState('');
  const [stationType, setStationType] = useState('');
  const [sortBy, setSortBy] = useState<'trains' | 'name' | 'code'>('trains');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{ total: number; totalPages: number; items: StationRecord[] }>({
    total: 0,
    totalPages: 1,
    items: []
  });

  // Map & Proximity Search state
  const [highlightAnomalies, setHighlightAnomalies] = useState(false);
  const [proximityMode, setProximityMode] = useState(false);
  const [proxLat, setProxLat] = useState('28.6428');
  const [proxLng, setProxLng] = useState('77.2191');
  const [proxRadius, setProxRadius] = useState('30');
  const [proxResults, setProxResults] = useState<StationRecord[] | null>(null);
  const [proxLoading, setProxLoading] = useState(false);

  // Selected station dossier
  const [selectedCode, setSelectedCode] = useState<string | null>(initialStationCode || null);
  const [dossier, setDossier] = useState<StationDossier | null>(null);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierTrainTab, setDossierTrainTab] = useState<'halting' | 'passing'>('halting');

  useEffect(() => {
    if (initialStationCode) {
      setSelectedCode(initialStationCode);
    }
  }, [initialStationCode]);

  const fetchStations = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '40',
        sortBy
      });
      if (query.trim()) params.set('q', query.trim());
      if (zone) params.set('zone', zone);
      if (stateFilter) params.set('state', stateFilter);
      if (coordStatus) params.set('coordStatus', coordStatus);
      if (stationType) params.set('stationType', stationType);
      const res = await fetch(`/api/stations?${params.toString()}`);
      const json = await res.json();
      setData({ total: json.total || 0, totalPages: json.totalPages || 1, items: json.items || [] });
    } catch (e) {
      console.error('Failed to fetch stations', e);
    } finally {
      setLoading(false);
    }
  }, [page, query, zone, stateFilter, coordStatus, stationType, sortBy]);

  useEffect(() => {
    const timer = setTimeout(fetchStations, 160);
    return () => clearTimeout(timer);
  }, [fetchStations]);

  useEffect(() => {
    if (!selectedCode) {
      setDossier(null);
      return;
    }
    let cancelled = false;
    setDossierLoading(true);
    fetch(`/api/stations/${encodeURIComponent(selectedCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled) setDossier(json);
      })
      .finally(() => {
        if (!cancelled) setDossierLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCode]);

  const runProximitySearch = async (latStr: string, lngStr: string, radStr: string) => {
    setProxLoading(true);
    try {
      const res = await fetch(
        `/api/stations/nearby?lat=${encodeURIComponent(latStr)}&lng=${encodeURIComponent(lngStr)}&radiusKm=${encodeURIComponent(radStr)}`
      );
      const json = await res.json();
      setProxResults(json.items || []);
    } catch (e) {
      console.error(e);
    } finally {
      setProxLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Stations Master & WGS84 Geospatial Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect all {overview.quality_report.stations.normalized_count.toLocaleString()} normalized railway stations,
            coordinate precision flags, zone jurisdictions, halting trains, and Haversine proximity clusters.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHighlightAnomalies((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              highlightAnomalies
                ? 'bg-red-50 border-red-300 text-red-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {highlightAnomalies ? 'Showing Coordinate Anomalies (11)' : 'Highlight Coordinate Anomalies'}
          </button>
          <button
            type="button"
            onClick={() => {
              setProximityMode((v) => !v);
              if (!proximityMode && !proxResults) {
                runProximitySearch(proxLat, proxLng, proxRadius);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              proximityMode
                ? 'bg-blue-50 border-blue-300 text-blue-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Nearby Radius Search
          </button>
        </div>
      </div>

      {/* Geospatial Map + Optional Proximity Panel */}
      <div className={`grid grid-cols-1 ${proximityMode ? 'xl:grid-cols-12' : ''} gap-5`}>
        <div className={proximityMode ? 'xl:col-span-8' : ''}>
          <IndiaRailCanvasMap
            points={geoPoints}
            selectedZone={zone}
            selectedState={stateFilter}
            highlightAnomalies={highlightAnomalies}
            selectedStationCode={selectedCode}
            proximityCenter={
              proximityMode && !Number.isNaN(Number(proxLat)) && !Number.isNaN(Number(proxLng))
                ? { lat: Number(proxLat), lng: Number(proxLng), radiusKm: Number(proxRadius) || 30 }
                : null
            }
            onSelectStation={(code) => setSelectedCode(code)}
            onMapClickCoordinate={(lat, lng) => {
              if (proximityMode) {
                setProxLat(String(lat));
                setProxLng(String(lng));
                runProximitySearch(String(lat), String(lng), proxRadius);
              }
            }}
            height={420}
          />
        </div>

        {proximityMode && (
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-4 flex flex-col h-[420px]">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">WGS84 Proximity Search</h2>
              <span className="text-[11px] font-mono text-slate-500">Geodesic km</span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Latitude</label>
                <input
                  type="text"
                  value={proxLat}
                  onChange={(e) => setProxLat(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Longitude</label>
                <input
                  type="text"
                  value={proxLng}
                  onChange={(e) => setProxLng(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Radius (km)</label>
                <input
                  type="number"
                  min={1}
                  max={250}
                  value={proxRadius}
                  onChange={(e) => setProxRadius(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">Click map or run search</span>
              <button
                type="button"
                onClick={() => runProximitySearch(proxLat, proxLng, proxRadius)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {proxLoading ? 'Searching...' : 'Find Nearby'}
              </button>
            </div>
            <div className="mt-3 flex-1 overflow-y-auto border-t border-slate-100 pt-2 divide-y divide-slate-100">
              {proxResults && proxResults.length === 0 && (
                <div className="text-xs text-slate-500 py-6 text-center">No geocoded stations within radius.</div>
              )}
              {proxResults?.map((st) => (
                <button
                  key={st.station_code}
                  type="button"
                  onClick={() => setSelectedCode(st.station_code)}
                  className="w-full text-left py-2 px-1.5 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-blue-700 mr-1.5">{st.station_code}</span>
                    <span className="text-slate-800 truncate">{st.station_name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">
                    {st.geodesic_distance_km} km
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar for Station Master Data Grid */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search station code (NDLS, MMCT, HWH, DDU), name, or state..."
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </div>

        <select
          value={zone}
          onChange={(e) => {
            setZone(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-blue-600"
        >
          <option value="">All Zones</option>
          {overview.zones.map((z) => (
            <option key={z.zone_code} value={z.zone_code}>
              {z.zone_code} — {z.zone_name}
            </option>
          ))}
        </select>

        <select
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-blue-600"
        >
          <option value="">All States</option>
          {overview.states.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          value={coordStatus}
          onChange={(e) => {
            setCoordStatus(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-blue-600"
        >
          <option value="">All Coord States</option>
          <option value="VALID_INDIA_WGS84">Valid India WGS84</option>
          <option value="MISSING">Missing Coordinates</option>
          <option value="DUPLICATE_COORDINATE_FLAGGED">Duplicate Coord Flagged</option>
        </select>

        <select
          value={stationType}
          onChange={(e) => {
            setStationType(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-blue-600"
        >
          <option value="">All Types</option>
          <option value="MAINLINE_STATION">Mainline</option>
          <option value="JUNCTION">Junction</option>
          <option value="TERMINAL">Terminal</option>
          <option value="HALT">Halt</option>
          <option value="OPERATIONAL_CABIN">Operational Cabin</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-blue-600"
        >
          <option value="trains">Sort: Train Volume</option>
          <option value="code">Sort: Code A–Z</option>
          <option value="name">Sort: Name A–Z</option>
        </select>
      </div>

      {/* Main Grid + Station Dossier Split */}
      <div className={`grid grid-cols-1 ${selectedCode ? 'xl:grid-cols-12' : ''} gap-5 items-start`}>
        <div className={`${selectedCode ? 'xl:col-span-7' : ''} bg-white border border-slate-200 rounded-lg overflow-hidden`}>
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              {loading ? 'Querying station master...' : `${data.total.toLocaleString()} stations matched`}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums">
                Page {page} / {Math.max(1, data.totalPages)}
              </span>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1 border border-slate-200 rounded disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className="p-1 border border-slate-200 rounded disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                  <th className="py-2.5 px-3.5">Code</th>
                  <th className="py-2.5 px-3.5">Station Name & Type</th>
                  <th className="py-2.5 px-3.5">Zone / State</th>
                  <th className="py-2.5 px-3.5">WGS84 Coordinates</th>
                  <th className="py-2.5 px-3.5 text-right">Halts / Pass</th>
                  <th className="py-2.5 px-3.5">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((st) => {
                  const isSel = selectedCode === st.station_code;
                  const coordWarn = st.coordinate_status !== 'VALID_INDIA_WGS84';
                  return (
                    <tr
                      key={st.station_code}
                      onClick={() => {
                        setSelectedCode(st.station_code);
                        setDossierTrainTab('halting');
                      }}
                      className={`cursor-pointer transition-colors ${isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className="py-2.5 px-3.5 font-mono font-semibold text-blue-700 whitespace-nowrap">
                        {st.station_code}
                        {st.successor_code && (
                          <span className="ml-1 text-[10px] text-amber-700 font-normal">→{st.successor_code}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="font-medium text-slate-900">{st.station_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {st.station_type.replace(/_/g, ' ')} · {st.station_status}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600">
                        <span className="font-mono text-slate-800">{st.railway_zone_code || '—'}</span>
                        <span className="text-slate-300 mx-1">/</span>
                        <span>{st.state || 'Unmapped'}</span>
                      </td>
                      <td className={`py-2.5 px-3.5 font-mono tabular-nums ${coordWarn ? 'text-amber-700' : 'text-slate-600'}`}>
                        {st.latitude !== null && st.longitude !== null
                          ? `${st.latitude.toFixed(4)}, ${st.longitude.toFixed(4)}`
                          : 'Unavailable'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-slate-900 font-medium">{st.scheduled_train_count.toLocaleString()}</span>
                        <span className="text-slate-300 mx-1">/</span>
                        <span className="text-slate-500">{(st.passing_train_count ?? 0).toLocaleString()}</span>
                      </td>
                      <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-500">
                        {st.verification_status}
                      </td>
                    </tr>
                  );
                })}
                {!loading && data.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No stations match your active filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Station Master Dossier Panel */}
        {selectedCode && (
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="font-mono text-xs text-blue-700 font-semibold">
                  {selectedCode} · {dossier?.station.station_id || 'Loading...'}
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {dossier?.station.station_name || selectedCode}
                </h2>
                {dossier && (
                  <div className="mt-1 text-xs text-slate-500">
                    Zone {dossier.station.railway_zone_code || 'Unmapped'} · {dossier.station.state || 'State unmapped'} ·{' '}
                    {dossier.station.verification_status}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedCode(null)}
                aria-label="Close station dossier"
                className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dossierLoading && <div className="text-xs text-slate-500 py-8 text-center">Loading station dossier...</div>}

            {dossier && !dossierLoading && (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 bg-slate-50 rounded border border-slate-100">
                    <div className="text-slate-500">WGS84 Coordinates</div>
                    <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                      {dossier.station.latitude !== null
                        ? `${dossier.station.latitude.toFixed(6)}, ${dossier.station.longitude?.toFixed(6)}`
                        : 'Missing in source'}
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded border border-slate-100">
                    <div className="text-slate-500">Coordinate Quality</div>
                    <div className="font-mono text-slate-900 mt-0.5">{dossier.station.coordinate_status}</div>
                  </div>
                </div>

                {dossier.station.remarks && (
                  <div className="text-xs text-amber-800 bg-amber-50/70 border border-amber-200 rounded-md p-2.5">
                    {dossier.station.remarks}
                  </div>
                )}

                {/* Connected Railway Graph Sections */}
                <div>
                  <div className="text-xs font-semibold text-slate-800 mb-2">
                    Timetable-Reconstructed Connectivity Sections ({dossier.connected_sections.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
                    {dossier.connected_sections.slice(0, 15).map((sec) => (
                      <button
                        key={sec.neighbor_code}
                        type="button"
                        onClick={() => setSelectedCode(sec.neighbor_code)}
                        className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-900 mr-1.5">{sec.neighbor_code}</span>
                          <span className="text-slate-600">{sec.neighbor_name}</span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-500">
                          {sec.combined_trains} trains
                        </span>
                      </button>
                    ))}
                    {dossier.connected_sections.length === 0 && (
                      <div className="p-3 text-xs text-slate-500">No timetable-reconstructed adjacent edges.</div>
                    )}
                  </div>
                </div>

                {dossier.passenger_boarding_eligible === false && (
                  <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-md p-2.5">
                    <strong>Non-Passenger Node:</strong> Operational cabin or freight/goods yard. Passenger boarding,
                    alighting, and interchange are disabled for this node.
                  </div>
                )}

                {/* Separated Scheduled Halting vs Passing-Through Trains */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
                    <button
                      type="button"
                      onClick={() => setDossierTrainTab('halting')}
                      className={`flex-1 px-2.5 py-1.5 rounded font-medium transition-colors whitespace-nowrap ${
                        dossierTrainTab === 'halting' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Scheduled Halts ({dossier.halting_train_count.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDossierTrainTab('passing')}
                      className={`flex-1 px-2.5 py-1.5 rounded font-medium transition-colors whitespace-nowrap ${
                        dossierTrainTab === 'passing' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Passing-Through ({(dossier.passing_train_count ?? 0).toLocaleString()})
                    </button>
                  </div>

                  {dossierTrainTab === 'halting' ? (
                    <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-1.5 px-2.5">Train (Boarding Permitted)</th>
                            <th className="py-1.5 px-2.5">Arr</th>
                            <th className="py-1.5 px-2.5">Dep</th>
                            <th className="py-1.5 px-2.5 text-right">Halt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.halting_trains.map((tr) => (
                            <tr
                              key={tr.train_number}
                              onClick={() => onInspectTrain(tr.train_number)}
                              className="hover:bg-blue-50/50 cursor-pointer"
                            >
                              <td className="py-1.5 px-2.5">
                                <div className="flex items-center gap-1">
                                  <span className="font-mono font-semibold text-blue-700">{tr.train_number}</span>
                                  <span className="text-slate-800 truncate max-w-[170px]">{tr.train_name}</span>
                                  <ArrowUpRight className="w-3 h-3 text-slate-400 shrink-0" />
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {tr.origin_code} → {tr.destination_code} · {tr.train_type}
                                </div>
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-700">
                                {tr.arrival || '—'}
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-700">
                                {tr.departure || '—'}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-500">
                                {tr.halt_duration_minutes !== null ? `${tr.halt_duration_minutes}m` : tr.stop_type === 'ORIGIN' ? 'Orig' : 'Dest'}
                              </td>
                            </tr>
                          ))}
                          {dossier.halting_trains.length === 0 && (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-slate-500">
                                No verified scheduled passenger halts at this station.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-1.5 px-2.5">Non-Stop Train (No Boarding)</th>
                            <th className="py-1.5 px-2.5">Pass (IST)</th>
                            <th className="py-1.5 px-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(dossier.passing_trains || []).map((tr) => (
                            <tr
                              key={tr.train_number}
                              onClick={() => onInspectTrain(tr.train_number)}
                              className="hover:bg-slate-50 cursor-pointer"
                            >
                              <td className="py-1.5 px-2.5">
                                <div className="flex items-center gap-1">
                                  <span className="font-mono font-semibold text-slate-700">{tr.train_number}</span>
                                  <span className="text-slate-700 truncate max-w-[170px]">{tr.train_name}</span>
                                  <ArrowUpRight className="w-3 h-3 text-slate-400 shrink-0" />
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {tr.origin_code} → {tr.destination_code} · {tr.train_type}
                                </div>
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-600">
                                {tr.passing_time || '—'}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono text-[10px] text-slate-500">
                                {tr.status === 'PASSING_THROUGH' ? 'PASSING' : tr.status}
                              </td>
                            </tr>
                          ))}
                          {(!dossier.passing_trains || dossier.passing_trains.length === 0) && (
                            <tr>
                              <td colSpan={3} className="py-6 text-center text-slate-500">
                                No non-stopping passing-through trains logged at this station.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
