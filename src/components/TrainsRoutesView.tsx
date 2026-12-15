import React, { useEffect, useState, useCallback } from 'react';
import { Search, ChevronLeft, ChevronRight, ArrowRight, Radio, AlertTriangle, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';
import { RG_SPRING_LENS } from './MotionPrimitives';
import { IndiaRailCanvasMap } from './IndiaRailCanvasMap';
import { OperatingDaysStrip } from './OperatingDaysStrip';
import { FareForecastPanel } from './FareForecastPanel';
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
  onInspectStation: (code: string) => void;
  onTrackTrain?: (trainNumber: string) => void;
}

export const TrainsRoutesView: React.FC<TrainsRoutesViewProps> = ({
  overview,
  geoPoints,
  initialTrainNumber,
  onInspectStation,
  onTrackTrain
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [zoneFilter, setZoneFilter] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dayFilter, setDayFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [listData, setListData] = useState<{ total: number; totalPages: number; items: TrainRecord[] }>({
    total: 0,
    totalPages: 1,
    items: []
  });

  const [selectedTrainNumber, setSelectedTrainNumber] = useState<string>(initialTrainNumber || '12951');
  const [detailTab, setDetailTab] = useState<'timetable' | 'traversal' | 'skipped' | 'fares' | 'map'>('timetable');
  const [detailLoading, setDetailLoading] = useState(false);
  const [trainDetail, setTrainDetail] = useState<{
    train: TrainRecord;
    stops: RouteStopEnriched[];
    traversal: TraversalNode[];
    passing_stations: any[];
    passage_breakdown?: {
      officially_verified: number;
      source_timetable: number;
      corridor_inferred: number;
      unknown: number;
    };
    skipped_stations: SkippedStationRecord[];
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
      const json = await res.json();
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
          Trains, Timetables &amp; Dynamic Fare Forecast
        </h1>
        <p className="mt-1 text-sm text-[#f5f3ef]/62">
          Explore all {overview.quality_report.trains.normalized_count.toLocaleString()} Indian Railways services with
          24-hour IST timetables, passing stations, interactive route maps, and 60-day vs. Tatkal fare &amp; seat confirmation estimates.
        </p>
      </div>

      {/* Filter Bar */}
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
            placeholder="Search train number (12951, 22436, 04601), train name, or station..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md focus:outline-none focus:border-[#e3c28d]/60"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef]"
        >
          <option value="">All Train Types</option>
          {overview.train_types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={zoneFilter}
          onChange={(e) => {
            setZoneFilter(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef]"
        >
          <option value="">All Zones</option>
          {overview.zones.map((z) => (
            <option key={z.zone_code} value={z.zone_code}>
              {z.zone_code}
            </option>
          ))}
        </select>

        <select
          value={serviceType}
          onChange={(e) => {
            setServiceType(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef]"
        >
          <option value="">All Service Tiers</option>
          <option value="LONG_DISTANCE">Long-Distance Only (Excl. Suburban)</option>
          <option value="REGULAR">Regular Long-Distance (REGULAR)</option>
          <option value="LOCAL_SUBURBAN">Local &amp; Suburban (LOCAL_SUBURBAN)</option>
          <option value="SPECIAL">Special Services (SPECIAL / 0xxxx)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef]"
        >
          <option value="">All Operational States</option>
          <option value="ACTIVE">Active (2026 Verified Overlay)</option>
          <option value="HISTORICAL">Historical Baseline (2016–2017)</option>
        </select>

        <select
          value={dayFilter}
          onChange={(e) => {
            setDayFilter(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef]"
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

        {/* Quick Modern & Suburban Category Filters */}
        <div className="w-full pt-2.5 border-t border-white/[0.07] flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[#f5f3ef]/38 mr-1">Quick Views:</span>
          {(
            [
              { label: 'All Trains', type: '', status: '', svc: '', day: '' },
              { label: 'Verified Weekly Days', type: '', status: '', svc: '', day: 'verified_any' },
              { label: 'Long-Distance Only', type: '', status: '', svc: 'LONG_DISTANCE', day: '' },
              { label: 'Local & Suburban (LOCAL_SUBURBAN)', type: '', status: '', svc: 'LOCAL_SUBURBAN', day: '' },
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
                onClick={() => {
                  setTypeFilter(preset.type);
                  setStatusFilter(preset.status);
                  setServiceType(preset.svc);
                  setDayFilter(preset.day);
                  setPage(1);
                }}
                className={`relative px-2.5 py-1 text-[11px] font-medium rounded transition-colors duration-150 whitespace-nowrap ${
                  isSelected ? 'text-[#17161a]'
                    : 'bg-white/[0.06] text-[#f5f3ef]/78 hover:bg-white/[0.12]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="trains-quick-view-lens"
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 rounded bg-[#f3f0e8] shadow-xs"
                  />
                )}
                <span className="relative z-10">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Split Pane: Train List + Selected Train Dossier */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Train Catalog */}
        <div className="xl:col-span-5 hg-glass-flat rounded-2xl overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-white/[0.10] flex items-center justify-between text-xs text-[#f5f3ef]/50">
            <span className="font-mono tabular-nums">
              {loading ? 'Loading trains...' : `${listData.total.toLocaleString()} trains`}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums">
                {page} / {Math.max(1, listData.totalPages)}
              </span>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded disabled:opacity-40 hover:bg-white/[0.03]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= listData.totalPages}
                onClick={() => setPage((p) => Math.min(listData.totalPages, p + 1))}
                className="p-1 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded disabled:opacity-40 hover:bg-white/[0.03]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] max-h-[680px] overflow-y-auto">
            {listData.items.map((tr) => {
              const isSelected = tr.train_number === selectedTrainNumber;
              return (
                <button
                  key={tr.train_number}
                  type="button"
                  onClick={() => setSelectedTrainNumber(tr.train_number)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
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
                        tr.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#f5f3ef]/38'
                      }`}
                    >
                      {tr.train_status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-[#f5f3ef]/50">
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
            })}
          </div>
        </div>

        {/* Right: Train Route, Timetable & Skipped Stations Inspector */}
        <div className="xl:col-span-7 hg-glass-flat rounded-2xl p-5 space-y-4">
          {detailLoading && (
            <div className="py-16 text-center text-sm text-[#f5f3ef]/50">
              Loading route stops & analyzing corridor skipped stations for train {selectedTrainNumber}...
            </div>
          )}

          {trainDetail && !detailLoading && (
            <>
              <div className="pb-4 border-b border-white/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="font-semibold text-[#e3c28d]">{trainDetail.train.train_number}</span>
                    <span className="text-white/20">·</span>
                    <span className="text-[#f5f3ef]/62">{trainDetail.train.train_type}</span>
                    <span className="text-white/20">·</span>
                    <span className={trainDetail.train.service_type === 'LOCAL_SUBURBAN' ? 'text-[#e3c28d] font-medium' : 'text-[#f5f3ef]/62'}>
                      {trainDetail.train.service_type}
                    </span>
                    <span className="text-white/20">·</span>
                    <span className={trainDetail.train.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#e3c28d]'}>
                      {trainDetail.train.train_status} ({trainDetail.train.verification_status})
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-[#f5f3ef]/50">
                      Zone: {trainDetail.train.zone_code || 'Unmapped'} · Source: {trainDetail.train.source_id}
                    </span>
                    {onTrackTrain && (
                      <button
                        type="button"
                        onClick={() => onTrackTrain(trainDetail.train.train_number)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap shrink-0"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        Track Live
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

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#f5f3ef]/62 font-mono tabular-nums">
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

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#f5f3ef]/50">
                  <span className="font-medium text-[#f5f3ef]/62">Weekly Schedule:</span>
                  <OperatingDaysStrip
                    operatingDays={trainDetail.train.operating_days}
                    operatingDaysStatus={trainDetail.train.operating_days_status}
                    frequencyHint={trainDetail.train.frequency_hint}
                    showSourceLabel
                  />
                  {trainDetail.train.schedule_completeness && (
                    <span className="font-mono text-[11px] text-[#f5f3ef]/50">
                      · Timetable: {trainDetail.train.schedule_completeness.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
                {trainDetail.train.operating_days_source && (
                  <div className="mt-1 text-[11px] text-[#f5f3ef]/50">
                    Schedule Source: {trainDetail.train.operating_days_source}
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
                  <p className="mt-2 text-xs text-[#f5f3ef]/62 bg-white/[0.03] border border-white/[0.10] rounded px-3 py-2">
                    {trainDetail.train.remarks}
                  </p>
                )}
              </div>

              {/* Sub-navigation Tabs with Sliding Lens */}
              <div className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'timetable', label: `Scheduled Halts (${trainDetail.stops.length})` },
                    { id: 'traversal', label: `Full Corridor (${trainDetail.traversal?.length || trainDetail.stops.length})` },
                    { id: 'skipped', label: `Passing-Through (${trainDetail.skipped_stations.length})` },
                    { id: 'fares', label: `Fares & Forecast (${trainDetail.fare_forecast?.classes.length || trainDetail.fares?.length || 0})` },
                    { id: 'map', label: 'Corridor Map' }
                  ] as const
                ).map((tab) => {
                  const active = detailTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id)}
                      className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 ${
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
                <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[480px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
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
                          <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/50">{st.seq}</td>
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
                          <td className="py-2 px-3 font-mono text-[11px] text-[#f5f3ef]/50">{st.type}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/88">{st.arr || '--'}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/88">{st.dep || '--'}</td>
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
              )}

              {detailTab === 'traversal' && (
                <div className="space-y-2.5">
                  <div className="text-xs text-[#f5f3ef]/62 bg-white/[0.03] border border-white/[0.10] rounded-md p-3 leading-relaxed">
                    <strong>Corridor Traversal &amp; Evidence Tier Disclosure:</strong> Distinguishes{' '}
                    <span className="font-mono text-emerald-400 font-medium">SCHEDULED_HALT</span> passenger stops from{' '}
                    <span className="font-mono text-[#e3c28d] font-medium">CORRIDOR_INFERRED</span> non-stopping stations
                    reconstructed from stopping services on the same rail corridor.{' '}
                    <strong>Corridor inference is NOT officially confirmed physical Working Timetable (WTT) passage.</strong>
                    {trainDetail.passage_breakdown && (
                      <div className="mt-1.5 font-mono text-[11px] text-[#f5f3ef]/78 tabular-nums">
                        Evidence breakdown: {trainDetail.stops.length} scheduled stops ·{' '}
                        {trainDetail.passage_breakdown.officially_verified} official WTT ·{' '}
                        {trainDetail.passage_breakdown.source_timetable} source-timetable ·{' '}
                        {trainDetail.passage_breakdown.corridor_inferred} corridor-inferred ·{' '}
                        {trainDetail.passage_breakdown.unknown} unknown
                      </div>
                    )}
                  </div>
                  <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[460px]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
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
                              className={isStop ? 'bg-transparent hover:bg-white/[0.04]' : 'bg-white/[0.025] text-[#f5f3ef]/50 hover:bg-white/[0.05]'}
                            >
                              <td className="py-1.5 px-3 font-mono tabular-nums text-[#f5f3ef]/38">{n.seq}</td>
                              <td className="py-1.5 px-3">
                                <button
                                  type="button"
                                  onClick={() => onInspectStation(n.code)}
                                  className="inline-flex items-center gap-1.5 hover:text-[#e3c28d] text-left"
                                >
                                  <span className={`font-mono ${isStop ? 'font-semibold text-[#e3c28d]' : 'text-[#f5f3ef]/62'}`}>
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
                                <span
                                  className={
                                    isStop
                                      ? 'text-emerald-400 font-medium'
                                      : n.status === 'PASSING_THROUGH'
                                        ? 'text-[#e3c28d]'
                                        : 'text-[#e3c28d]'
                                  }
                                >
                                  {n.status}
                                </span>
                                {!isStop && n.passage_evidence_tier && (
                                  <div className="text-[10px] text-[#f5f3ef]/50">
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
                  <div className="text-xs text-[#f5f3ef]/62 bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded-md p-3 leading-relaxed">
                    <strong>Corridor-Inferred Passing-Through Stations (Not Confirmed Physical WTT):</strong>{' '}
                    Intermediate stations below were inferred by comparing consecutive scheduled halts against stopping
                    trains traversing the same rail section. They are explicitly tagged{' '}
                    <span className="font-mono text-[#e3c28d] font-medium">CORRIDOR_INFERRED</span> and never presented
                    as officially verified Working Timetable passage. Boarding and alighting are strictly prohibited.
                  </div>

                  {trainDetail.skipped_stations.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#f5f3ef]/50 border border-dashed border-white/[0.10] rounded-md">
                      No intermediate passing-through stations recorded for this service.
                    </div>
                  ) : (
                    <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[430px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
                          <tr>
                            <th className="py-2 px-3">#</th>
                            <th className="py-2 px-3">Passing Station</th>
                            <th className="py-2 px-3">Between Halts</th>
                            <th className="py-2 px-3">Pass (IST)</th>
                            <th className="py-2 px-3">Audit Source &amp; Method</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {trainDetail.skipped_stations.map((sk: any) => (
                            <tr key={`${sk.sequence_on_corridor}-${sk.station_code}`} className="hover:bg-white/[0.03]">
                              <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/50">
                                {sk.sequence_on_corridor}
                              </td>
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => onInspectStation(sk.station_code)}
                                  className="inline-flex items-center gap-1.5 hover:text-[#e3c28d]"
                                >
                                  <span className="font-mono font-semibold text-[#f5f3ef]">{sk.station_code}</span>
                                  <span className="text-[#f5f3ef]/78">{sk.station_name}</span>
                                  <ArrowRight className="w-3 h-3 text-[#f5f3ef]/38" />
                                </button>
                              </td>
                              <td className="py-2 px-3 font-mono text-[#f5f3ef]/62 whitespace-nowrap">
                                {sk.nearest_previous_halt_station} → {sk.nearest_next_halt_station}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-[#f5f3ef]/78">
                                {sk.passing_time || '—'}
                              </td>
                              <td className="py-2 px-3 text-[#f5f3ef]/62">
                                <div className="font-mono text-[11px] text-[#e3c28d]">{sk.confidence_level}</div>
                                <div className="text-[11px] text-[#f5f3ef]/50 mt-0.5">{sk.inference_method}</div>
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
                      <div className="text-xs font-medium text-[#f5f3ef]/78">
                        Persisted IRCA Base Tariff Component Breakdown (Standard General Quota)
                      </div>
                      <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-white/[0.03] border-b border-white/[0.10] text-[#f5f3ef]/50">
                          <tr>
                            <th className="py-2 px-3">Class</th>
                            <th className="py-2 px-3 text-right">Base</th>
                            <th className="py-2 px-3 text-right">Res.</th>
                            <th className="py-2 px-3 text-right">SF</th>
                            <th className="py-2 px-3 text-right">GST / Supp</th>
                            <th className="py-2 px-3 text-right">Catering</th>
                            <th className="py-2 px-3 text-right">Total (INR)</th>
                            <th className="py-2 px-3">Fare Type</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {trainDetail.fares.map((fr) => (
                            <tr key={fr.fare_record_id} className="hover:bg-white/[0.03]">
                              <td className="py-2 px-3 whitespace-nowrap">
                                <span className="font-mono font-semibold text-[#f5f3ef] mr-1.5">{fr.class_code}</span>
                                <span className="text-[#f5f3ef]/62">{fr.passenger_class}</span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/78">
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
                                {fr.fare_type === 'UNAVAILABLE' ? '—' : `₹${fr.total_fare.toLocaleString()}`}
                              </td>
                              <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                                <span
                                  className={
                                    fr.fare_type === 'APPROXIMATE_FARE'
                                      ? 'text-[#e3c28d] font-medium'
                                      : fr.fare_type === 'UNAVAILABLE'
                                        ? 'text-[#f08a6b] font-medium'
                                        : 'text-[#e3c28d]'
                                  }
                                >
                                  {fr.fare_type}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="px-3 py-2 bg-white/[0.035] border-t border-white/[0.07] text-[11px] text-[#f5f3ef]/50">
                        Pair: <span className="font-mono text-[#f5f3ef]/78">{trainDetail.fares[0].origin_station_code} → {trainDetail.fares[0].destination_station_code}</span>
                        {' · '}Distance: <span className="font-mono text-[#f5f3ef]/78">{trainDetail.fares[0].journey_distance_km ?? '—'} km</span>
                        {' · '}Quota: <span className="font-mono text-[#f5f3ef]/78">{trainDetail.fares[0].quota} ({trainDetail.fares[0].passenger_type})</span>
                        {' · '}Verified: <span className="font-mono text-[#f5f3ef]/78">{trainDetail.fares[0].fare_date}</span>
                      </div>
                    </div>
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'map' && (
                <IndiaRailCanvasMap
                  points={geoPoints}
                  routeStops={trainDetail.stops}
                  onSelectStation={onInspectStation}
                  height={440}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
