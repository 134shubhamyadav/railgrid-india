import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeftRight, Search, ArrowUpRight, MapPin, Radio } from 'lucide-react';
import { formatMinutes, type OverviewResponse } from '../types/railway';
import {
  JourneyRouteLeafletMap,
  type JourneyPathPayload
} from './JourneyRouteLeafletMap';
import { motion } from 'motion/react';
import { RG_SPRING_LENS, RG_SPRING_TACTILE } from './MotionPrimitives';
import { OperatingDaysStrip } from './OperatingDaysStrip';
import { StationAutocompleteInput } from './StationAutocompleteInput';
import { QuickFareCalculatorWidget } from './QuickFareCalculatorWidget';

interface JourneyPlannerViewProps {
  overview: OverviewResponse;
  initialSearch?: {
    from: string;
    to: string;
    daysAhead: number;
    quota: 'GN' | 'TQ';
    nonce: number;
  } | null;
  onInspectTrain: (trainNumber: string) => void;
  onInspectStation: (code: string) => void;
  onTrackTrain?: (trainNumber: string) => void;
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

type ActiveMapSelection =
  | { kind: 'DIRECT'; trainNumber: string; from: string; to: string }
  | { kind: 'TRANSFER'; leg1Train: string; transferCode: string; leg2Train: string; from: string; to: string };

export const JourneyPlannerView: React.FC<JourneyPlannerViewProps> = ({
  overview,
  initialSearch,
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
  const [sortBy, setSortBy] = useState<'fastest' | 'fewest_stops' | 'earliest'>('fastest');
  const [includeTransfers, setIncludeTransfers] = useState(true);

  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [sections, setSections] = useState<any[]>([]);

  // Active Leaflet route path state
  const [activeSelection, setActiveSelection] = useState<ActiveMapSelection | null>(null);
  const [pathData, setPathData] = useState<JourneyPathPayload | null>(null);
  const [pathLoading, setPathLoading] = useState(false);

  // Train-specific between-station corridor traversal state
  const [corridorData, setCorridorData] = useState<any>(null);
  const [corridorLoading, setCorridorLoading] = useState(false);
  const [corridorFilter, setCorridorFilter] = useState<'ALL' | 'HALTS' | 'PASSING'>('ALL');
  const [showPassingTrains, setShowPassingTrains] = useState(false);

  const loadCorridorAnalysis = useCallback(async (from: string, to: string, trainNumber: string) => {
    setCorridorLoading(true);
    try {
      const params = new URLSearchParams({ from, to, trainNumber });
      const res = await fetch(`/api/corridor/analyze?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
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
        const json = await res.json();
        setPathData(json);
      }
    } catch (err) {
      console.error('Failed to load rail path geometry', err);
    } finally {
      setPathLoading(false);
    }
  }, [loadCorridorAnalysis]);

  const runSearch = async (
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
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Search failed');
        setResult(null);
        setPathData(null);
        setActiveSelection(null);
      } else {
        setResult(json);
        // Automatically render the top-ranked direct route (or top 1-transfer route) on the Leaflet map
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
  };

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
      .then((j) => setSections(j.items || []))
      .catch(() => {});
  }, [initialSearch?.nonce]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-white/[0.10]">
        <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef] text-balance">
          Journey Planner, Route Map &amp; Dynamic Fares
        </h1>
        <p className="mt-1 text-sm text-[#f5f3ef]/62">
          Compare direct trains and 1-transfer connections between any two Indian stations, inspect interactive route maps
          and passing stations, and check 60-day advance vs. Tatkal fares with modeled confirmation chances.
        </p>
      </div>

      {/* Journey Search Controls */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="hg-glass-flat rounded-2xl p-4 space-y-3.5"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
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
              className="rg-cta h-[38px] w-[38px] inline-flex items-center justify-center bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-[#f5f3ef]/62 hover:bg-white/[0.03] hover:border-white/20 hover:text-[#f5f3ef]"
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

          <div className="md:col-span-3">
            <StationAutocompleteInput
              id="planner-to"
              label="To Station"
              value={toCode}
              onChange={(code) => setToCode(code)}
              placeholder="Destination station or code"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[#f5f3ef]/62 mb-1">Train Type</label>
            <select
              value={trainType}
              onChange={(e) => setTrainType(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md hg-select text-[#f5f3ef]"
            >
              <option value="">All Categories</option>
              {overview.train_types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="rg-cta w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium hg-paper-cta rounded-full whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              {searching ? 'Searching...' : 'Find Routes'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07] text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[#f5f3ef]/62">
              <span>Travel date:</span>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="px-2 py-1 font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded text-xs"
              />
            </label>
            <div className="flex items-center gap-1 p-0.5 bg-white/[0.06] rounded-md">
              {(
                [
                  { label: '60d (2 Months)', days: 60, q: 'GN' as const },
                  { label: '30d (1 Month)', days: 30, q: 'GN' as const },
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
                      runSearch(fromCode, toCode, h.days, h.q);
                    }}
                    className={`relative px-2 py-1 text-[11px] font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 ${
                      active ? 'text-[#17161a]' : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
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
            <label className="flex items-center gap-1.5 text-[#f5f3ef]/62">
              <span>Depart after:</span>
              <input
                type="time"
                value={departAfter}
                onChange={(e) => setDepartAfter(e.target.value)}
                className="px-2 py-1 font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[#f5f3ef]/62">
              <span>Arrive before:</span>
              <input
                type="time"
                value={arriveBefore}
                onChange={(e) => setArriveBefore(e.target.value)}
                className="px-2 py-1 font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[#f5f3ef]/62">
              <span>Rank by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-2 py-1 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded hg-select text-xs"
              >
                <option value="fastest">Shortest Travel Time</option>
                <option value="fewest_stops">Fewest Stops</option>
                <option value="earliest">Earliest Departure</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[#f5f3ef]/78 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTransfers}
                onChange={(e) => setIncludeTransfers(e.target.checked)}
                className="rounded border-white/20"
              />
              <span>Include 1-transfer junction interchanges</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#f5f3ef]/38">Corridors:</span>
            {PRESET_CORRIDORS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => {
                  setFromCode(c.from);
                  setToCode(c.to);
                  runSearch(c.from, c.to);
                }}
                className="px-2 py-1 font-mono text-[11px] bg-white/[0.06] hover:bg-white/[0.12] text-[#f5f3ef]/78 rounded transition-colors whitespace-nowrap"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      {error && (
        <div className="text-sm text-[#f08a6b] bg-[#f08a6b]/12 border border-[#f08a6b]/35 rounded-md px-4 py-3">{error}</div>
      )}

      {/* Synced Multi-Class Fare Estimation Calculator */}
      <QuickFareCalculatorWidget
        instanceId="planner"
        syncedFromCode={fromCode}
        syncedToCode={toCode}
        compact
      />

      {/* Interactive Leaflet Rail Path Map */}
      <JourneyRouteLeafletMap
        pathData={pathData}
        loading={pathLoading}
        onInspectStation={onInspectStation}
        onInspectTrain={onInspectTrain}
      />

      {!result && !searching && (
        <div className="hg-glass-flat rounded-2xl p-5 text-xs text-[#f5f3ef]/62 flex flex-wrap items-center justify-between gap-2">
          <span>
            Enter an origin and destination station above (or choose a quick corridor) to compute direct trains, 1-transfer interchanges, fare ranges, and corridor paths across India&apos;s rail network.
          </span>
        </div>
      )}

      {/* Boarding Validation / Operational Warning */}
      {result?.boarding_validation?.non_passenger_warning && (
        <div className="text-xs text-[#f08a6b] bg-[#f08a6b]/12 border border-[#f08a6b]/35 rounded-md px-4 py-3">
          <strong>Boarding Validation Blocked:</strong> {result.boarding_validation.non_passenger_warning}
        </div>
      )}

      {/* Search Results */}
      {result && (
        <div className="space-y-6">
          {/* Average Fare Between Stations (Grouped Strictly by Class & Fare Type) */}
          {result.average_fares && (
            <section className="hg-glass-flat rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-white/[0.07]">
                <div>
                  <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                    Average Fare Between {result.from.station_code} → {result.to.station_code} (By Passenger Class)
                  </h2>
                  <p className="text-xs text-[#f5f3ef]/50 mt-0.5">{result.average_fares.coverage_note}</p>
                </div>
                <span className="font-mono text-xs text-[#f5f3ef]/50 tabular-nums">
                  {result.average_fares.fare_records_matched} matched O-D fare record(s)
                </span>
              </div>

              {result.average_fares.classes.length === 0 ? (
                <div className="text-xs text-[#f5f3ef]/62 bg-white/[0.03] border border-white/[0.10] rounded-md px-3.5 py-3">
                  <span className="font-mono font-semibold text-[#e3c28d] mr-2">UNAVAILABLE</span>
                  No verified station-to-station fare or intermediate railway km exists for{' '}
                  <span className="font-mono">{result.from.station_code} → {result.to.station_code}</span>.
                  Intermediate fares are never proportionally fabricated from full-route totals.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/50 font-medium">
                        <th className="py-2 px-3">Class</th>
                        <th className="py-2 px-3 text-right">Average Fare</th>
                        <th className="py-2 px-3 text-right">Fare Range</th>
                        <th className="py-2 px-3 text-right">Trains / Records</th>
                        <th className="py-2 px-3">Fare Type</th>
                        <th className="py-2 px-3">Methodology &amp; Verified Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {result.average_fares.classes.map((fc: any) => (
                        <tr key={`${fc.class_code}-${fc.fare_type}`} className="hover:bg-white/[0.03]">
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="font-mono font-semibold text-[#f5f3ef] mr-1.5">{fc.class_code}</span>
                            <span className="text-[#f5f3ef]/62">{fc.passenger_class}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#f5f3ef]">
                            ₹{fc.average_fare?.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62 whitespace-nowrap">
                            {fc.min_fare === fc.max_fare
                              ? `₹${fc.min_fare?.toLocaleString()}`
                              : `₹${fc.min_fare?.toLocaleString()} – ₹${fc.max_fare?.toLocaleString()}`}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                            {fc.trains_included} / {fc.fare_records_used}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                            <span
                              className={
                                fc.fare_type === 'APPROXIMATE_FARE'
                                  ? 'text-[#e3c28d] font-medium'
                                  : 'text-[#e3c28d] font-medium'
                              }
                            >
                              {fc.fare_type}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[#f5f3ef]/50">
                            <span>{fc.fare_methodology}</span>
                            <span className="font-mono text-[11px] text-[#f5f3ef]/38 ml-2">({fc.last_verified_date})</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Direct Trains */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                  Direct Passenger Trains: {result.from.station_code} ({result.from.station_name}) → {result.to.station_code} ({result.to.station_name})
                </h2>
                <p className="text-xs text-[#f5f3ef]/50">
                  Strict boarding validation: only trains with verified passenger stops at both origin and destination.
                  Click any train to inspect its Leaflet rail path and exact between-station corridor traversal.
                  {result.boarding_validation?.resolved_weekday && (
                    <span className="ml-1 font-mono text-[#e3c28d]">
                      · Date filter: {result.boarding_validation.travel_date} ({result.boarding_validation.resolved_weekday}
                      {result.boarding_validation.excluded_by_operating_day > 0
                        ? `, ${result.boarding_validation.excluded_by_operating_day} non-running verified train(s) excluded`
                        : ''}
                      )
                    </span>
                  )}
                </p>
              </div>
              <span className="font-mono text-xs text-[#f5f3ef]/50 tabular-nums">
                {result.direct_count} valid direct service(s)
              </span>
            </div>

            <div className="hg-glass-flat rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/50 font-medium">
                    <th className="py-2.5 px-3.5">Train</th>
                    <th className="py-2.5 px-3.5">Departure</th>
                    <th className="py-2.5 px-3.5">Arrival</th>
                    <th className="py-2.5 px-3.5 text-right">Duration</th>
                    <th className="py-2.5 px-3.5 text-right">Halts / Passes</th>
                    <th className="py-2.5 px-3.5">Est. Fare &amp; Seat Chance</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {result.direct.map((tr: any) => {
                    const isMapped =
                      activeSelection?.kind === 'DIRECT' && activeSelection.trainNumber === tr.train_number;
                    const bf = tr.booking_forecast;
                    const isUnres = bf?.applicability_mode === 'UNRESERVED_ONLY';
                    const chancePct: number | null = bf?.confirmation_chance_pct ?? null;
                    const chanceClass =
                      chancePct === null
                        ? 'text-[#f5f3ef]/38'
                        : chancePct >= 75
                        ? 'text-emerald-400'
                        : chancePct >= 50
                        ? 'text-[#e3c28d]'
                        : chancePct >= 32
                        ? 'text-[#e3c28d]'
                        : 'text-[#f08a6b]';
                    return (
                      <tr
                        key={tr.train_number}
                        onClick={() =>
                          loadRailPath({
                            kind: 'DIRECT',
                            trainNumber: tr.train_number,
                            from: result.from.station_code,
                            to: result.to.station_code
                          })
                        }
                        className={`cursor-pointer transition-colors ${
                          isMapped ? 'bg-[#e3c28d]/[0.12]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-2.5 px-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#e3c28d]">{tr.train_number}</span>
                            <span className="font-medium text-[#f5f3ef]">{tr.train_name}</span>
                          </div>
                          <div className="text-[11px] text-[#f5f3ef]/50 mt-0.5">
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
                        <td className="py-2.5 px-3.5 font-mono tabular-nums text-[#f5f3ef]/88">
                          <div>{tr.departure_time || '--'}</div>
                          <div className="text-[11px] text-[#f5f3ef]/38">{tr.board_station_code}</div>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono tabular-nums text-[#f5f3ef]/88">
                          <div>
                            {tr.arrival_time || '--'}
                            {tr.day_diff > 0 && <span className="ml-1 text-[10px] text-[#f5f3ef]/50">+{tr.day_diff}d</span>}
                          </div>
                          <div className="text-[11px] text-[#f5f3ef]/38">{tr.alight_station_code}</div>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef] font-medium">
                          {formatMinutes(tr.leg_travel_mins)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef]/62 whitespace-nowrap">
                          <span className="text-[#f5f3ef] font-medium">{tr.intermediate_stops}</span>
                          <span className="text-white/20 mx-1">/</span>
                          <span className="text-[#f5f3ef]/50">{tr.passing_through_count ?? 0}</span>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] tabular-nums text-[#f5f3ef]/78">
                          {bf && bf.classes && bf.classes.length > 0 ? (
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                                {bf.classes.slice(0, 3).map((c: any) => (
                                  <span key={c.class_code} className="whitespace-nowrap">
                                    <span className="text-[#f5f3ef]/38">{c.class_code}:</span>₹{c.estimated_total_fare.toLocaleString()}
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
                                  <span className="text-[#f5f3ef]/50">Walk-in UTS · Tatkal N/A</span>
                                ) : (
                                  <>
                                    <span className={`font-semibold ${chanceClass}`}>
                                      {chancePct}% ({bf.expected_status})
                                    </span>
                                    <span className="text-[#f5f3ef]/38">
                                      · {bf.days_ahead}d {bf.effective_quota}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#f5f3ef]/38">Unavail.</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px]">
                          <span className={tr.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#f5f3ef]/50'}>
                            {tr.train_status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span className={`font-mono text-[11px] ${isMapped ? 'text-[#e3c28d] font-semibold' : 'text-[#f5f3ef]/38'}`}>
                              {isMapped ? 'On Map' : 'Map Path'}
                            </span>
                            {onTrackTrain && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onTrackTrain(tr.train_number);
                                }}
                                title="Open in Live Train Tracker"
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
                                onInspectTrain(tr.train_number);
                              }}
                              title="Open full train timetable, traversal & fares"
                              className="inline-flex items-center gap-0.5 text-[#f5f3ef]/50 hover:text-[#e3c28d]"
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
                      <td colSpan={8} className="py-8 text-center text-[#f5f3ef]/50">
                        No direct passenger trains with verified halts at both stations found matching these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Train-Specific Between-Station Corridor Traversal Section */}
          {(corridorData || corridorLoading) && (
            <section className="hg-glass-flat rounded-2xl p-4 space-y-3">
              {corridorLoading ? (
                <div className="py-8 text-center text-xs text-[#f5f3ef]/50">
                  Analyzing audited corridor traversal sequence between stations...
                </div>
              ) : (
                corridorData && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-white/[0.07]">
                      <div>
                        <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                          Train-Specific Corridor Traversal: <span className="font-mono text-[#e3c28d]">{corridorData.train.train_number}</span>{' '}
                          {corridorData.train.train_name} ({corridorData.from.code} → {corridorData.to.code})
                        </h2>
                        <p className="text-xs text-[#f5f3ef]/50 mt-0.5 font-mono tabular-nums">
                          {corridorData.summary.total_corridor_nodes} corridor nodes ·{' '}
                          <span className="text-emerald-400 font-medium">
                            {corridorData.summary.scheduled_halt_count} scheduled halts
                          </span>{' '}
                          ·{' '}
                          <span className="text-[#f5f3ef]/78 font-medium">
                            {corridorData.summary.passing_through_count} passing-through (non-stop
                            {corridorData.summary.passing_with_verified_time > 0
                              ? `, ${corridorData.summary.passing_with_verified_time} timed`
                              : ''}
                            )
                          </span>
                          {corridorData.summary.operational_stop_count > 0 &&
                            ` · ${corridorData.summary.operational_stop_count} operational`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-md text-xs">
                        {(
                          [
                            ['ALL', `All (${corridorData.summary.total_corridor_nodes})`],
                            ['HALTS', `Scheduled Halts (${corridorData.summary.scheduled_halt_count})`],
                            ['PASSING', `Passing-Through (${corridorData.summary.passing_through_count})`]
                          ] as const
                        ).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setCorridorFilter(mode)}
                            className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                              corridorFilter === mode ? 'bg-[#f3f0e8] text-[#17161a]' : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[380px] bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
                          <tr>
                            <th className="py-2 px-3">Seq</th>
                            <th className="py-2 px-3">Station</th>
                            <th className="py-2 px-3">Arrival</th>
                            <th className="py-2 px-3">Departure</th>
                            <th className="py-2 px-3">Passing Time</th>
                            <th className="py-2 px-3 text-right">Day</th>
                            <th className="py-2 px-3 text-right">Halt</th>
                            <th className="py-2 px-3">Classification</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {corridorData.nodes
                            .filter((n: any) => {
                              if (corridorFilter === 'HALTS')
                                return n.status === 'ORIGIN' || n.status === 'DESTINATION' || n.status === 'SCHEDULED_HALT';
                              if (corridorFilter === 'PASSING')
                                return n.status === 'PASSING_THROUGH' || n.status === 'OPERATIONAL_STOP';
                              return true;
                            })
                            .map((n: any) => {
                              const isHalt =
                                n.status === 'ORIGIN' || n.status === 'DESTINATION' || n.status === 'SCHEDULED_HALT';
                              return (
                                <tr
                                  key={`${n.section_seq}-${n.code}`}
                                  className={isHalt ? 'bg-transparent hover:bg-white/[0.04]' : 'bg-white/[0.025] text-[#f5f3ef]/50 hover:bg-white/[0.06]'}
                                >
                                  <td className="py-1.5 px-3 font-mono tabular-nums text-[#f5f3ef]/38">{n.section_seq}</td>
                                  <td className="py-1.5 px-3">
                                    <button
                                      type="button"
                                      onClick={() => onInspectStation(n.code)}
                                      className="inline-flex items-center gap-1.5 hover:text-[#e3c28d] text-left"
                                    >
                                      <span className={`font-mono ${isHalt ? 'font-semibold text-[#e3c28d]' : 'text-[#f5f3ef]/62'}`}>
                                        {n.code}
                                      </span>
                                      <span className={isHalt ? 'font-medium text-[#f5f3ef]' : 'text-[#f5f3ef]/62'}>
                                        {n.name}
                                      </span>
                                    </button>
                                  </td>
                                  <td className="py-1.5 px-3 font-mono tabular-nums">{n.arr || '—'}</td>
                                  <td className="py-1.5 px-3 font-mono tabular-nums">{n.dep || '—'}</td>
                                  <td className="py-1.5 px-3 font-mono tabular-nums text-[#f5f3ef]/62">{n.pass || '—'}</td>
                                  <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                                    {n.day !== null && n.day !== undefined ? `+${n.day}` : '—'}
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                                    {n.halt !== null ? `${n.halt}m` : '—'}
                                  </td>
                                  <td className="py-1.5 px-3 font-mono text-[11px] whitespace-nowrap">
                                    <span
                                      className={
                                        isHalt
                                          ? 'text-emerald-400 font-medium'
                                          : n.status === 'PASSING_THROUGH'
                                            ? 'text-[#f5f3ef]/50'
                                            : 'text-[#e3c28d]'
                                      }
                                    >
                                      {n.status === 'PASSING_THROUGH'
                                        ? 'Passes Without Halt'
                                        : n.status === 'SCHEDULED_HALT'
                                          ? 'Scheduled Halt'
                                          : n.status}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )
              )}
            </section>
          )}

          {/* Clearly Separated: Trains Passing Through Without Passenger Halt */}
          {result.passing_through_count > 0 && (
            <section className="hg-glass-flat rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#f5f3ef]">
                    Trains Passing Through Corridor Without Passenger Halt ({result.passing_through_count})
                  </h2>
                  <p className="text-xs text-[#f5f3ef]/50">
                    Separated from valid passenger options: these trains traverse {result.from.station_code} → {result.to.station_code} without a scheduled boarding or alighting halt. Boarding prohibited.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPassingTrains((v) => !v)}
                  className="px-3 py-1 text-xs font-medium bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded hover:bg-white/[0.03] text-[#f5f3ef]/78 whitespace-nowrap"
                >
                  {showPassingTrains ? 'Hide Passing-Through Trains' : `Show ${result.passing_through_count} Non-Stop Service(s)`}
                </button>
              </div>

              {showPassingTrains && (
                <div className="overflow-x-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md max-h-[300px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/50">
                      <tr>
                        <th className="py-2 px-3">Train</th>
                        <th className="py-2 px-3">At {result.from.station_code}</th>
                        <th className="py-2 px-3">At {result.to.station_code}</th>
                        <th className="py-2 px-3">Boarding Status</th>
                        <th className="py-2 px-3 text-right">Corridor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {result.passing_through_trains.map((pt: any) => (
                        <tr key={pt.train_number} className="hover:bg-white/[0.03]">
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => onInspectTrain(pt.train_number)}
                              className="text-left hover:text-[#e3c28d]"
                            >
                              <span className="font-mono font-semibold text-[#f5f3ef]/88 mr-1.5">{pt.train_number}</span>
                              <span className="text-[#f5f3ef]/78">{pt.train_name}</span>
                            </button>
                            <div className="text-[10px] text-[#f5f3ef]/38 font-mono">
                              {pt.origin_code} → {pt.destination_code} · {pt.train_type}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-[#f5f3ef]/62">
                            {pt.from_status} {pt.from_time ? `(${pt.from_time})` : ''}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-[#f5f3ef]/62">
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
            </section>
          )}

          {/* 1-Transfer Interchange Connections */}
          {includeTransfers && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                    Verified 1-Transfer Junction Interchanges (Min 30m layover)
                  </h2>
                  <p className="text-xs text-[#f5f3ef]/50">
                    Click any interchange card to visualize both legs and the transfer junction on the Leaflet map.
                  </p>
                </div>
                <span className="font-mono text-xs text-[#f5f3ef]/50 tabular-nums">
                  {result.transfer_count} interchange corridor(s)
                </span>
              </div>

              {result.transfers.length === 0 ? (
                <div className="hg-glass-flat rounded-2xl p-6 text-center text-xs text-[#f5f3ef]/50">
                  No 1-transfer junction itineraries within an 8-hour layover window were identified.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {result.transfers.slice(0, 8).map((tf: any) => {
                    const isMapped =
                      activeSelection?.kind === 'TRANSFER' &&
                      activeSelection.transferCode === tf.transfer_station_code &&
                      activeSelection.leg1Train === tf.leg1.train_number &&
                      activeSelection.leg2Train === tf.leg2.train_number;
                    return (
                      <div
                        key={tf.transfer_station_code}
                        onClick={() =>
                          loadRailPath({
                            kind: 'TRANSFER',
                            leg1Train: tf.leg1.train_number,
                            transferCode: tf.transfer_station_code,
                            leg2Train: tf.leg2.train_number,
                            from: result.from.station_code,
                            to: result.to.station_code
                          })
                        }
                        className={`cursor-pointer rounded-lg p-4 space-y-2.5 text-xs border transition-colors ${
                          isMapped
                            ? 'bg-[#e3c28d]/[0.11] border-[#e3c28d]/60'
                            : 'bg-[#131419] border-white/[0.12] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
                          <div className="flex items-center gap-1.5">
                            <MapPin className={`w-3.5 h-3.5 ${isMapped ? 'text-[#e3c28d]' : 'text-[#f5f3ef]/38'}`} />
                            <span className="font-medium text-[#f5f3ef]">
                              Via <span className="font-mono font-semibold text-[#e3c28d]">{tf.transfer_station_code}</span>{' '}
                              {tf.transfer_station_name}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums text-[#f5f3ef]/78 font-semibold">
                            Total {formatMinutes(tf.total_journey_mins)}
                          </span>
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
                            <span className="font-mono tabular-nums text-[#f5f3ef]/62 shrink-0 ml-2">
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
                            <span className="font-mono tabular-nums text-[#f5f3ef]/62 shrink-0 ml-2">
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
            Highest-Density Timetable-Reconstructed Railway Sections (Top 25 of {overview.quality_report.graph.verified_undirected_sections.toLocaleString()})
          </h2>
          <p className="text-xs text-[#f5f3ef]/50 mt-0.5">
            Connectivity edges reconstructed from consecutive scheduled timetable stops (0 physical track centerlines verified; express non-stop leaps are separated from local adjacent segments).
          </p>
        </div>

        <div className="hg-glass-flat rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/50 font-medium">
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
                  <td className="py-2 px-4 font-mono text-[#f5f3ef]/50">
                    {sec.sample_trains.map((t: string, idx: number) => (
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
        </div>
      </section>
    </div>
  );
};
