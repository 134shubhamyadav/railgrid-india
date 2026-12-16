import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowUpRight,
  LayoutGrid,
  List
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { IndiaRailCanvasMap } from './IndiaRailCanvasMap';
import {
  RG_EASE_SETTLE,
  RG_SPRING_LENS,
  RG_SPRING_TACTILE,
  ShimmerSkeleton
} from './MotionPrimitives';
import {
  StationCongestionCard,
  type PlatformCongestionMetrics
} from './StationCongestionCard';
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
  platform_congestion?: PlatformCongestionMetrics;
}

function computeRowDensity(halting: number, passing: number): {
  score: number;
  label: string;
  barClass: string;
  textClass: string;
} {
  const activity = halting + passing * 0.25;
  const score = Math.round(
    Math.min(100, Math.max(0, (Math.log10(Math.max(1, activity + 1)) / Math.log10(1100)) * 100))
  );
  if (score >= 75) return { score, label: 'Severe', barClass: 'bg-[#f08a6b]', textClass: 'text-[#f08a6b]' };
  if (score >= 52) return { score, label: 'High', barClass: 'bg-[#e3c28d]', textClass: 'text-[#e3c28d]' };
  if (score >= 28) return { score, label: 'Mod', barClass: 'bg-sky-400', textClass: 'text-sky-300' };
  return { score, label: 'Low', barClass: 'bg-emerald-400', textClass: 'text-emerald-400' };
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
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{ total: number; totalPages: number; items: StationRecord[] }>({
    total: 0,
    totalPages: 1,
    items: []
  });
  const prefersReducedMotion = useReducedMotion();

  const handleCardPointerMove = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      e.currentTarget.style.setProperty('--hg-light-x', `${x.toFixed(1)}%`);
      e.currentTarget.style.setProperty('--hg-light-y', `${y.toFixed(1)}%`);
    }
  }, []);

  // Map & Proximity Search state
  const [highlightAnomalies, setHighlightAnomalies] = useState(false);
  const [proximityMode, setProximityMode] = useState(false);
  const [proxLat, setProxLat] = useState('');
  const [proxLng, setProxLng] = useState('');
  const [proxRadius, setProxRadius] = useState('');
  const [proxResults, setProxResults] = useState<StationRecord[] | null>(null);
  const [proxLoading, setProxLoading] = useState(false);

  // Selected station dossier (default to CSMT so peak-hour congestion & traffic dossier is immediately visible)
  const [selectedCode, setSelectedCode] = useState<string | null>(initialStationCode || 'CSMT');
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
    if (!latStr.trim() || !lngStr.trim()) {
      setProxResults([]);
      return;
    }
    const radiusVal = radStr.trim() ? radStr.trim() : '25';
    setProxLoading(true);
    try {
      const res = await fetch(
        `/api/stations/nearby?lat=${encodeURIComponent(latStr)}&lng=${encodeURIComponent(lngStr)}&radiusKm=${encodeURIComponent(radiusVal)}`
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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-white/[0.10]">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
            Stations Master & WGS84 Geospatial Explorer
          </h1>
          <p className="mt-1 text-sm text-[#f5f3ef]/62">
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
                ? 'bg-[#f08a6b]/15 border-[#f08a6b]/45 text-[#f08a6b]'
                : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
            }`}
          >
            {highlightAnomalies ? 'Showing Coordinate Anomalies (11)' : 'Highlight Coordinate Anomalies'}
          </button>
          <button
            type="button"
            onClick={() => {
              const nextOpen = !proximityMode;
              setProximityMode(nextOpen);
              if (nextOpen && proxLat.trim() && proxLng.trim() && !proxResults) {
                runProximitySearch(proxLat, proxLng, proxRadius);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              proximityMode
                ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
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
              proximityMode && proxLat.trim() !== '' && proxLng.trim() !== '' && !Number.isNaN(Number(proxLat)) && !Number.isNaN(Number(proxLng))
                ? { lat: Number(proxLat), lng: Number(proxLng), radiusKm: Number(proxRadius) || 25 }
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
          <div className="xl:col-span-4 hg-glass-flat rounded-2xl p-4 flex flex-col h-[420px]">
            <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.07]">
              <h2 className="text-sm font-semibold text-[#f5f3ef]">WGS84 Proximity Search</h2>
              <span className="text-[11px] font-mono text-[#f5f3ef]/50">Geodesic km</span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3">
              <div>
                <label className="block text-[11px] text-[#f5f3ef]/50 mb-1">Latitude</label>
                <input
                  type="text"
                  value={proxLat}
                  onChange={(e) => setProxLat(e.target.value)}
                  placeholder="Latitude"
                  className="w-full px-2 py-1.5 text-xs font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded focus:outline-none focus:border-[#e3c28d]/60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#f5f3ef]/50 mb-1">Longitude</label>
                <input
                  type="text"
                  value={proxLng}
                  onChange={(e) => setProxLng(e.target.value)}
                  placeholder="Longitude"
                  className="w-full px-2 py-1.5 text-xs font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded focus:outline-none focus:border-[#e3c28d]/60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#f5f3ef]/50 mb-1">Radius (km)</label>
                <input
                  type="number"
                  min={1}
                  max={250}
                  value={proxRadius}
                  onChange={(e) => setProxRadius(e.target.value)}
                  placeholder="Radius km"
                  className="w-full px-2 py-1.5 text-xs font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded focus:outline-none focus:border-[#e3c28d]/60"
                />
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#f5f3ef]/50">Click map or run search</span>
              <button
                type="button"
                onClick={() => runProximitySearch(proxLat, proxLng, proxRadius)}
                className="px-3 py-1.5 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap shrink-0"
              >
                {proxLoading ? 'Searching...' : 'Find Nearby'}
              </button>
            </div>
            <div className="mt-3 flex-1 overflow-y-auto border-t border-white/[0.07] pt-2 divide-y divide-white/[0.06]">
              {proxResults && proxResults.length === 0 && (
                <div className="text-xs text-[#f5f3ef]/50 py-6 text-center">No geocoded stations within radius.</div>
              )}
              {proxResults?.map((st) => (
                <button
                  key={st.station_code}
                  type="button"
                  onClick={() => setSelectedCode(st.station_code)}
                  className="w-full text-left py-2 px-1.5 hover:bg-white/[0.03] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-[#e3c28d] mr-1.5">{st.station_code}</span>
                    <span className="text-[#f5f3ef]/88 truncate">{st.station_name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[#f5f3ef]/50 shrink-0">
                    {st.geodesic_distance_km} km
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar for Station Master Data Grid */}
      <div className="hg-glass-flat rounded-2xl p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#f5f3ef]/38 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by station code, name, or state"
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md focus:outline-none focus:border-[#e3c28d]/60"
          />
        </div>

        <select
          value={zone}
          onChange={(e) => {
            setZone(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef] focus:outline-none focus:border-[#e3c28d]/60"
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
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef] focus:outline-none focus:border-[#e3c28d]/60"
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
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef] focus:outline-none focus:border-[#e3c28d]/60"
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
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef] focus:outline-none focus:border-[#e3c28d]/60"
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
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef] focus:outline-none focus:border-[#e3c28d]/60"
        >
          <option value="trains">Sort: Train Volume</option>
          <option value="code">Sort: Code A–Z</option>
          <option value="name">Sort: Name A–Z</option>
        </select>
      </div>

      {/* Main Grid + Station Dossier Split */}
      <div className={`grid grid-cols-1 ${selectedCode ? 'xl:grid-cols-12' : ''} gap-5 items-start`}>
        <div className={`${selectedCode ? 'xl:col-span-7' : ''} hg-glass-flat rounded-2xl overflow-hidden`}>
          <div className="px-4 py-2.5 border-b border-white/[0.10] flex flex-wrap items-center justify-between gap-3 text-xs text-[#f5f3ef]/50">
            <span className="font-mono tabular-nums">
              {loading ? 'Querying station master...' : `${data.total.toLocaleString()} stations matched`}
            </span>
            <div className="flex items-center gap-3">
              {/* Grid / Table View Mode Toggle */}
              <div
                role="group"
                aria-label="Stations display mode"
                className="inline-flex items-center gap-0.5 p-0.5 bg-black/45 border border-white/[0.10] rounded-lg"
              >
                {(
                  [
                    { id: 'grid', label: 'Grid', icon: LayoutGrid },
                    { id: 'table', label: 'Table', icon: List }
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = viewMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewMode(mode.id)}
                      aria-pressed={active}
                      className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active ? 'text-[#17161a]' : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="stations-view-mode-pill"
                          transition={RG_SPRING_LENS}
                          aria-hidden="true"
                          className="absolute inset-0 bg-[#f3f0e8] rounded-md"
                        />
                      )}
                      <Icon className="relative z-10 w-3 h-3" />
                      <span className="relative z-10">{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono tabular-nums">
                  Page {page} / {Math.max(1, data.totalPages)}
                </span>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="p-1 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded disabled:opacity-40 hover:bg-white/[0.05] transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  aria-label="Next page"
                  className="p-1 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded disabled:opacity-40 hover:bg-white/[0.05] transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {viewMode === 'grid' ? (
              <motion.div
                key={`grid-${page}-${sortBy}-${zone}-${stateFilter}-${coordStatus}-${stationType}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                transition={{ duration: 0.18, ease: RG_EASE_SETTLE }}
                className="p-4"
              >
                {loading && data.items.length === 0 ? (
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                      selectedCode ? '' : 'lg:grid-cols-3'
                    } gap-3`}
                  >
                    {Array.from({ length: 8 }).map((_, idx) => (
                      <ShimmerSkeleton key={idx} className="h-36 w-full rounded-xl" />
                    ))}
                  </div>
                ) : data.items.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <p className="text-sm text-[#f5f3ef]/62">No stations match your active filters.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setZone('');
                        setStateFilter('');
                        setCoordStatus('');
                        setStationType('');
                        setPage(1);
                      }}
                      className="px-4 py-1.5 text-xs font-medium bg-white/[0.06] hover:bg-white/[0.10] text-[#f5f3ef] border border-white/[0.12] rounded-md transition-colors"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                      selectedCode ? '' : 'lg:grid-cols-3'
                    } gap-3`}
                  >
                    {data.items.map((st, index) => {
                      const isSel = selectedCode === st.station_code;
                      const coordWarn = st.coordinate_status !== 'VALID_INDIA_WGS84';
                      const density = computeRowDensity(
                        st.scheduled_train_count,
                        st.passing_train_count ?? 0
                      );

                      return (
                        <motion.button
                          key={st.station_code}
                          type="button"
                          onClick={() => {
                            setSelectedCode(st.station_code);
                            setDossierTrainTab('halting');
                          }}
                          onMouseMove={handleCardPointerMove}
                          aria-pressed={isSel}
                          initial={
                            prefersReducedMotion
                              ? { opacity: 1 }
                              : { opacity: 0, y: 10, scale: 0.985 }
                          }
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          whileHover={
                            prefersReducedMotion
                              ? undefined
                              : {
                                  y: -4,
                                  scale: 1.022,
                                  transition: RG_SPRING_TACTILE
                                }
                          }
                          whileTap={
                            prefersReducedMotion
                              ? undefined
                              : {
                                  scale: 0.984,
                                  y: -1,
                                  transition: { duration: 0.1, ease: RG_EASE_SETTLE }
                                }
                          }
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : {
                                  duration: 0.28,
                                  delay: Math.min(index * 0.018, 0.22),
                                  ease: RG_EASE_SETTLE
                                }
                          }
                          className={`group relative isolate text-left rounded-xl p-3.5 border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e3c28d]/75 overflow-hidden will-change-transform ${
                            isSel
                              ? 'bg-[#e3c28d]/[0.09] border-[#e3c28d]/55 shadow-[0_18px_40px_-20px_rgba(227,194,141,0.35)]'
                              : 'bg-[#121318]/90 border-white/[0.09] border-t-white/[0.18] hover:bg-[#171820] hover:border-[#e3c28d]/38 hover:shadow-[0_22px_44px_-22px_rgba(0,0,0,0.92),0_0_24px_-12px_rgba(227,194,141,0.22)]'
                          }`}
                        >
                          {/* Subtle pointer-tracking specular spotlight */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                            style={{
                              background:
                                'radial-gradient(60% 100% at var(--hg-light-x, 50%) var(--hg-light-y, 0%), rgba(227, 194, 141, 0.12), transparent 68%)'
                            }}
                          />

                          {/* Top row: Station code + Zone/State typography (zero pill clutter) */}
                          <div className="relative z-10 flex items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <span className="font-mono text-sm font-semibold text-[#e3c28d] tracking-wide">
                                {st.station_code}
                              </span>
                              {st.successor_code && (
                                <span className="font-mono text-[10px] text-[#e3c28d]/80">
                                  →{st.successor_code}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-[#f5f3ef]/55 truncate">
                              {st.railway_zone_code || '—'} · {st.state || 'Unmapped'}
                            </span>
                          </div>

                          {/* Station Name & Type */}
                          <div className="relative z-10 mt-1.5 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[#f5f3ef] leading-snug truncate group-hover:text-white transition-colors">
                                {st.station_name}
                              </div>
                              <div className="text-[11px] text-[#f5f3ef]/48 mt-0.5 truncate">
                                {st.station_type.replace(/_/g, ' ')} · {st.station_status}
                              </div>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#f5f3ef]/30 group-hover:text-[#e3c28d] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-200 shrink-0 mt-0.5" />
                          </div>

                          {/* Bottom metrics: Halts/Passing + Coordinates + Congestion Bar */}
                          <div className="relative z-10 mt-3 pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11px]">
                            <div className="font-mono tabular-nums truncate">
                              <span className="text-[#f5f3ef] font-medium">
                                {st.scheduled_train_count.toLocaleString()}
                              </span>
                              <span className="text-[#f5f3ef]/45"> halts · </span>
                              <span className={coordWarn ? 'text-[#e3c28d]' : 'text-[#f5f3ef]/55'}>
                                {st.latitude !== null && st.longitude !== null
                                  ? `${st.latitude.toFixed(2)}, ${st.longitude.toFixed(2)}`
                                  : 'No GPS'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="w-10 h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${Math.max(6, density.score)}%` }}
                                  className={`h-full rounded-full ${density.barClass}`}
                                />
                              </div>
                              <span className={`font-mono tabular-nums font-medium ${density.textClass}`}>
                                {density.label}
                              </span>
                            </div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="table-view"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                transition={{ duration: 0.16, ease: RG_EASE_SETTLE }}
                className="overflow-x-auto"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/50 font-medium">
                      <th className="py-2.5 px-3.5">Code</th>
                      <th className="py-2.5 px-3.5">Station Name & Type</th>
                      <th className="py-2.5 px-3.5">Zone / State</th>
                      <th className="py-2.5 px-3.5">WGS84 Coordinates</th>
                      <th className="py-2.5 px-3.5 text-right">Halts / Pass</th>
                      <th className="py-2.5 px-3.5">Density</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {data.items.map((st) => {
                      const isSel = selectedCode === st.station_code;
                      const coordWarn = st.coordinate_status !== 'VALID_INDIA_WGS84';
                      const density = computeRowDensity(
                        st.scheduled_train_count,
                        st.passing_train_count ?? 0
                      );
                      return (
                        <motion.tr
                          key={st.station_code}
                          onClick={() => {
                            setSelectedCode(st.station_code);
                            setDossierTrainTab('halting');
                          }}
                          whileHover={
                            prefersReducedMotion
                              ? undefined
                              : {
                                  scale: 1.005,
                                  backgroundColor: isSel
                                    ? 'rgba(227, 194, 141, 0.13)'
                                    : 'rgba(255, 255, 255, 0.04)',
                                  transition: { duration: 0.14, ease: RG_EASE_SETTLE }
                                }
                          }
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.996 }}
                          className={`cursor-pointer transition-colors origin-center ${
                            isSel ? 'bg-[#e3c28d]/[0.11]' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3.5 font-mono font-semibold text-[#e3c28d] whitespace-nowrap">
                            {st.station_code}
                            {st.successor_code && (
                              <span className="ml-1 text-[10px] text-[#e3c28d] font-normal">
                                →{st.successor_code}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5">
                            <div className="font-medium text-[#f5f3ef]">{st.station_name}</div>
                            <div className="text-[11px] text-[#f5f3ef]/50">
                              {st.station_type.replace(/_/g, ' ')} · {st.station_status}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-[#f5f3ef]/62">
                            <span className="font-mono text-[#f5f3ef]/88">{st.railway_zone_code || '—'}</span>
                            <span className="text-white/20 mx-1">/</span>
                            <span>{st.state || 'Unmapped'}</span>
                          </td>
                          <td
                            className={`py-2.5 px-3.5 font-mono tabular-nums ${
                              coordWarn ? 'text-[#e3c28d]' : 'text-[#f5f3ef]/62'
                            }`}
                          >
                            {st.latitude !== null && st.longitude !== null
                              ? `${st.latitude.toFixed(4)}, ${st.longitude.toFixed(4)}`
                              : 'Unavailable'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className="text-[#f5f3ef] font-medium">
                              {st.scheduled_train_count.toLocaleString()}
                            </span>
                            <span className="text-white/20 mx-1">/</span>
                            <span className="text-[#f5f3ef]/50">
                              {(st.passing_train_count ?? 0).toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="w-14 h-1.5 bg-white/[0.06] rounded-full overflow-hidden shrink-0">
                                <div
                                  style={{ width: `${Math.max(4, density.score)}%` }}
                                  className={`h-full rounded-full ${density.barClass}`}
                                />
                              </div>
                              <span
                                className={`font-mono tabular-nums text-[11px] font-medium ${density.textClass}`}
                              >
                                {density.label}
                              </span>
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                    {!loading && data.items.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#f5f3ef]/50">
                          No stations match your active filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Station Master Dossier Panel */}
        {selectedCode && (
          <div className="xl:col-span-5 hg-glass-flat rounded-2xl p-5 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
              <div>
                <div className="font-mono text-xs text-[#e3c28d] font-semibold">
                  {selectedCode} · {dossier?.station.station_id || 'Loading...'}
                </div>
                <h2 className="font-serif text-xl font-normal tracking-tight text-[#f5f3ef] mt-0.5">
                  {dossier?.station.station_name || selectedCode}
                </h2>
                {dossier && (
                  <div className="mt-1 text-xs text-[#f5f3ef]/50">
                    Zone {dossier.station.railway_zone_code || 'Unmapped'} · {dossier.station.state || 'State unmapped'} ·{' '}
                    {dossier.station.verification_status}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedCode(null)}
                aria-label="Close station dossier"
                className="p-1 text-[#f5f3ef]/38 hover:text-[#f5f3ef]/78 rounded hover:bg-white/[0.06] rg-cta"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dossierLoading && (
              <div className="space-y-3">
                <ShimmerSkeleton className="h-44 w-full rounded-lg" />
                <div className="grid grid-cols-2 gap-3">
                  <ShimmerSkeleton className="h-14 rounded" />
                  <ShimmerSkeleton className="h-14 rounded" />
                </div>
                <ShimmerSkeleton className="h-40 w-full rounded-md" />
              </div>
            )}

            {dossier && !dossierLoading && (
              <>
                {/* Visual Platform Congestion & Peak-Hour Density Indicator */}
                {dossier.platform_congestion && (
                  <StationCongestionCard
                    stationCode={dossier.station.station_code}
                    congestion={dossier.platform_congestion}
                  />
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <motion.div
                    whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.015 }}
                    transition={RG_SPRING_TACTILE}
                    className="p-2.5 bg-white/[0.03] hover:bg-white/[0.05] rounded border border-white/[0.07] hover:border-[#e3c28d]/30 transition-colors"
                  >
                    <div className="text-[#f5f3ef]/50">WGS84 Coordinates</div>
                    <div className="font-mono tabular-nums text-[#f5f3ef] mt-0.5">
                      {dossier.station.latitude !== null
                        ? `${dossier.station.latitude.toFixed(6)}, ${dossier.station.longitude?.toFixed(6)}`
                        : 'Missing in source'}
                    </div>
                  </motion.div>
                  <motion.div
                    whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.015 }}
                    transition={RG_SPRING_TACTILE}
                    className="p-2.5 bg-white/[0.03] hover:bg-white/[0.05] rounded border border-white/[0.07] hover:border-[#e3c28d]/30 transition-colors"
                  >
                    <div className="text-[#f5f3ef]/50">Coordinate Quality</div>
                    <div className="font-mono text-[#f5f3ef] mt-0.5">{dossier.station.coordinate_status}</div>
                  </motion.div>
                </div>

                {dossier.station.remarks && (
                  <div className="text-xs text-[#e3c28d] bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded-md p-2.5">
                    {dossier.station.remarks}
                  </div>
                )}

                {/* Connected Railway Graph Sections */}
                <div>
                  <div className="text-xs font-semibold text-[#f5f3ef]/88 mb-2">
                    Timetable-Reconstructed Connectivity Sections ({dossier.connected_sections.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md divide-y divide-white/[0.06]">
                    {dossier.connected_sections.slice(0, 15).map((sec) => (
                      <motion.button
                        key={sec.neighbor_code}
                        type="button"
                        onClick={() => setSelectedCode(sec.neighbor_code)}
                        whileHover={prefersReducedMotion ? undefined : { x: 3 }}
                        transition={{ duration: 0.14, ease: RG_EASE_SETTLE }}
                        className="w-full px-3 py-1.5 text-left hover:bg-white/[0.04] flex items-center justify-between text-xs transition-colors"
                      >
                        <div>
                          <span className="font-mono font-semibold text-[#f5f3ef] mr-1.5">{sec.neighbor_code}</span>
                          <span className="text-[#f5f3ef]/62">{sec.neighbor_name}</span>
                        </div>
                        <span className="font-mono tabular-nums text-[#f5f3ef]/50">
                          {sec.combined_trains} trains
                        </span>
                      </motion.button>
                    ))}
                    {dossier.connected_sections.length === 0 && (
                      <div className="p-3 text-xs text-[#f5f3ef]/50">No timetable-reconstructed adjacent edges.</div>
                    )}
                  </div>
                </div>

                {dossier.passenger_boarding_eligible === false && (
                  <div className="text-xs text-[#f08a6b] bg-[#f08a6b]/12 border border-[#f08a6b]/35 rounded-md p-2.5">
                    <strong>Non-Passenger Node:</strong> Operational cabin or freight/goods yard. Passenger boarding,
                    alighting, and interchange are disabled for this node.
                  </div>
                )}

                {/* Separated Scheduled Halting vs Passing-Through Trains */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-md text-xs">
                    {(
                      [
                        { id: 'halting', label: `Scheduled Halts (${dossier.halting_train_count.toLocaleString()})` },
                        { id: 'passing', label: `Passing-Through (${(dossier.passing_train_count ?? 0).toLocaleString()})` }
                      ] as const
                    ).map((tab) => {
                      const active = dossierTrainTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDossierTrainTab(tab.id)}
                          className={`relative flex-1 px-2.5 py-1.5 rounded font-medium transition-colors duration-150 whitespace-nowrap ${
                            active ? 'text-[#17161a]' : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="station-dossier-tab-lens"
                              transition={RG_SPRING_LENS}
                              aria-hidden="true"
                              className="absolute inset-0 bg-[#f3f0e8] rounded-full"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {dossierTrainTab === 'halting' ? (
                    <div className="max-h-72 overflow-y-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
                          <tr>
                            <th className="py-1.5 px-2.5">Train (Boarding Permitted)</th>
                            <th className="py-1.5 px-2.5">Arr</th>
                            <th className="py-1.5 px-2.5">Dep</th>
                            <th className="py-1.5 px-2.5 text-right">Halt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {dossier.halting_trains.map((tr) => (
                            <tr
                              key={tr.train_number}
                              onClick={() => onInspectTrain(tr.train_number)}
                              className="hover:bg-[#e3c28d]/[0.09] cursor-pointer"
                            >
                              <td className="py-1.5 px-2.5">
                                <div className="flex items-center gap-1">
                                  <span className="font-mono font-semibold text-[#e3c28d]">{tr.train_number}</span>
                                  <span className="text-[#f5f3ef]/88 truncate max-w-[170px]">{tr.train_name}</span>
                                  <ArrowUpRight className="w-3 h-3 text-[#f5f3ef]/38 shrink-0" />
                                </div>
                                <div className="text-[10px] text-[#f5f3ef]/50">
                                  {tr.origin_code} → {tr.destination_code} · {tr.train_type}
                                </div>
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#f5f3ef]/78">
                                {tr.arrival || '—'}
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#f5f3ef]/78">
                                {tr.departure || '—'}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#f5f3ef]/50">
                                {tr.halt_duration_minutes !== null ? `${tr.halt_duration_minutes}m` : tr.stop_type === 'ORIGIN' ? 'Orig' : 'Dest'}
                              </td>
                            </tr>
                          ))}
                          {dossier.halting_trains.length === 0 && (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-[#f5f3ef]/50">
                                No verified scheduled passenger halts at this station.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
                          <tr>
                            <th className="py-1.5 px-2.5">Non-Stop Train (No Boarding)</th>
                            <th className="py-1.5 px-2.5">Pass (IST)</th>
                            <th className="py-1.5 px-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {(dossier.passing_trains || []).map((tr) => (
                            <tr
                              key={tr.train_number}
                              onClick={() => onInspectTrain(tr.train_number)}
                              className="hover:bg-white/[0.03] cursor-pointer"
                            >
                              <td className="py-1.5 px-2.5">
                                <div className="flex items-center gap-1">
                                  <span className="font-mono font-semibold text-[#f5f3ef]/78">{tr.train_number}</span>
                                  <span className="text-[#f5f3ef]/78 truncate max-w-[170px]">{tr.train_name}</span>
                                  <ArrowUpRight className="w-3 h-3 text-[#f5f3ef]/38 shrink-0" />
                                </div>
                                <div className="text-[10px] text-[#f5f3ef]/38">
                                  {tr.origin_code} → {tr.destination_code} · {tr.train_type}
                                </div>
                              </td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#f5f3ef]/62">
                                {tr.passing_time || '—'}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono text-[10px] text-[#f5f3ef]/50">
                                {tr.status === 'PASSING_THROUGH' ? 'PASSING' : tr.status}
                              </td>
                            </tr>
                          ))}
                          {(!dossier.passing_trains || dossier.passing_trains.length === 0) && (
                            <tr>
                              <td colSpan={3} className="py-6 text-center text-[#f5f3ef]/50">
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
