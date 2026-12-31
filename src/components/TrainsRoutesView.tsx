import React, { useEffect, useState, useCallback } from 'react';
import { Search, ChevronLeft, ChevronRight, ArrowRight, ArrowLeftRight, Radio, AlertTriangle, ExternalLink, Copy, Check, SlidersHorizontal, Bookmark } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { RG_SPRING_LENS } from './MotionPrimitives';
import { IndiaRailCanvasMap } from './IndiaRailCanvasMap';
import { OperatingDaysStrip } from './OperatingDaysStrip';
import { FareForecastPanel } from './FareForecastPanel';
import { CoachCompositionGuide } from './CoachCompositionGuide';
import { useBookmarks } from '../hooks/useBookmarks';
import { SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';
import {
  formatMinutes,
  type GeoPointTuple,
  type OverviewResponse,
  type RouteStopEnriched,
  type SkippedStationRecord,
  type TrainFareForecastResponse,
  type TrainFareRecord,
  type TrainRecord,
  type TraversalNode,
  type VerificationDiscrepancyFlag
} from '../types/railway';

interface TrainsRoutesViewProps {
  overview: OverviewResponse;
  geoPoints: GeoPointTuple[];
  initialTrainNumber?: string | null;
  onTrainChange?: (trainNumber: string) => void;
  onInspectStation: (code: string) => void;
  onTrackTrain?: (trainNumber: string) => void;
}

interface PassingStationDetail {
  station_code: string;
  station_name: string;
}

export const TrainsRoutesView: React.FC<TrainsRoutesViewProps> = ({
  overview,
  geoPoints,
  initialTrainNumber,
  onTrainChange,
  onInspectStation,
  onTrackTrain
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [zoneFilter, setZoneFilter] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dayFilter, setDayFilter] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [listData, setListData] = useState<{ total: number; totalPages: number; items: TrainRecord[] }>({
    total: 0,
    totalPages: 1,
    items: []
  });

  const [selectedTrainNumber, setSelectedTrainNumber] = useState<string>(initialTrainNumber || '12951');
  const [copiedTrain, setCopiedTrain] = useState<string | null>(null);
  const [hoveredStationCode, setHoveredStationCode] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'timetable' | 'traversal' | 'skipped' | 'fares' | 'map'>('timetable');
  const { isTrainSaved, toggleTrain } = useBookmarks();

  const activeFilterCount =
    (typeFilter ? 1 : 0) +
    (zoneFilter ? 1 : 0) +
    (serviceType ? 1 : 0) +
    (statusFilter ? 1 : 0) +
    (dayFilter ? 1 : 0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [trainDetail, setTrainDetail] = useState<{
    train: TrainRecord;
    stops: RouteStopEnriched[];
    traversal: TraversalNode[];
    passing_stations: PassingStationDetail[];
    passage_breakdown?: {
      officially_verified: number;
      source_timetable: number;
      corridor_inferred: number;
      unknown: number;
    };
    skipped_stations: Array<SkippedStationRecord & { passing_time?: string | null }>;
    fares: TrainFareRecord[];
    fare_forecast?: TrainFareForecastResponse;
    verification_flags?: VerificationDiscrepancyFlag[];
  } | null>(null);

  useEffect(() => {
    if (initialTrainNumber) setSelectedTrainNumber(initialTrainNumber);
  }, [initialTrainNumber]);

  const fetchTrains = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '30' });
      if (query.trim()) params.set('q', query.trim());
      if (typeFilter) params.set('type', typeFilter);
      if (zoneFilter) params.set('zone', zoneFilter);
      if (serviceType) params.set('serviceType', serviceType);
      if (statusFilter) params.set('status', statusFilter);
      if (dayFilter) params.set('day', dayFilter);
      const res = await fetch(`/api/trains?${params.toString()}`);
      const json = (await res.json()) as { total?: number; totalPages?: number; items?: TrainRecord[] };
      setListData({ total: json.total || 0, totalPages: json.totalPages || 1, items: json.items || [] });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [page, query, typeFilter, zoneFilter, serviceType, statusFilter, dayFilter]);

  useEffect(() => {
    const t = setTimeout(fetchTrains, 150);
    return () => clearTimeout(t);
  }, [fetchTrains]);

  useEffect(() => {
    if (!selectedTrainNumber) return;
    let cancelled = false;
    setDetailLoading(true);
    fetch(`/api/trains/${encodeURIComponent(selectedTrainNumber)}?includeSkipped=true`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled) setTrainDetail(json);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTrainNumber]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-white/[0.10]">
        <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef] text-balance">
          Trains, Timetables &amp; Fare Estimator
        </h1>
        <p className="mt-1.5 text-sm sm:text-[15px] text-[#f5f3ef]/68 max-w-3xl leading-relaxed">
          Explore {overview.quality_report.trains.normalized_count.toLocaleString()} Indian Railways services with
          24-hour IST timetables, corridor-inferred passing nodes, station-to-station maps, and modeled 60-day vs. Tatkal fare tiers.
        </p>
      </div>

      {/* Filter Bar */}
      <SurfaceSecondary className="rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#f5f3ef]/38 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search trains by number, name, or station"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by train number, train name, or station"
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md focus:outline-none focus:border-[#e3c28d]/60"
            />
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-expanded={mobileFiltersOpen}
            className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-black/45 text-[#f5f3ef]/85 border border-white/[0.14] rounded-md hover:border-[#e3c28d]/45 cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#e3c28d]" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#e3c28d] text-[#17161a] font-semibold">
                {activeFilterCount}
              </span>
            )}
          </button>

          <div className={`${mobileFiltersOpen ? 'grid grid-cols-1 sm:grid-cols-2 w-full' : 'hidden'} md:flex md:flex-wrap md:items-center gap-2.5`}>
            <select
              aria-label="Filter by train category"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select"
            >
              <option value="">All Train Types</option>
              {overview.train_types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by railway zone"
              value={zoneFilter}
              onChange={(e) => {
                setZoneFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select"
            >
              <option value="">All Zones</option>
              {overview.zones.map((z) => (
                <option key={z.zone_code} value={z.zone_code}>
                  {z.zone_code}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by service tier"
              value={serviceType}
              onChange={(e) => {
                setServiceType(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select"
            >
              <option value="">All Service Tiers</option>
              <option value="LONG_DISTANCE">Long-Distance Only (Excl. Suburban)</option>
              <option value="REGULAR">Regular Long-Distance (REGULAR)</option>
              <option value="LOCAL_SUBURBAN">Local &amp; Suburban (LOCAL_SUBURBAN)</option>
              <option value="SPECIAL">Special Services (SPECIAL / 0xxxx)</option>
            </select>

            <select
              aria-label="Filter by operational verification status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select"
            >
              <option value="">All Operational States</option>
              <option value="ACTIVE">Active (2026 Verified Overlay)</option>
              <option value="HISTORICAL">Historical Baseline (2016–2017)</option>
            </select>

            <select
              aria-label="Filter by weekly running days"
              value={dayFilter}
              onChange={(e) => {
                setDayFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select"
            >
              <option value="">All Running Days</option>
              <option value="verified_any">Verified Weekly Schedule Only</option>
              <option value="Monday">Runs Monday</option>
              <option value="Tuesday">Runs Tuesday</option>
              <option value="Wednesday">Runs Wednesday</option>
              <option value="Thursday">Runs Thursday</option>
              <option value="Friday">Runs Friday</option>
              <option value="Saturday">Runs Saturday</option>
              <option value="Sunday">Runs Sunday</option>
            </select>
          </div>
        </div>

        <div className="w-full pt-2.5 border-t border-white/[0.07] flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[#f5f3ef]/45 mr-1">Quick Views:</span>
          {(
            [
              { label: 'All Trains', type: '', status: '', svc: '', day: '' },
              { label: 'Verified Weekly Days', type: '', status: '', svc: '', day: 'verified_any' },
              { label: 'Long-Distance Only', type: '', status: '', svc: 'LONG_DISTANCE', day: '' },
              { label: 'Local & Suburban', type: '', status: '', svc: 'LOCAL_SUBURBAN', day: '' },
              { label: 'Active 2026 Verified', type: '', status: 'ACTIVE', svc: '', day: '' },
              { label: 'Vande Bharat', type: 'Vande Bharat', status: '', svc: '', day: '' },
              { label: 'Vande Bharat Sleeper', type: 'Vande Bharat Sleeper', status: '', svc: '', day: '' },
              { label: 'Namo Bharat Rapid Rail', type: 'Namo Bharat Rapid Rail', status: '', svc: '', day: '' },
              { label: 'Amrit Bharat', type: 'Amrit Bharat', status: '', svc: '', day: '' }
            ] as const
          ).map((preset) => {
            const isSelected =
              typeFilter === preset.type &&
              statusFilter === preset.status &&
              serviceType === preset.svc &&
              dayFilter === preset.day;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setTypeFilter(preset.type);
                  setStatusFilter(preset.status);
                  setServiceType(preset.svc);
                  setDayFilter(preset.day);
                  setPage(1);
                }}
                className={`relative px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors duration-150 whitespace-nowrap ${
                  isSelected
                    ? 'text-[#17161a]'
                    : 'bg-white/[0.06] text-[#f5f3ef]/78 hover:bg-white/[0.12]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="trains-quick-view-lens"
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[#f3f0e8] shadow-xs"
                  />
                )}
                <span className="relative z-10">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </SurfaceSecondary>

      {/* Split Pane: Train List + Selected Train Dossier */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <SurfaceSecondary className="xl:col-span-5 rounded-2xl overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-white/[0.10] flex items-center justify-between text-xs text-[#f5f3ef]/55">
            <span className="font-mono tabular-nums">
              {loading ? 'Loading trains...' : `${listData.total.toLocaleString()} trains`}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums">
                {page} / {Math.max(1, listData.totalPages)}
              </span>
              <button
                type="button"
                aria-label="Previous train page"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded disabled:opacity-40 hover:bg-white/[0.03]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next train page"
                disabled={page >= listData.totalPages}
                onClick={() => setPage((p) => Math.min(listData.totalPages, p + 1))}
                className="p-1 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded disabled:opacity-40 hover:bg-white/[0.03]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] max-h-[680px] overflow-y-auto">
            {!loading && listData.items.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-3">
                <div className="text-sm text-[#f5f3ef]/70">No trains match your active filters.</div>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setTypeFilter('');
                    setZoneFilter('');
                    setServiceType('');
                    setStatusFilter('');
                    setDayFilter('');
                    setPage(1);
                  }}
                  className="px-4 py-1.5 text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] text-[#f5f3ef] border border-white/[0.14] rounded-full transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              listData.items.map((tr) => {
                const isSelected = tr.train_number === selectedTrainNumber;
                return (
                  <button
                    key={tr.train_number}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedTrainNumber(tr.train_number);
                      onTrainChange?.(tr.train_number);
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#e3c28d]/[0.11]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-[#e3c28d] shrink-0">
                          {tr.train_number}
                        </span>
                        <span className="text-sm font-medium text-[#f5f3ef] truncate">{tr.train_name}</span>
                      </div>
                      <span
                        className={`font-mono text-[11px] shrink-0 ${
                          tr.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#e3c28d]/80'
                        }`}
                      >
                        {tr.train_status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-[#f5f3ef]/55">
                      <span className="font-mono">
                        {tr.origin_code} → {tr.destination_code}
                        {tr.service_type === 'LOCAL_SUBURBAN' ? ' · LOCAL_SUBURBAN' : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        {tr.train_type} · {tr.stop_count} halts
                        {tr.passing_station_count ? ` · ${tr.passing_station_count} inf.` : ''}
                        {tr.total_distance_km ? ` · ${tr.total_distance_km} km` : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <OperatingDaysStrip
                        operatingDays={tr.operating_days}
                        operatingDaysStatus={tr.operating_days_status}
                        frequencyHint={tr.frequency_hint}
                        compact
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </SurfaceSecondary>

        {/* Right: Train Route, Timetable & Skipped Stations Inspector */}
        <SurfaceSecondary className="xl:col-span-7 rounded-2xl p-5 space-y-4">
          {detailLoading && (
            <div className="py-16 text-center text-sm text-[#f5f3ef]/55">
              Loading route stops &amp; analyzing corridor skipped stations for train {selectedTrainNumber}...
            </div>
          )}

          {trainDetail && !detailLoading && (
            <>
              <div className="pb-4 border-b border-white/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                          navigator.clipboard.writeText(trainDetail.train.train_number).catch(() => {});
                        }
                        setCopiedTrain(trainDetail.train.train_number);
                        toast.success(`Copied train ${trainDetail.train.train_number}`);
                        setTimeout(() => setCopiedTrain((prev) => (prev === trainDetail.train.train_number ? null : prev)), 1500);
                      }}
                      title="Copy train number"
                      className="inline-flex items-center gap-1 font-semibold text-[#e3c28d] hover:underline cursor-pointer"
                    >
                      <span>{trainDetail.train.train_number}</span>
                      {copiedTrain === trainDetail.train.train_number ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3 opacity-65" />
                      )}
                    </button>
                    <span className="text-white/20">·</span>
                    <span className="text-[#f5f3ef]/68">{trainDetail.train.train_type}</span>
                    <span className="text-white/20">·</span>
                    <span className={trainDetail.train.service_type === 'LOCAL_SUBURBAN' ? 'text-[#e3c28d] font-medium' : 'text-[#f5f3ef]/62'}>
                      {trainDetail.train.service_type}
                    </span>
                    <span className="text-white/20">·</span>
                    <span className={trainDetail.train.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#e3c28d]'}>
                      {trainDetail.train.train_status} ({trainDetail.train.verification_status})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs text-[#f5f3ef]/55">
                      Zone: {trainDetail.train.zone_code || 'Unmapped'} · Source: {trainDetail.train.source_id}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const added = toggleTrain({
                          number: trainDetail.train.train_number,
                          name: trainDetail.train.train_name,
                          route: `${trainDetail.train.origin_code} → ${trainDetail.train.destination_code}`,
                          type: trainDetail.train.train_type
                        });
                        toast.success(
                          added
                            ? `Saved train ${trainDetail.train.train_number}`
                            : `Removed ${trainDetail.train.train_number} from saved`
                        );
                      }}
                      aria-pressed={isTrainSaved(trainDetail.train.train_number)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                        isTrainSaved(trainDetail.train.train_number)
                          ? 'bg-[#e3c28d]/15 border-[#e3c28d]/45 text-[#e3c28d]'
                          : 'bg-white/[0.04] border-white/[0.12] text-[#f5f3ef]/75 hover:text-[#f5f3ef]'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${isTrainSaved(trainDetail.train.train_number) ? 'fill-current' : ''}`}
                      />
                      <span>{isTrainSaved(trainDetail.train.train_number) ? 'Saved' : 'Save'}</span>
                    </button>
                    {trainDetail.train.return_train && (
                      <button
                        type="button"
                        onClick={() => {
                          const ret = trainDetail.train.return_train!;
                          setSelectedTrainNumber(ret);
                          onTrainChange?.(ret);
                        }}
                        title={`Switch to return pair train ${trainDetail.train.return_train}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-xs font-mono text-[#e3c28d] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>Return {trainDetail.train.return_train}</span>
                      </button>
                    )}
                    {onTrackTrain && (
                      <button
                        type="button"
                        onClick={() => onTrackTrain(trainDetail.train.train_number)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        Open Tracker
                      </button>
                    )}
                  </div>
                </div>

                <h2 className="mt-1.5 font-serif text-2xl font-normal tracking-tight text-[#f5f3ef]">
                  {trainDetail.train.train_name}
                </h2>

                {trainDetail.train.suburban_network && (
                  <div className="mt-1 text-xs font-mono text-[#e3c28d]">
                    Suburban Network: {trainDetail.train.suburban_network} (Separated from Long-Distance Express/Superfast)
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#f5f3ef]/68 font-mono tabular-nums">
                  <span>
                    {trainDetail.train.origin_code} ({trainDetail.train.origin_name}) → {trainDetail.train.destination_code} ({trainDetail.train.destination_name})
                  </span>
                  <span>
                    Distance: {trainDetail.train.total_distance_km ? `${trainDetail.train.total_distance_km} km` : 'Unavailable'}
                  </span>
                  <span>
                    Scheduled Time: {formatMinutes(trainDetail.train.total_travel_mins)}
                  </span>
                  {trainDetail.train.classes.length > 0 && (
                    <span>Classes: {trainDetail.train.classes.join(', ')}</span>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#f5f3ef]/55">
                  <span className="font-medium text-[#f5f3ef]/68">Weekly Schedule:</span>
                  <OperatingDaysStrip
                    operatingDays={trainDetail.train.operating_days}
                    operatingDaysStatus={trainDetail.train.operating_days_status}
                    frequencyHint={trainDetail.train.frequency_hint}
                    showSourceLabel
                  />
                  {trainDetail.train.schedule_completeness && (
                    <span className="font-mono text-[11px] text-[#f5f3ef]/55">
                      · Timetable: {trainDetail.train.schedule_completeness.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
                {trainDetail.train.operating_days_source && (
                  <div className="mt-1 text-[11px] text-[#f5f3ef]/55">
                    Schedule Source: {trainDetail.train.operating_days_source}
                  </div>
                )}

                {trainDetail.train.train_status !== 'ACTIVE' && (
                  <div className="mt-3">
                    <StatusBanner variant="warning" title="Historical Baseline Record">
                      This service belongs to the 2016–2017 historical snapshot and is not verified on the active 2026 running roster.
                    </StatusBanner>
                  </div>
                )}

                {trainDetail.verification_flags && trainDetail.verification_flags.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {trainDetail.verification_flags.map((flag) => (
                      <div
                        key={flag.discrepancy_id}
                        className={`text-xs border rounded px-3 py-2 flex flex-wrap items-start justify-between gap-2 ${
                          flag.severity === 'HIGH'
                            ? 'bg-[#f08a6b]/12 border-[#f08a6b]/35 text-[#f5f3ef]'
                            : 'bg-[#e3c28d]/10 border-[#e3c28d]/30 text-[#f5f3ef]'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="font-mono font-semibold mr-1.5">{flag.discrepancy_type}</span>
                            <span>{flag.detected_issue}</span>
                            {flag.notice_headline && (
                              <div className="text-[11px] opacity-80 mt-0.5">Notice: {flag.notice_headline}</div>
                            )}
                          </div>
                        </div>
                        <a
                          href={flag.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] underline shrink-0"
                        >
                          Verify <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {trainDetail.train.remarks && (
                  <p className="mt-2 text-xs text-[#f5f3ef]/68 bg-white/[0.03] border border-white/[0.10] rounded px-3 py-2">
                    {trainDetail.train.remarks}
                  </p>
                )}
              </div>

              {/* Sub-navigation Tabs */}
              <div role="tablist" aria-label="Train dossier views" className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-full overflow-x-auto">
                {(
                  [
                    { id: 'timetable', label: `Scheduled Halts (${trainDetail.stops.length})` },
                    { id: 'traversal', label: `Full Corridor (${trainDetail.traversal?.length || trainDetail.stops.length})` },
                    { id: 'skipped', label: `Passing-Through (${trainDetail.skipped_stations.length})` },
                    { id: 'fares', label: `Fares & Estimator (${trainDetail.fare_forecast?.classes.length || trainDetail.fares?.length || 0})` },
                    { id: 'map', label: 'Corridor Map' }
                  ] as const
                ).map((tab) => {
                  const active = detailTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setDetailTab(tab.id)}
                      className={`relative px-3 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 ${
                        active ? 'text-[#17161a]' : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="trains-detail-tab-lens"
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

              {detailTab === 'timetable' && (
                <div className="space-y-3">
                <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[480px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                      <tr>
                        <th className="py-2 px-3">Seq</th>
                        <th className="py-2 px-3">Station</th>
                        <th className="py-2 px-3">Stop Type</th>
                        <th className="py-2 px-3">Arr (IST)</th>
                        <th className="py-2 px-3">Dep (IST)</th>
                        <th className="py-2 px-3 text-right">Halt</th>
                        <th className="py-2 px-3 text-right">Day Offset</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {trainDetail.stops.map((st) => (
                        <tr key={`${st.seq}-${st.code}`} className="hover:bg-white/[0.03]">
                          <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/55">{st.seq}</td>
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => onInspectStation(st.code)}
                              className="inline-flex items-center gap-1.5 text-left hover:text-[#e3c28d]"
                            >
                              <span className="font-mono font-semibold text-[#e3c28d]">{st.code}</span>
                              <span className="text-[#f5f3ef] font-medium">{st.station_name_verified}</span>
                            </button>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-[#f5f3ef]/55">{st.type}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/90">{st.arr || '--'}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/90">{st.dep || '--'}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                            {st.halt !== null ? `${st.halt} min` : '--'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                            {st.day !== null && st.day !== undefined
                              ? `Day +${st.day}${st.dep_day !== null && st.dep_day !== undefined && st.dep_day > st.day ? ` / +${st.dep_day}` : ''}`
                              : 'Day ?'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                  <CoachCompositionGuide train={trainDetail.train} />
                </div>
              )}

              {detailTab === 'traversal' && (
                <div className="space-y-2.5">
                  <StatusBanner variant="info" title="Corridor Traversal & Evidence Tier Disclosure">
                    Distinguishes <span className="font-mono text-emerald-400">SCHEDULED_HALT</span> passenger stops from{' '}
                    <span className="font-mono text-[#e3c28d]">CORRIDOR_INFERRED</span> non-stopping stations reconstructed from stopping services on the same rail section. Inference is not confirmed physical Working Timetable (WTT) passage.
                    {trainDetail.passage_breakdown && (
                      <div className="mt-1.5 font-mono text-[11px] text-[#f5f3ef]/80 tabular-nums">
                        Breakdown: {trainDetail.stops.length} scheduled · {trainDetail.passage_breakdown.officially_verified} official WTT ·{' '}
                        {trainDetail.passage_breakdown.source_timetable} source · {trainDetail.passage_breakdown.corridor_inferred} inferred ·{' '}
                        {trainDetail.passage_breakdown.unknown} unknown
                      </div>
                    )}
                  </StatusBanner>
                  <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[460px]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                        <tr>
                          <th className="py-2 px-3">Seq</th>
                          <th className="py-2 px-3">Station</th>
                          <th className="py-2 px-3">Arr</th>
                          <th className="py-2 px-3">Dep</th>
                          <th className="py-2 px-3">Pass (IST)</th>
                          <th className="py-2 px-3 text-right">Halt</th>
                          <th className="py-2 px-3">Status &amp; Evidence Tier</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {(trainDetail.traversal || []).map((n) => {
                          const isStop =
                            n.status === 'ORIGIN' || n.status === 'DESTINATION' || n.status === 'SCHEDULED_HALT';
                          return (
                            <tr
                              key={`${n.seq}-${n.code}`}
                              className={isStop ? 'bg-transparent hover:bg-white/[0.04]' : 'bg-white/[0.025] text-[#f5f3ef]/55 hover:bg-white/[0.05]'}
                            >
                              <td className="py-1.5 px-3 font-mono tabular-nums text-[#f5f3ef]/45">{n.seq}</td>
                              <td className="py-1.5 px-3">
                                <button
                                  type="button"
                                  onClick={() => onInspectStation(n.code)}
                                  className="inline-flex items-center gap-1.5 hover:text-[#e3c28d] text-left"
                                >
                                  <span className={`font-mono ${isStop ? 'font-semibold text-[#e3c28d]' : 'text-[#f5f3ef]/68'}`}>
                                    {n.code}
                                  </span>
                                  <span className={isStop ? 'font-medium text-[#f5f3ef]' : 'text-[#f5f3ef]/62'}>{n.name}</span>
                                </button>
                              </td>
                              <td className="py-1.5 px-3 font-mono tabular-nums">{n.arr || '—'}</td>
                              <td className="py-1.5 px-3 font-mono tabular-nums">{n.dep || '—'}</td>
                              <td className="py-1.5 px-3 font-mono tabular-nums">{n.pass || '—'}</td>
                              <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                                {n.halt !== null ? `${n.halt}m` : '—'}
                              </td>
                              <td className="py-1.5 px-3 font-mono text-[11px] whitespace-nowrap">
                                <span className={isStop ? 'text-emerald-400 font-medium' : 'text-[#e3c28d]'}>
                                  {n.status}
                                </span>
                                {!isStop && n.passage_evidence_tier && (
                                  <div className="text-[10px] text-[#f5f3ef]/55">
                                    {n.passage_evidence_tier}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {detailTab === 'skipped' && (
                <div className="space-y-3">
                  <StatusBanner variant="warning" title="Corridor-Inferred Passing-Through Stations">
                    Inferred by comparing consecutive scheduled halts against stopping services along the same corridor (<span className="font-mono">CORRIDOR_INFERRED</span>). Not confirmed Working Timetable passage; boarding is prohibited.
                  </StatusBanner>

                  {trainDetail.skipped_stations.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#f5f3ef]/55 border border-dashed border-white/[0.10] rounded-md">
                      No intermediate passing-through stations recorded for this service.
                    </div>
                  ) : (
                    <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[430px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                          <tr>
                            <th className="py-2 px-3">#</th>
                            <th className="py-2 px-3">Passing Station</th>
                            <th className="py-2 px-3">Between Halts</th>
                            <th className="py-2 px-3">Pass (IST)</th>
                            <th className="py-2 px-3">Audit Source &amp; Method</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {trainDetail.skipped_stations.map((sk) => (
                            <tr key={`${sk.sequence_on_corridor}-${sk.station_code}`} className="hover:bg-white/[0.03]">
                              <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/55">
                                {sk.sequence_on_corridor}
                              </td>
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => onInspectStation(sk.station_code)}
                                  className="inline-flex items-center gap-1.5 hover:text-[#e3c28d]"
                                >
                                  <span className="font-mono font-semibold text-[#f5f3ef]">{sk.station_code}</span>
                                  <span className="text-[#f5f3ef]/80">{sk.station_name}</span>
                                  <ArrowRight className="w-3 h-3 text-[#f5f3ef]/45" />
                                </button>
                              </td>
                              <td className="py-2 px-3 font-mono text-[#f5f3ef]/62 whitespace-nowrap">
                                {sk.nearest_previous_halt_station} → {sk.nearest_next_halt_station}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/80">
                                {sk.passing_time || '—'}
                              </td>
                              <td className="py-2 px-3 text-[#f5f3ef]/62">
                                <div className="font-mono text-[11px] text-[#e3c28d]">{sk.confidence_level}</div>
                                <div className="text-[11px] text-[#f5f3ef]/55 mt-0.5">{sk.inference_method}</div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'fares' && (
                <div className="space-y-5">
                  <FareForecastPanel
                    trainNumber={trainDetail.train.train_number}
                    initialForecast={trainDetail.fare_forecast}
                  />

                  {trainDetail.fares && trainDetail.fares.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-white/[0.10]">
                      <div className="text-xs font-medium text-[#f5f3ef]/80">
                        Modeled IRCA Base Tariff Component Breakdown (Standard General Quota · Non-IRCTC Reference)
                      </div>
                      <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-white/[0.03] border-b border-white/[0.10] text-[#f5f3ef]/55">
                            <tr>
                              <th className="py-2 px-3">Class</th>
                              <th className="py-2 px-3 text-right">Base</th>
                              <th className="py-2 px-3 text-right">Res.</th>
                              <th className="py-2 px-3 text-right">SF</th>
                              <th className="py-2 px-3 text-right">GST / Supp</th>
                              <th className="py-2 px-3 text-right">Catering</th>
                              <th className="py-2 px-3 text-right">Total (INR)</th>
                              <th className="py-2 px-3">Fare Basis</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.06]">
                            {trainDetail.fares.map((fr) => (
                              <tr key={fr.fare_record_id} className="hover:bg-white/[0.03]">
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span className="font-mono font-semibold text-[#f5f3ef] mr-1.5">{fr.class_code}</span>
                                  <span className="text-[#f5f3ef]/62">{fr.passenger_class}</span>
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/80">
                                  {fr.fare_type === 'UNAVAILABLE' ? '—' : `₹${fr.base_fare}`}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                                  {fr.fare_type === 'UNAVAILABLE' ? '—' : `₹${fr.reservation_charge}`}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                                  {fr.fare_type === 'UNAVAILABLE' ? '—' : `₹${fr.superfast_charge}`}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                                  {fr.fare_type === 'UNAVAILABLE' ? '—' : `₹${fr.supplementary_charge}`}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                                  {fr.fare_type === 'UNAVAILABLE' ? '—' : `₹${fr.catering_charge}`}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#f5f3ef]">
                                  {fr.fare_type === 'UNAVAILABLE' ? '—' : `~₹${fr.total_fare.toLocaleString('en-IN')}`}
                                </td>
                                <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                                  <span
                                    className={
                                      fr.fare_type === 'UNAVAILABLE'
                                        ? 'text-[#f08a6b] font-medium'
                                        : 'text-[#e3c28d] font-medium'
                                    }
                                  >
                                    {fr.fare_type}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div className="px-3 py-2 bg-white/[0.035] border-t border-white/[0.07] text-[11px] text-[#f5f3ef]/55">
                          Pair: <span className="font-mono text-[#f5f3ef]/80">{trainDetail.fares[0].origin_station_code} → {trainDetail.fares[0].destination_station_code}</span>
                          {' · '}Distance: <span className="font-mono text-[#f5f3ef]/80">{trainDetail.fares[0].journey_distance_km ?? '—'} km</span>
                          {' · '}Quota: <span className="font-mono text-[#f5f3ef]/80">{trainDetail.fares[0].quota} ({trainDetail.fares[0].passenger_type})</span>
                          {' · '}Basis Date: <span className="font-mono text-[#f5f3ef]/80">{trainDetail.fares[0].fare_date}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'map' && (
                <div className="space-y-3">
                  <IndiaRailCanvasMap
                    points={geoPoints}
                    routeStops={trainDetail.stops}
                    hoveredStationCode={hoveredStationCode}
                    onSelectStation={onInspectStation}
                    height={440}
                  />
                  {trainDetail.stops.length > 0 && (
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1"
                      onMouseLeave={() => setHoveredStationCode(null)}
                    >
                      <span className="text-[11px] text-[#f5f3ef]/48 mr-1">Route stops:</span>
                      {trainDetail.stops.slice(0, 24).map((st) => (
                        <button
                          key={`${st.seq}-${st.code}`}
                          type="button"
                          onMouseEnter={() => setHoveredStationCode(st.code)}
                          onClick={() => onInspectStation(st.code)}
                          className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.10] text-[#f5f3ef]/75 hover:border-[#e3c28d]/55 hover:text-[#e3c28d] transition-colors cursor-pointer"
                        >
                          {st.code}
                        </button>
                      ))}
                      {trainDetail.stops.length > 24 && (
                        <span className="text-[11px] font-mono text-[#f5f3ef]/45">
                          +{trainDetail.stops.length - 24} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </SurfaceSecondary>
      </div>
    </div>
  );
};
