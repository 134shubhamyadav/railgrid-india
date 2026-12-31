import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeftRight,
  Search,
  ArrowUpRight,
  MapPin,
  Radio,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Map as MapIcon,
  List,
  Layers,
  Bookmark,
  Printer,
  Compass,
  TrainFront
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import {
  formatMinutes,
  type AverageFareClassSummary,
  type BookingApplicabilityMode,
  type ForecastQuota,
  type OverviewResponse
} from '../types/railway';
import {
  JourneyRouteLeafletMap,
  type JourneyPathPayload
} from './JourneyRouteLeafletMap';
import { RG_EASE_SETTLE, RG_SPRING_LENS, RG_SPRING_TACTILE } from './MotionPrimitives';
import { OperatingDaysStrip } from './OperatingDaysStrip';
import { PlannerCorridorSection, type PlannerCorridorPayload } from './PlannerCorridorSection';
import { StationAutocompleteInput } from './StationAutocompleteInput';
import { QuickFareCalculatorWidget } from './QuickFareCalculatorWidget';
import { PrintableItineraryModal, type PrintableItineraryPayload } from './PrintableItineraryModal';
import { TravelTimeExplorerPanel } from './TravelTimeExplorerPanel';
import { SuburbanCorridorsPanel } from './SuburbanCorridorsPanel';
import { useBookmarks } from '../hooks/useBookmarks';
import { SurfacePrimary, SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';
import { MethodologyHint } from './ui/tooltip';

interface JourneyPlannerViewProps {
  overview: OverviewResponse;
  initialSearch?: {
    from: string;
    to: string;
    daysAhead: number;
    quota: 'GN' | 'TQ';
    nonce: number;
  } | null;
  onSearchExecuted?: (from: string, to: string, daysAhead: number, quota: 'GN' | 'TQ') => void;
  onInspectTrain: (trainNumber: string) => void;
  onInspectStation: (code: string) => void;
  onTrackTrain?: (trainNumber: string) => void;
}

interface PlannerClassForecastSummary {
  class_code: string;
  estimated_total_fare: number;
  fare_delta_vs_60d: number;
}

interface PlannerBookingForecast {
  applicability_mode: BookingApplicabilityMode;
  confirmation_chance_pct: number | null;
  expected_status: string;
  days_ahead: number;
  effective_quota: ForecastQuota;
  classes: PlannerClassForecastSummary[];
}

interface PlannerDirectTrain {
  train_number: string;
  train_name: string;
  train_type: string;
  train_status: string;
  classes?: string[];
  operating_days: string[];
  operating_days_status?: string | null;
  frequency_hint?: string | null;
  departure_time: string | null;
  arrival_time: string | null;
  board_station_code: string;
  alight_station_code: string;
  day_diff: number;
  leg_travel_mins: number | null;
  intermediate_stops: number;
  passing_through_count?: number;
  booking_forecast?: PlannerBookingForecast | null;
}

interface PlannerTransferLeg {
  train_number: string;
  train_name: string;
  departure: string | null;
  arrival: string | null;
}

interface PlannerTransferOption {
  transfer_station_code: string;
  transfer_station_name: string;
  total_journey_mins: number | null;
  transfer_wait_mins: number | null;
  leg1: PlannerTransferLeg;
  leg2: PlannerTransferLeg;
}

interface PlannerPassingTrain {
  train_number: string;
  train_name: string;
  origin_code: string;
  destination_code: string;
  train_type: string;
  from_status: string;
  from_time: string | null;
  to_status: string;
  to_time: string | null;
  reason: string;
}

interface PlannerSearchPayload {
  from: { station_code: string; station_name: string };
  to: { station_code: string; station_name: string };
  direct_count: number;
  transfer_count: number;
  passing_through_count: number;
  direct: PlannerDirectTrain[];
  transfers: PlannerTransferOption[];
  passing_through_trains: PlannerPassingTrain[];
  boarding_validation?: {
    non_passenger_warning?: string | null;
    resolved_weekday?: string | null;
    travel_date?: string | null;
    excluded_by_operating_day: number;
  };
  average_fares?: {
    fare_records_matched: number;
    coverage_note: string;
    classes: AverageFareClassSummary[];
  };
}

interface PlannerSectionRow {
  from_code: string;
  from_name: string;
  to_code: string;
  to_name: string;
  combined_trains: number;
  sample_trains: string[];
}

const PRESET_CORRIDORS = [
  { label: 'MMCT → NDLS', from: 'MMCT', to: 'NDLS' },
  { label: 'CSMT → NZM', from: 'CSMT', to: 'NZM' },
  { label: 'HWH → NDLS', from: 'HWH', to: 'NDLS' },
  { label: 'NDLS → BSB', from: 'NDLS', to: 'BSB' },
  { label: 'CCG → VR (Mumbai WR)', from: 'CCG', to: 'VR' },
  { label: 'CSMT → KYN (Mumbai CR)', from: 'CSMT', to: 'KYN' },
  { label: 'HWH → BDC (Kolkata ER)', from: 'HWH', to: 'BDC' },
  { label: 'PUNE → LNL (Pune Local)', from: 'PUNE', to: 'LNL' }
];

type SortOption = 'fastest' | 'fewest_stops' | 'earliest';

type ActiveMapSelection =
  | { kind: 'DIRECT'; trainNumber: string; from: string; to: string }
  | { kind: 'TRANSFER'; leg1Train: string; transferCode: string; leg2Train: string; from: string; to: string };

export const JourneyPlannerView: React.FC<JourneyPlannerViewProps> = ({
  overview,
  initialSearch,
  onSearchExecuted,
  onInspectTrain,
  onInspectStation,
  onTrackTrain
}) => {
  const [fromCode, setFromCode] = useState(initialSearch?.from || '');
  const [toCode, setToCode] = useState(initialSearch?.to || '');
  const [swapCount, setSwapCount] = useState(0);
  const [travelDate, setTravelDate] = useState('');
  const [bookingDaysAhead, setBookingDaysAhead] = useState<number>(initialSearch?.daysAhead ?? 60);
  const [bookingQuota, setBookingQuota] = useState<'GN' | 'TQ'>(initialSearch?.quota ?? 'GN');
  const [trainType, setTrainType] = useState('');
  const [departAfter, setDepartAfter] = useState('');
  const [arriveBefore, setArriveBefore] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('fastest');
  const [includeTransfers, setIncludeTransfers] = useState(true);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlannerSearchPayload | null>(null);
  const [sections, setSections] = useState<PlannerSectionRow[]>([]);

  const [activeSelection, setActiveSelection] = useState<ActiveMapSelection | null>(null);
  const [pathData, setPathData] = useState<JourneyPathPayload | null>(null);
  const [pathLoading, setPathLoading] = useState(false);

  const [corridorData, setCorridorData] = useState<PlannerCorridorPayload | null>(null);
  const [corridorLoading, setCorridorLoading] = useState(false);
  const [corridorFilter, setCorridorFilter] = useState<'ALL' | 'HALTS' | 'PASSING'>('ALL');
  const [showPassingTrains, setShowPassingTrains] = useState(false);
  const [hoveredStationCode, setHoveredStationCode] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'all' | 'map' | 'list'>('all');
  const [plannerMode, setPlannerMode] = useState<'search' | 'explore' | 'suburban'>('search');
  const [printableItinerary, setPrintableItinerary] = useState<PrintableItineraryPayload | null>(null);
  const { isTripSaved, toggleTrip } = useBookmarks();

  const activeAdvancedCount =
    (trainType ? 1 : 0) +
    (travelDate ? 1 : 0) +
    (departAfter ? 1 : 0) +
    (arriveBefore ? 1 : 0) +
    (sortBy !== 'fastest' ? 1 : 0) +
    (!includeTransfers ? 1 : 0);

  const loadCorridorAnalysis = useCallback(async (from: string, to: string, trainNumber: string) => {
    setCorridorLoading(true);
    try {
      const params = new URLSearchParams({ from, to, trainNumber });
      const res = await fetch(`/api/corridor/analyze?${params.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as PlannerCorridorPayload;
        setCorridorData(json);
      } else {
        setCorridorData(null);
      }
    } catch {
      setCorridorData(null);
    } finally {
      setCorridorLoading(false);
    }
  }, []);

  const loadRailPath = useCallback(
    async (sel: ActiveMapSelection) => {
      setActiveSelection(sel);
      setPathLoading(true);
      if (sel.kind === 'DIRECT') {
        loadCorridorAnalysis(sel.from, sel.to, sel.trainNumber);
      } else {
        setCorridorData(null);
      }
      try {
        const params = new URLSearchParams({ from: sel.from, to: sel.to });
        if (sel.kind === 'DIRECT') {
          params.set('trainNumber', sel.trainNumber);
        } else {
          params.set('leg1Train', sel.leg1Train);
          params.set('transferCode', sel.transferCode);
          params.set('leg2Train', sel.leg2Train);
        }
        const res = await fetch(`/api/journey/path?${params.toString()}`);
        if (res.ok) {
          const json = (await res.json()) as JourneyPathPayload;
          setPathData(json);
        }
      } catch (err) {
        console.error('Failed to load rail path geometry', err);
      } finally {
        setPathLoading(false);
      }
    },
    [loadCorridorAnalysis]
  );

  const runSearch = useCallback(
    async (
      f = fromCode,
      t = toCode,
      daysOverride?: number,
      quotaOverride?: 'GN' | 'TQ'
    ) => {
      const cleanFrom = f.trim().toUpperCase();
      const cleanTo = t.trim().toUpperCase();
      if (!cleanFrom || !cleanTo) {
        setError('Please enter both an origin and destination station.');
        return;
      }
      setSearching(true);
      setError(null);
      setCorridorData(null);
      const effDays = daysOverride ?? bookingDaysAhead;
      const effQuota = quotaOverride ?? bookingQuota;
      try {
        const params = new URLSearchParams({
          from: cleanFrom,
          to: cleanTo,
          sortBy,
          includeTransfers: String(includeTransfers),
          daysAhead: String(effDays),
          quota: effQuota
        });
        if (trainType) params.set('type', trainType);
        if (travelDate) params.set('date', travelDate);
        if (departAfter) params.set('departAfter', departAfter);
        if (arriveBefore) params.set('arriveBefore', arriveBefore);
        const res = await fetch(`/api/journey/search?${params.toString()}`);
        const json = (await res.json()) as PlannerSearchPayload & { error?: string };
        if (!res.ok) {
          setError(json.error || 'Search failed');
          setResult(null);
          setPathData(null);
          setActiveSelection(null);
        } else {
          setResult(json);
          onSearchExecuted?.(cleanFrom, cleanTo, effDays, effQuota);
          if (json.direct && json.direct.length > 0) {
            loadRailPath({
              kind: 'DIRECT',
              trainNumber: json.direct[0].train_number,
              from: cleanFrom,
              to: cleanTo
            });
          } else if (json.transfers && json.transfers.length > 0) {
            const tf = json.transfers[0];
            loadRailPath({
              kind: 'TRANSFER',
              leg1Train: tf.leg1.train_number,
              transferCode: tf.transfer_station_code,
              leg2Train: tf.leg2.train_number,
              from: cleanFrom,
              to: cleanTo
            });
          } else {
            setPathData(null);
            setActiveSelection(null);
          }
        }
      } catch {
        setError('Unable to reach railway route query engine.');
      } finally {
        setSearching(false);
      }
    },
    [
      fromCode,
      toCode,
      bookingDaysAhead,
      bookingQuota,
      sortBy,
      includeTransfers,
      trainType,
      travelDate,
      departAfter,
      arriveBefore,
      loadRailPath,
      onSearchExecuted
    ]
  );

  useEffect(() => {
    if (initialSearch?.from && initialSearch?.to) {
      setFromCode(initialSearch.from);
      setToCode(initialSearch.to);
      setBookingDaysAhead(initialSearch.daysAhead);
      setBookingQuota(initialSearch.quota);
      runSearch(initialSearch.from, initialSearch.to, initialSearch.daysAhead, initialSearch.quota);
    }
    fetch('/api/graph/sections?limit=25')
      .then((r) => r.json())
      .then((j: { items?: PlannerSectionRow[] }) => setSections(j.items || []))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSearch?.nonce]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-white/[0.10] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef] text-balance">
            Journey Planner, Route Map &amp; Fare Estimator
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#f5f3ef]/68 max-w-3xl leading-relaxed">
            Compare direct trains and 1-transfer interchanges between any two Indian stations, explore destinations by travel hours,
            and browse city suburban commuter corridors.
          </p>
        </div>

        <div className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/[0.10] self-start lg:self-auto overflow-x-auto max-w-full">
          {(
            [
              { id: 'search', label: 'Route Search', icon: Search },
              { id: 'explore', label: 'Travel-Time Explorer', icon: Compass },
              { id: 'suburban', label: 'Suburban Commuter', icon: TrainFront }
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = plannerMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setPlannerMode(mode.id)}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-[#17161a]' : 'text-[#f5f3ef]/70 hover:text-[#f5f3ef]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="planner-mode-lens"
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#f3f0e8] rounded-full"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {plannerMode === 'explore' ? (
        <TravelTimeExplorerPanel
          defaultOrigin={fromCode || 'NDLS'}
          onLaunchRoute={(from, to) => {
            setPlannerMode('search');
            setFromCode(from);
            setToCode(to);
            runSearch(from, to);
          }}
          onInspectStation={onInspectStation}
          onInspectTrain={onInspectTrain}
        />
      ) : plannerMode === 'suburban' ? (
        <SuburbanCorridorsPanel
          onLaunchRoute={(from, to) => {
            setPlannerMode('search');
            setFromCode(from);
            setToCode(to);
            runSearch(from, to);
          }}
          onInspectTrain={onInspectTrain}
          onInspectStation={onInspectStation}
        />
      ) : (
      <>
      {/* Primary Journey Search Controls + Progressive Advanced Filters */}
      <SurfacePrimary
        as="form"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          runSearch();
        }}
        className="rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <StationAutocompleteInput
              id="planner-from"
              label="From Station"
              value={fromCode}
              onChange={(code) => setFromCode(code)}
              placeholder="Origin station or code"
            />
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={() => {
                const a = fromCode;
                setFromCode(toCode);
                setToCode(a);
                setSwapCount((c) => c + 1);
              }}
              aria-label="Swap origin and destination"
              className="rg-cta h-[38px] w-[38px] inline-flex items-center justify-center bg-black/45 text-[#f5f3ef]/70 border border-white/[0.12] rounded-md hover:bg-white/[0.04] hover:border-white/25 hover:text-[#f5f3ef]"
            >
              <motion.span
                animate={{ rotate: swapCount * 180 }}
                transition={RG_SPRING_TACTILE}
                className="inline-flex"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </motion.span>
            </button>
          </div>

          <div className="md:col-span-4">
            <StationAutocompleteInput
              id="planner-to"
              label="To Station"
              value={toCode}
              onChange={(code) => setToCode(code)}
              placeholder="Destination station or code"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={searching}
              className="rg-cta flex-1 inline-flex items-center justify-center gap-1.5 px-4 h-[38px] text-xs font-medium hg-paper-cta rounded-full whitespace-nowrap disabled:opacity-60"
            >
              <Search className="w-3.5 h-3.5" />
              {searching ? 'Searching...' : 'Find Routes'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              aria-expanded={showAdvancedFilters}
              className={`inline-flex items-center gap-1.5 px-3 h-[38px] text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                showAdvancedFilters || activeAdvancedCount > 0
                  ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                  : 'bg-black/45 border-white/[0.12] text-[#f5f3ef]/75 hover:border-white/25'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}</span>
              {showAdvancedFilters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Booking Window Quick Strip + Corridors */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.08] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#f5f3ef]/55 inline-flex items-center gap-1">
              <span>Forecast Window:</span>
              <MethodologyHint
                label="Explain booking window"
                content="Adjusts estimated advance vs. Tatkal fare multipliers and heuristic wait-list confirmation probability."
              />
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-white/[0.06] rounded-full">
              {(
                [
                  { label: '60d Ahead', days: 60, q: 'GN' as const },
                  { label: '30d Ahead', days: 30, q: 'GN' as const },
                  { label: '7d Ahead', days: 7, q: 'GN' as const },
                  { label: '1d (Tatkal)', days: 1, q: 'TQ' as const }
                ]
              ).map((h) => {
                const active = !travelDate && bookingDaysAhead === h.days && bookingQuota === h.q;
                return (
                  <button
                    key={h.label}
                    type="button"
                    onClick={() => {
                      setTravelDate('');
                      setBookingDaysAhead(h.days);
                      setBookingQuota(h.q);
                      if (fromCode.trim() && toCode.trim()) {
                        runSearch(fromCode, toCode, h.days, h.q);
                      }
                    }}
                    className={`relative px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 ${
                      active ? 'text-[#17161a]' : 'text-[#f5f3ef]/68 hover:text-[#f5f3ef]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="planner-booking-window-lens"
                        transition={RG_SPRING_LENS}
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#f3f0e8] rounded-full"
                      />
                    )}
                    <span className="relative z-10">{h.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#f5f3ef]/45">Quick Corridors:</span>
            {PRESET_CORRIDORS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => {
                  setFromCode(c.from);
                  setToCode(c.to);
                  runSearch(c.from, c.to);
                }}
                className="px-2 py-1 font-mono text-[11px] bg-white/[0.06] hover:bg-white/[0.12] text-[#f5f3ef]/80 rounded transition-colors whitespace-nowrap"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Progressive Disclosure Advanced Filters */}
        <AnimatePresence initial={false}>
          {showAdvancedFilters && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto', transition: { duration: 0.18, ease: RG_EASE_SETTLE } }}
              exit={{ opacity: 0, height: 0, transition: { duration: 0.14 } }}
              className="overflow-hidden"
            >
              <div className="pt-3 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
                <div>
                  <label htmlFor="planner-train-type" className="block text-[11px] text-[#f5f3ef]/62 mb-1">
                    Train Category
                  </label>
                  <select
                    id="planner-train-type"
                    value={trainType}
                    onChange={(e) => setTrainType(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select"
                  >
                    <option value="">All Categories</option>
                    {overview.train_types.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="planner-travel-date" className="block text-[11px] text-[#f5f3ef]/62 mb-1">
                    Specific Travel Date
                  </label>
                  <input
                    id="planner-travel-date"
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="planner-depart-after" className="block text-[11px] text-[#f5f3ef]/62 mb-1">
                    Depart After (IST)
                  </label>
                  <input
                    id="planner-depart-after"
                    type="time"
                    value={departAfter}
                    onChange={(e) => setDepartAfter(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="planner-arrive-before" className="block text-[11px] text-[#f5f3ef]/62 mb-1">
                    Arrive Before (IST)
                  </label>
                  <input
                    id="planner-arrive-before"
                    type="time"
                    value={arriveBefore}
                    onChange={(e) => setArriveBefore(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="planner-sort-by" className="block text-[11px] text-[#f5f3ef]/62 mb-1">
                    Rank Results By
                  </label>
                  <select
                    id="planner-sort-by"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="w-full px-2.5 py-2 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-xs"
                  >
                    <option value="fastest">Shortest Travel Time</option>
                    <option value="fewest_stops">Fewest Stops</option>
                    <option value="earliest">Earliest Departure</option>
                  </select>
                </div>

                <div className="flex items-center pb-2">
                  <label htmlFor="planner-include-transfers" className="flex items-center gap-2 text-[#f5f3ef]/80 cursor-pointer">
                    <input
                      id="planner-include-transfers"
                      type="checkbox"
                      checked={includeTransfers}
                      onChange={(e) => setIncludeTransfers(e.target.checked)}
                      className="rounded border-white/20"
                    />
                    <span>1-transfer interchanges</span>
                  </label>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </SurfacePrimary>

      {error && (
        <StatusBanner variant="danger" title="Route Query Error">
          {error}
        </StatusBanner>
      )}

      {/* Synced Multi-Class Fare Estimation Calculator */}
      <QuickFareCalculatorWidget
        instanceId="planner"
        syncedFromCode={fromCode}
        syncedToCode={toCode}
        compact
      />

      {/* Mobile Map vs Results Switcher */}
      <div className="md:hidden flex items-center justify-between gap-2">
        <span className="text-xs text-[#f5f3ef]/55">Layout View</span>
        <div className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/[0.10]">
          {(
            [
              { id: 'all', label: 'Both', icon: Layers },
              { id: 'map', label: 'Map', icon: MapIcon },
              { id: 'list', label: 'Results', icon: List }
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = mobilePane === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMobilePane(opt.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#f3f0e8] text-[#17161a]' : 'text-[#f5f3ef]/70 hover:text-[#f5f3ef]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Leaflet Rail Path Map */}
      <div className={mobilePane === 'list' ? 'hidden md:block' : ''}>
        <JourneyRouteLeafletMap
          pathData={pathData}
          loading={pathLoading}
          hoveredStationCode={hoveredStationCode}
          onInspectStation={onInspectStation}
          onInspectTrain={onInspectTrain}
        />
      </div>

      {!result && !searching && (
        <SurfaceSecondary className="rounded-2xl p-5 text-xs sm:text-sm text-[#f5f3ef]/68 flex flex-wrap items-center justify-between gap-2">
          <span>
            Enter an origin and destination station above (or select a quick corridor) to compute direct trains, 1-transfer interchanges, modeled IRCA fare ranges, and timetable-reconstructed paths.
          </span>
        </SurfaceSecondary>
      )}

      {result?.boarding_validation?.non_passenger_warning && (
        <StatusBanner variant="danger" title="Boarding Validation Blocked">
          {result.boarding_validation.non_passenger_warning}
        </StatusBanner>
      )}

      {/* Search Results */}
      {result && (
        <div className={`space-y-6 ${mobilePane === 'map' ? 'hidden md:block' : ''}`}>
          <StatusBanner variant="warning" title="Modeled IRCA Fares & Heuristic Confirmation Odds">
            Displayed fares use IRCA telescopic distance slabs and stored reference tables (0 live IRCTC fares). Confirmation percentages are statistical heuristics based on station traffic density and advance window — verify live fares and seat availability on IRCTC before booking.
          </StatusBanner>

          {/* Average Fare Between Stations */}
          {result.average_fares && (
            <SurfaceSecondary as="section" className="rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-white/[0.07]">
                <div>
                  <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                    Estimated Fare Summary: {result.from.station_code} → {result.to.station_code}
                  </h2>
                  <p className="text-xs text-[#f5f3ef]/55 mt-0.5">{result.average_fares.coverage_note}</p>
                </div>
                <span className="font-mono text-xs text-[#f5f3ef]/55 tabular-nums">
                  {result.average_fares.fare_records_matched} matched O-D record(s)
                </span>
              </div>

              {result.average_fares.classes.length === 0 ? (
                <div className="text-xs text-[#f5f3ef]/68 bg-white/[0.03] border border-white/[0.10] rounded-md px-3.5 py-3">
                  <span className="font-mono font-semibold text-[#e3c28d] mr-2">UNAVAILABLE</span>
                  No verified station-to-station fare or intermediate railway km exists for{' '}
                  <span className="font-mono">{result.from.station_code} → {result.to.station_code}</span>.
                  Intermediate fares are never proportionally fabricated from full-route totals.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/55 font-medium">
                        <th className="py-2.5 px-3">Class</th>
                        <th className="py-2.5 px-3 text-right">Est. Avg Fare</th>
                        <th className="py-2.5 px-3 text-right">Range</th>
                        <th className="py-2.5 px-3 text-right">Trains / Records</th>
                        <th className="py-2.5 px-3">Fare Basis</th>
                        <th className="py-2.5 px-3">Methodology &amp; Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {result.average_fares.classes.map((fc) => (
                        <tr key={`${fc.class_code}-${fc.fare_type}`} className="hover:bg-white/[0.03]">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono font-semibold text-[#f5f3ef] mr-1.5">{fc.class_code}</span>
                            <span className="text-[#f5f3ef]/68">{fc.passenger_class}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#f5f3ef]">
                            {fc.average_fare !== null ? `~₹${fc.average_fare.toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/68 whitespace-nowrap">
                            {fc.min_fare === fc.max_fare
                              ? `~₹${fc.min_fare?.toLocaleString('en-IN')}`
                              : `₹${fc.min_fare?.toLocaleString('en-IN')} – ₹${fc.max_fare?.toLocaleString('en-IN')}`}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                            {fc.trains_included} / {fc.fare_records_used}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            <span className="text-[#e3c28d] font-medium">{fc.fare_type}</span>
                          </td>
                          <td className="py-2.5 px-3 text-[#f5f3ef]/55">
                            <span>{fc.fare_methodology}</span>
                            <span className="font-mono text-[11px] text-[#f5f3ef]/40 ml-2">({fc.last_verified_date})</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SurfaceSecondary>
          )}

          {/* Direct Trains */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                  Direct Passenger Trains: {result.from.station_code} ({result.from.station_name}) → {result.to.station_code} ({result.to.station_name})
                </h2>
                <p className="text-xs text-[#f5f3ef]/55">
                  Only trains with verified passenger stops at both origin and destination are listed. Select any row to plot its timetable-reconstructed path.
                  {result.boarding_validation?.resolved_weekday && (
                    <span className="ml-1 font-mono text-[#e3c28d]">
                      · Date filter: {result.boarding_validation.travel_date} ({result.boarding_validation.resolved_weekday}
                      {result.boarding_validation.excluded_by_operating_day > 0
                        ? `, ${result.boarding_validation.excluded_by_operating_day} non-running service(s) excluded`
                        : ''}
                      )
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const added = toggleTrip({
                      fromCode: result.from.station_code,
                      fromName: result.from.station_name,
                      toCode: result.to.station_code,
                      toName: result.to.station_name
                    });
                    toast.success(
                      added
                        ? `Saved route ${result.from.station_code} → ${result.to.station_code}`
                        : `Removed route ${result.from.station_code} → ${result.to.station_code}`
                    );
                  }}
                  aria-pressed={isTripSaved(result.from.station_code, result.to.station_code)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                    isTripSaved(result.from.station_code, result.to.station_code)
                      ? 'bg-[#e3c28d]/15 border-[#e3c28d]/45 text-[#e3c28d]'
                      : 'bg-white/[0.04] border-white/[0.12] text-[#f5f3ef]/75 hover:text-[#f5f3ef]'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      isTripSaved(result.from.station_code, result.to.station_code) ? 'fill-current' : ''
                    }`}
                  />
                  <span>
                    {isTripSaved(result.from.station_code, result.to.station_code) ? 'Route Saved' : 'Save Route'}
                  </span>
                </button>
                <span className="font-mono text-xs text-[#f5f3ef]/55 tabular-nums">
                  {result.direct_count} valid direct service(s)
                </span>
              </div>
            </div>

            <SurfaceSecondary className="rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/55 font-medium">
                    <th className="py-2.5 px-3.5">Train</th>
                    <th className="py-2.5 px-3.5">Departure</th>
                    <th className="py-2.5 px-3.5">Arrival</th>
                    <th className="py-2.5 px-3.5 text-right">Duration</th>
                    <th className="py-2.5 px-3.5 text-right">Halts / Passes</th>
                    <th className="py-2.5 px-3.5">Est. Fare &amp; Odds</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {result.direct.map((tr) => {
                    const isMapped =
                      activeSelection?.kind === 'DIRECT' && activeSelection.trainNumber === tr.train_number;
                    const bf = tr.booking_forecast;
                    const isUnres = bf?.applicability_mode === 'UNRESERVED_ONLY';
                    const chancePct = bf?.confirmation_chance_pct ?? null;
                    const chanceClass =
                      chancePct === null
                        ? 'text-[#f5f3ef]/38'
                        : chancePct >= 75
                        ? 'text-emerald-400'
                        : chancePct >= 32
                        ? 'text-[#e3c28d]'
                        : 'text-[#f08a6b]';
                    const selectDirectTrain = () =>
                      loadRailPath({
                        kind: 'DIRECT',
                        trainNumber: tr.train_number,
                        from: result.from.station_code,
                        to: result.to.station_code
                      });

                    return (
                      <tr
                        key={tr.train_number}
                        tabIndex={0}
                        onClick={selectDirectTrain}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectDirectTrain();
                          }
                        }}
                        aria-selected={isMapped}
                        className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e3c28d] ${
                          isMapped ? 'bg-[#e3c28d]/[0.12]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-2.5 px-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#e3c28d]">{tr.train_number}</span>
                            <span className="font-medium text-[#f5f3ef]">{tr.train_name}</span>
                          </div>
                          <div className="text-[11px] text-[#f5f3ef]/55 mt-0.5">
                            {tr.train_type}
                            {tr.classes?.length ? ` · ${tr.classes.join(', ')}` : ''}
                          </div>
                          <div className="mt-1">
                            <OperatingDaysStrip
                              operatingDays={tr.operating_days}
                              operatingDaysStatus={tr.operating_days_status}
                              frequencyHint={tr.frequency_hint}
                              compact
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono tabular-nums text-[#f5f3ef]/90">
                          <div>{tr.departure_time || '--'}</div>
                          <div className="text-[11px] text-[#f5f3ef]/45">{tr.board_station_code}</div>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono tabular-nums text-[#f5f3ef]/90">
                          <div>
                            {tr.arrival_time || '--'}
                            {tr.day_diff > 0 && <span className="ml-1 text-[10px] text-[#f5f3ef]/55">+{tr.day_diff}d</span>}
                          </div>
                          <div className="text-[11px] text-[#f5f3ef]/45">{tr.alight_station_code}</div>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef] font-medium">
                          {formatMinutes(tr.leg_travel_mins)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef]/62 whitespace-nowrap">
                          <span className="text-[#f5f3ef] font-medium">{tr.intermediate_stops}</span>
                          <span className="text-white/20 mx-1">/</span>
                          <span className="text-[#f5f3ef]/55">{tr.passing_through_count ?? 0}</span>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] tabular-nums text-[#f5f3ef]/80">
                          {bf && bf.classes && bf.classes.length > 0 ? (
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                                {bf.classes.slice(0, 3).map((c) => (
                                  <span key={c.class_code} className="whitespace-nowrap">
                                    <span className="text-[#f5f3ef]/45">{c.class_code}:</span>~₹{c.estimated_total_fare.toLocaleString('en-IN')}
                                    {c.fare_delta_vs_60d > 0 && (
                                      <span className="text-[10px] text-[#e3c28d] ml-0.5">
                                        (+₹{c.fare_delta_vs_60d})
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                              <div className="text-[10px] flex items-center gap-1.5">
                                {isUnres ? (
                                  <span className="text-[#f5f3ef]/55">Walk-in UTS · Tatkal N/A</span>
                                ) : (
                                  <>
                                    <span className={`font-semibold ${chanceClass}`}>
                                      ~{chancePct}% ({bf.expected_status})
                                    </span>
                                    <span className="text-[#f5f3ef]/45">
                                      · {bf.days_ahead}d {bf.effective_quota}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#f5f3ef]/45">Unavail.</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px]">
                          <span className={tr.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#e3c28d]'}>
                            {tr.train_status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span className={`font-mono text-[11px] ${isMapped ? 'text-[#e3c28d] font-semibold' : 'text-[#f5f3ef]/45'}`}>
                              {isMapped ? 'On Map' : 'Map Path'}
                            </span>
                            {onTrackTrain && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onTrackTrain(tr.train_number);
                                }}
                                title="Open in Train Tracker"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-[#e3c28d] hover:bg-[#e3c28d]/[0.12] rounded transition-colors"
                              >
                                <Radio className="w-3 h-3" />
                                Track
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPrintableItinerary({
                                  kind: 'DIRECT',
                                  fromCode: result.from.station_code,
                                  fromName: result.from.station_name,
                                  toCode: result.to.station_code,
                                  toName: result.to.station_name,
                                  trainNumber: tr.train_number,
                                  trainName: tr.train_name,
                                  trainType: tr.train_type,
                                  departureTime: tr.departure_time,
                                  arrivalTime: tr.arrival_time,
                                  dayDiff: tr.day_diff,
                                  durationMins: tr.leg_travel_mins,
                                  intermediateStops: tr.intermediate_stops,
                                  operatingDays: tr.operating_days || [],
                                  classes: tr.classes || [],
                                  fareSamples: (tr.booking_forecast?.classes || []).slice(0, 4).map((c) => ({
                                    class_code: c.class_code,
                                    estimated_total_fare: c.estimated_total_fare
                                  }))
                                });
                              }}
                              aria-label={`Print or share itinerary for ${tr.train_number} ${tr.train_name}`}
                              title="Share or Print Journey Slip"
                              className="inline-flex items-center justify-center p-1 text-[#f5f3ef]/62 hover:text-[#e3c28d] rounded transition-colors cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectTrain(tr.train_number);
                              }}
                              aria-label={`Open full timetable for ${tr.train_number} ${tr.train_name}`}
                              title="Open full train timetable, traversal & fares"
                              className="inline-flex items-center gap-0.5 text-[#f5f3ef]/55 hover:text-[#e3c28d]"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {result.direct.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center space-y-2.5 text-[#f5f3ef]/55">
                        <div>
                          No direct passenger trains with verified halts at both stations found matching these filters.
                        </div>
                        {activeAdvancedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setTrainType('');
                              setTravelDate('');
                              setDepartAfter('');
                              setArriveBefore('');
                              setSortBy('fastest');
                              setIncludeTransfers(true);
                            }}
                            className="px-3.5 py-1.5 text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] text-[#f5f3ef] border border-white/[0.14] rounded-full transition-colors cursor-pointer"
                          >
                            Clear Advanced Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SurfaceSecondary>
          </section>

          <PlannerCorridorSection
            corridorData={corridorData}
            corridorLoading={corridorLoading}
            corridorFilter={corridorFilter}
            onChangeFilter={setCorridorFilter}
            onInspectStation={onInspectStation}
            onHoverStation={setHoveredStationCode}
          />

          {/* Clearly Separated: Trains Passing Through Without Passenger Halt */}
          {result.passing_through_count > 0 && (
            <SurfaceSecondary as="section" className="rounded-2xl p-4 sm:p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#f5f3ef]">
                    Trains Passing Through Corridor Without Passenger Halt ({result.passing_through_count})
                  </h2>
                  <p className="text-xs text-[#f5f3ef]/55">
                    Separated from valid passenger options: these trains traverse {result.from.station_code} → {result.to.station_code} without a scheduled boarding or alighting halt. Boarding prohibited.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPassingTrains((v) => !v)}
                  className="px-3 py-1.5 text-xs font-medium bg-black/45 text-[#f5f3ef]/80 border border-white/[0.12] rounded-md hover:bg-white/[0.04] whitespace-nowrap"
                >
                  {showPassingTrains ? 'Hide Passing-Through Trains' : `Show ${result.passing_through_count} Non-Stop Service(s)`}
                </button>
              </div>

              {showPassingTrains && (
                <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[300px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                      <tr>
                        <th className="py-2 px-3">Train</th>
                        <th className="py-2 px-3">At {result.from.station_code}</th>
                        <th className="py-2 px-3">At {result.to.station_code}</th>
                        <th className="py-2 px-3">Boarding Status</th>
                        <th className="py-2 px-3 text-right">Corridor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {result.passing_through_trains.map((pt) => (
                        <tr key={pt.train_number} className="hover:bg-white/[0.03]">
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => onInspectTrain(pt.train_number)}
                              className="text-left hover:text-[#e3c28d]"
                            >
                              <span className="font-mono font-semibold text-[#f5f3ef]/90 mr-1.5">{pt.train_number}</span>
                              <span className="text-[#f5f3ef]/80">{pt.train_name}</span>
                            </button>
                            <div className="text-[10px] text-[#f5f3ef]/45 font-mono">
                              {pt.origin_code} → {pt.destination_code} · {pt.train_type}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-[#f5f3ef]/68">
                            {pt.from_status} {pt.from_time ? `(${pt.from_time})` : ''}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-[#f5f3ef]/68">
                            {pt.to_status} {pt.to_time ? `(${pt.to_time})` : ''}
                          </td>
                          <td className="py-2 px-3 text-[#e3c28d] text-[11px]">{pt.reason}</td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                loadCorridorAnalysis(result.from.station_code, result.to.station_code, pt.train_number)
                              }
                              className="font-mono text-[11px] text-[#e3c28d] hover:underline whitespace-nowrap"
                            >
                              Inspect Slice
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SurfaceSecondary>
          )}

          {/* 1-Transfer Interchange Connections */}
          {includeTransfers && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                    Verified 1-Transfer Junction Interchanges (Min 30m layover)
                  </h2>
                  <p className="text-xs text-[#f5f3ef]/55">
                    Select any interchange card to plot both timetable legs and the transfer junction on Leaflet.
                  </p>
                </div>
                <span className="font-mono text-xs text-[#f5f3ef]/55 tabular-nums">
                  {result.transfer_count} interchange corridor(s)
                </span>
              </div>

              {result.transfers.length === 0 ? (
                <SurfaceSecondary className="rounded-2xl p-6 text-center text-xs text-[#f5f3ef]/55">
                  No 1-transfer junction itineraries within an 8-hour layover window were identified.
                </SurfaceSecondary>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {result.transfers.slice(0, 8).map((tf) => {
                    const isMapped =
                      activeSelection?.kind === 'TRANSFER' &&
                      activeSelection.transferCode === tf.transfer_station_code &&
                      activeSelection.leg1Train === tf.leg1.train_number &&
                      activeSelection.leg2Train === tf.leg2.train_number;
                    const selectTransfer = () =>
                      loadRailPath({
                        kind: 'TRANSFER',
                        leg1Train: tf.leg1.train_number,
                        transferCode: tf.transfer_station_code,
                        leg2Train: tf.leg2.train_number,
                        from: result.from.station_code,
                        to: result.to.station_code
                      });
                    return (
                      <div
                        key={`${tf.transfer_station_code}-${tf.leg1.train_number}-${tf.leg2.train_number}`}
                        role="button"
                        tabIndex={0}
                        onClick={selectTransfer}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectTransfer();
                          }
                        }}
                        aria-pressed={isMapped}
                        className={`cursor-pointer rounded-xl p-4 space-y-2.5 text-xs border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e3c28d] ${
                          isMapped
                            ? 'bg-[#e3c28d]/[0.11] border-[#e3c28d]/60'
                            : 'bg-[#131419] border-white/[0.12] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-white/[0.07] gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <MapPin className={`w-3.5 h-3.5 shrink-0 ${isMapped ? 'text-[#e3c28d]' : 'text-[#f5f3ef]/45'}`} />
                            <span className="font-medium text-[#f5f3ef] truncate">
                              Via <span className="font-mono font-semibold text-[#e3c28d]">{tf.transfer_station_code}</span>{' '}
                              {tf.transfer_station_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono tabular-nums text-[#f5f3ef]/85 font-semibold">
                              Total {formatMinutes(tf.total_journey_mins)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPrintableItinerary({
                                  kind: 'TRANSFER',
                                  fromCode: result.from.station_code,
                                  fromName: result.from.station_name,
                                  toCode: result.to.station_code,
                                  toName: result.to.station_name,
                                  transferCode: tf.transfer_station_code,
                                  transferName: tf.transfer_station_name,
                                  waitMins: tf.transfer_wait_mins,
                                  totalMins: tf.total_journey_mins,
                                  leg1: tf.leg1,
                                  leg2: tf.leg2
                                });
                              }}
                              aria-label={`Print transfer itinerary via ${tf.transfer_station_code}`}
                              title="Share or Print Transfer Slip"
                              className="p-1 text-[#f5f3ef]/62 hover:text-[#e3c28d] rounded cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectTrain(tf.leg1.train_number);
                              }}
                              className="text-left hover:text-[#e3c28d]"
                            >
                              Leg 1: <span className="font-mono font-semibold">{tf.leg1.train_number}</span> {tf.leg1.train_name}
                            </button>
                            <span className="font-mono tabular-nums text-[#f5f3ef]/68 shrink-0 ml-2">
                              {tf.leg1.departure} → {tf.leg1.arrival}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#e3c28d] font-mono">
                            Interchange layover at {tf.transfer_station_code}: {formatMinutes(tf.transfer_wait_mins)}
                          </div>
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectTrain(tf.leg2.train_number);
                              }}
                              className="text-left hover:text-[#e3c28d]"
                            >
                              Leg 2: <span className="font-mono font-semibold">{tf.leg2.train_number}</span> {tf.leg2.train_name}
                            </button>
                            <span className="font-mono tabular-nums text-[#f5f3ef]/68 shrink-0 ml-2">
                              {tf.leg2.departure} → {tf.leg2.arrival}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Highest-Density Timetable-Reconstructed Railway Graph Sections */}
      <section className="space-y-2.5 pt-2">
        <div>
          <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
            Highest-Density Timetable-Reconstructed Sections (Top 25 of {overview.quality_report.graph.verified_undirected_sections.toLocaleString()})
          </h2>
          <p className="text-xs text-[#f5f3ef]/55 mt-0.5">
            Connectivity edges reconstructed from consecutive scheduled timetable stops (0 physical track centerlines verified; non-stop express leaps separated from adjacent station pairs).
          </p>
        </div>

        <SurfaceSecondary className="rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/55 font-medium">
                <th className="py-2.5 px-4">From Node</th>
                <th className="py-2.5 px-4">To Node</th>
                <th className="py-2.5 px-4 text-right">Combined Trains</th>
                <th className="py-2.5 px-4">Sample Operating Services</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {sections.map((sec) => (
                <tr key={`${sec.from_code}-${sec.to_code}`} className="hover:bg-white/[0.03]">
                  <td className="py-2 px-4">
                    <button
                      type="button"
                      onClick={() => onInspectStation(sec.from_code)}
                      className="hover:text-[#e3c28d]"
                    >
                      <span className="font-mono font-semibold text-[#e3c28d] mr-1.5">{sec.from_code}</span>
                      <span className="text-[#f5f3ef]/88">{sec.from_name}</span>
                    </button>
                  </td>
                  <td className="py-2 px-4">
                    <button
                      type="button"
                      onClick={() => onInspectStation(sec.to_code)}
                      className="hover:text-[#e3c28d]"
                    >
                      <span className="font-mono font-semibold text-[#e3c28d] mr-1.5">{sec.to_code}</span>
                      <span className="text-[#f5f3ef]/88">{sec.to_name}</span>
                    </button>
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-[#f5f3ef]">
                    {sec.combined_trains.toLocaleString()}
                  </td>
                  <td className="py-2 px-4 font-mono text-[#f5f3ef]/55">
                    {sec.sample_trains.map((t, idx) => (
                      <React.Fragment key={t}>
                        {idx > 0 && ', '}
                        <button
                          type="button"
                          onClick={() => onInspectTrain(t)}
                          className="hover:text-[#e3c28d] hover:underline"
                        >
                          {t}
                        </button>
                      </React.Fragment>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SurfaceSecondary>
      </section>
      </>
      )}

      <PrintableItineraryModal
        itinerary={printableItinerary}
        onClose={() => setPrintableItinerary(null)}
      />
    </div>
  );
};
