import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeftRight, Search, ArrowUpRight, MapPin, Radio } from 'lucide-react';
import { formatMinutes, type OverviewResponse } from '../types/railway';
import {
  JourneyRouteLeafletMap,
  type JourneyPathPayload
} from './JourneyRouteLeafletMap';
import { OperatingDaysStrip } from './OperatingDaysStrip';
import { StationAutocompleteInput } from './StationAutocompleteInput';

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
  const [fromCode, setFromCode] = useState(initialSearch?.from || 'MMCT');
  const [toCode, setToCode] = useState(initialSearch?.to || 'NDLS');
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
    setSearching(true);
    setError(null);
    setCorridorData(null);
    const cleanFrom = f.trim().toUpperCase();
    const cleanTo = t.trim().toUpperCase();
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
    if (initialSearch) {
      setFromCode(initialSearch.from);
      setToCode(initialSearch.to);
      setBookingDaysAhead(initialSearch.daysAhead);
      setBookingQuota(initialSearch.quota);
      runSearch(initialSearch.from, initialSearch.to, initialSearch.daysAhead, initialSearch.quota);
    } else {
      runSearch('MMCT', 'NDLS');
    }
    fetch('/api/graph/sections?limit=25')
      .then((r) => r.json())
      .then((j) => setSections(j.items || []))
      .catch(() => {});
  }, [initialSearch?.nonce]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
          Journey Planner, Route Map &amp; Dynamic Fares
        </h1>
        <p className="mt-1 text-sm text-slate-600">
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
        className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <StationAutocompleteInput
              id="planner-from"
              label="From Station"
              value={fromCode}
              onChange={(code) => setFromCode(code)}
              placeholder="City or code (MMCT, NDLS...)"
            />
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={() => {
                const a = fromCode;
                setFromCode(toCode);
                setToCode(a);
              }}
              aria-label="Swap origin and destination"
              className="h-[38px] w-[38px] inline-flex items-center justify-center border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-3">
            <StationAutocompleteInput
              id="planner-to"
              label="To Station"
              value={toCode}
              onChange={(code) => setToCode(code)}
              placeholder="City or code (NDLS, BSB...)"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Train Type</label>
            <select
              value={trainType}
              onChange={(e) => setTrainType(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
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
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              {searching ? 'Searching...' : 'Find Routes'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-slate-600">
              <span>Travel date:</span>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="px-2 py-1 font-mono border border-slate-200 rounded text-xs"
              />
            </label>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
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
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {h.label}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-1.5 text-slate-600">
              <span>Depart after:</span>
              <input
                type="time"
                value={departAfter}
                onChange={(e) => setDepartAfter(e.target.value)}
                className="px-2 py-1 font-mono border border-slate-200 rounded text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-600">
              <span>Arrive before:</span>
              <input
                type="time"
                value={arriveBefore}
                onChange={(e) => setArriveBefore(e.target.value)}
                className="px-2 py-1 font-mono border border-slate-200 rounded text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-600">
              <span>Rank by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-2 py-1 border border-slate-200 rounded bg-white text-xs"
              >
                <option value="fastest">Shortest Travel Time</option>
                <option value="fewest_stops">Fewest Stops</option>
                <option value="earliest">Earliest Departure</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTransfers}
                onChange={(e) => setIncludeTransfers(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Include 1-transfer junction interchanges</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400">Corridors:</span>
            {PRESET_CORRIDORS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => {
                  setFromCode(c.from);
                  setToCode(c.to);
                  runSearch(c.from, c.to);
                }}
                className="px-2 py-1 font-mono text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors whitespace-nowrap"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-3">{error}</div>
      )}

      {/* Interactive Leaflet Rail Path Map */}
      <JourneyRouteLeafletMap
        pathData={pathData}
        loading={pathLoading}
        onInspectStation={onInspectStation}
        onInspectTrain={onInspectTrain}
      />

      {/* Boarding Validation / Operational Warning */}
      {result?.boarding_validation?.non_passenger_warning && (
        <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-4 py-3">
          <strong>Boarding Validation Blocked:</strong> {result.boarding_validation.non_passenger_warning}
        </div>
      )}

      {/* Search Results */}
      {result && (
        <div className="space-y-6">
          {/* Average Fare Between Stations (Grouped Strictly by Class & Fare Type) */}
          {result.average_fares && (
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Average Fare Between {result.from.station_code} → {result.to.station_code} (By Passenger Class)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{result.average_fares.coverage_note}</p>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {result.average_fares.fare_records_matched} matched O-D fare record(s)
                </span>
              </div>

              {result.average_fares.classes.length === 0 ? (
                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-3">
                  <span className="font-mono font-semibold text-amber-800 mr-2">UNAVAILABLE</span>
                  No verified station-to-station fare or intermediate railway km exists for{' '}
                  <span className="font-mono">{result.from.station_code} → {result.to.station_code}</span>.
                  Intermediate fares are never proportionally fabricated from full-route totals.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                        <th className="py-2 px-3">Class</th>
                        <th className="py-2 px-3 text-right">Average Fare</th>
                        <th className="py-2 px-3 text-right">Fare Range</th>
                        <th className="py-2 px-3 text-right">Trains / Records</th>
                        <th className="py-2 px-3">Fare Type</th>
                        <th className="py-2 px-3">Methodology &amp; Verified Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.average_fares.classes.map((fc: any) => (
                        <tr key={`${fc.class_code}-${fc.fare_type}`} className="hover:bg-slate-50">
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="font-mono font-semibold text-slate-900 mr-1.5">{fc.class_code}</span>
                            <span className="text-slate-600">{fc.passenger_class}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            ₹{fc.average_fare?.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {fc.min_fare === fc.max_fare
                              ? `₹${fc.min_fare?.toLocaleString()}`
                              : `₹${fc.min_fare?.toLocaleString()} – ₹${fc.max_fare?.toLocaleString()}`}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                            {fc.trains_included} / {fc.fare_records_used}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                            <span
                              className={
                                fc.fare_type === 'APPROXIMATE_FARE'
                                  ? 'text-blue-700 font-medium'
                                  : 'text-amber-700 font-medium'
                              }
                            >
                              {fc.fare_type}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-500">
                            <span>{fc.fare_methodology}</span>
                            <span className="font-mono text-[11px] text-slate-400 ml-2">({fc.last_verified_date})</span>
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
                <h2 className="text-base font-semibold text-slate-900">
                  Direct Passenger Trains: {result.from.station_code} ({result.from.station_name}) → {result.to.station_code} ({result.to.station_name})
                </h2>
                <p className="text-xs text-slate-500">
                  Strict boarding validation: only trains with verified passenger stops at both origin and destination.
                  Click any train to inspect its Leaflet rail path and exact between-station corridor traversal.
                  {result.boarding_validation?.resolved_weekday && (
                    <span className="ml-1 font-mono text-blue-700">
                      · Date filter: {result.boarding_validation.travel_date} ({result.boarding_validation.resolved_weekday}
                      {result.boarding_validation.excluded_by_operating_day > 0
                        ? `, ${result.boarding_validation.excluded_by_operating_day} non-running verified train(s) excluded`
                        : ''}
                      )
                    </span>
                  )}
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {result.direct_count} valid direct service(s)
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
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
                <tbody className="divide-y divide-slate-100">
                  {result.direct.map((tr: any) => {
                    const isMapped =
                      activeSelection?.kind === 'DIRECT' && activeSelection.trainNumber === tr.train_number;
                    const bf = tr.booking_forecast;
                    const isUnres = bf?.applicability_mode === 'UNRESERVED_ONLY';
                    const chancePct: number | null = bf?.confirmation_chance_pct ?? null;
                    const chanceClass =
                      chancePct === null
                        ? 'text-slate-400'
                        : chancePct >= 75
                        ? 'text-emerald-700'
                        : chancePct >= 50
                        ? 'text-blue-700'
                        : chancePct >= 32
                        ? 'text-amber-700'
                        : 'text-red-700';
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
                          isMapped ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-blue-700">{tr.train_number}</span>
                            <span className="font-medium text-slate-900">{tr.train_name}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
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
                        <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-800">
                          <div>{tr.departure_time || '--'}</div>
                          <div className="text-[11px] text-slate-400">{tr.board_station_code}</div>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-800">
                          <div>
                            {tr.arrival_time || '--'}
                            {tr.day_diff > 0 && <span className="ml-1 text-[10px] text-slate-500">+{tr.day_diff}d</span>}
                          </div>
                          <div className="text-[11px] text-slate-400">{tr.alight_station_code}</div>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-900 font-medium">
                          {formatMinutes(tr.leg_travel_mins)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          <span className="text-slate-900 font-medium">{tr.intermediate_stops}</span>
                          <span className="text-slate-300 mx-1">/</span>
                          <span className="text-slate-500">{tr.passing_through_count ?? 0}</span>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] tabular-nums text-slate-700">
                          {bf && bf.classes && bf.classes.length > 0 ? (
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                                {bf.classes.slice(0, 3).map((c: any) => (
                                  <span key={c.class_code} className="whitespace-nowrap">
                                    <span className="text-slate-400">{c.class_code}:</span>₹{c.estimated_total_fare.toLocaleString()}
                                    {c.fare_delta_vs_60d > 0 && (
                                      <span className="text-[10px] text-amber-700 ml-0.5">
                                        (+₹{c.fare_delta_vs_60d})
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                              <div className="text-[10px] flex items-center gap-1.5">
                                {isUnres ? (
                                  <span className="text-slate-500">Walk-in UTS · Tatkal N/A</span>
                                ) : (
                                  <>
                                    <span className={`font-semibold ${chanceClass}`}>
                                      {chancePct}% ({bf.expected_status})
                                    </span>
                                    <span className="text-slate-400">
                                      · {bf.days_ahead}d {bf.effective_quota}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Unavail.</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px]">
                          <span className={tr.train_status === 'ACTIVE' ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                            {tr.train_status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span className={`font-mono text-[11px] ${isMapped ? 'text-blue-700 font-semibold' : 'text-slate-400'}`}>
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
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50 rounded transition-colors"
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
                              className="inline-flex items-center gap-0.5 text-slate-500 hover:text-blue-700"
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
                      <td colSpan={8} className="py-8 text-center text-slate-500">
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
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              {corridorLoading ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Analyzing audited corridor traversal sequence between stations...
                </div>
              ) : (
                corridorData && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-100">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          Train-Specific Corridor Traversal: <span className="font-mono text-blue-700">{corridorData.train.train_number}</span>{' '}
                          {corridorData.train.train_name} ({corridorData.from.code} → {corridorData.to.code})
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {corridorData.summary.total_corridor_nodes} corridor nodes ·{' '}
                          <span className="text-emerald-700 font-medium">
                            {corridorData.summary.scheduled_halt_count} scheduled halts
                          </span>{' '}
                          ·{' '}
                          <span className="text-slate-700 font-medium">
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

                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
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
                              corridorFilter === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[380px] border border-slate-200 rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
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
                        <tbody className="divide-y divide-slate-100">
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
                                  className={isHalt ? 'bg-white hover:bg-blue-50/40' : 'bg-slate-50/50 text-slate-500 hover:bg-slate-100/60'}
                                >
                                  <td className="py-1.5 px-3 font-mono tabular-nums text-slate-400">{n.section_seq}</td>
                                  <td className="py-1.5 px-3">
                                    <button
                                      type="button"
                                      onClick={() => onInspectStation(n.code)}
                                      className="inline-flex items-center gap-1.5 hover:text-blue-700 text-left"
                                    >
                                      <span className={`font-mono ${isHalt ? 'font-semibold text-blue-700' : 'text-slate-600'}`}>
                                        {n.code}
                                      </span>
                                      <span className={isHalt ? 'font-medium text-slate-900' : 'text-slate-600'}>
                                        {n.name}
                                      </span>
                                    </button>
                                  </td>
                                  <td className="py-1.5 px-3 font-mono tabular-nums">{n.arr || '—'}</td>
                                  <td className="py-1.5 px-3 font-mono tabular-nums">{n.dep || '—'}</td>
                                  <td className="py-1.5 px-3 font-mono tabular-nums text-slate-600">{n.pass || '—'}</td>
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
                                          ? 'text-emerald-700 font-medium'
                                          : n.status === 'PASSING_THROUGH'
                                            ? 'text-slate-500'
                                            : 'text-amber-700'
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
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Trains Passing Through Corridor Without Passenger Halt ({result.passing_through_count})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Separated from valid passenger options: these trains traverse {result.from.station_code} → {result.to.station_code} without a scheduled boarding or alighting halt. Boarding prohibited.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPassingTrains((v) => !v)}
                  className="px-3 py-1 text-xs font-medium border border-slate-200 rounded hover:bg-slate-50 text-slate-700 whitespace-nowrap"
                >
                  {showPassingTrains ? 'Hide Passing-Through Trains' : `Show ${result.passing_through_count} Non-Stop Service(s)`}
                </button>
              </div>

              {showPassingTrains && (
                <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[300px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Train</th>
                        <th className="py-2 px-3">At {result.from.station_code}</th>
                        <th className="py-2 px-3">At {result.to.station_code}</th>
                        <th className="py-2 px-3">Boarding Status</th>
                        <th className="py-2 px-3 text-right">Corridor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.passing_through_trains.map((pt: any) => (
                        <tr key={pt.train_number} className="hover:bg-slate-50">
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => onInspectTrain(pt.train_number)}
                              className="text-left hover:text-blue-700"
                            >
                              <span className="font-mono font-semibold text-slate-800 mr-1.5">{pt.train_number}</span>
                              <span className="text-slate-700">{pt.train_name}</span>
                            </button>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {pt.origin_code} → {pt.destination_code} · {pt.train_type}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                            {pt.from_status} {pt.from_time ? `(${pt.from_time})` : ''}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                            {pt.to_status} {pt.to_time ? `(${pt.to_time})` : ''}
                          </td>
                          <td className="py-2 px-3 text-amber-800 text-[11px]">{pt.reason}</td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                loadCorridorAnalysis(result.from.station_code, result.to.station_code, pt.train_number)
                              }
                              className="font-mono text-[11px] text-blue-700 hover:underline whitespace-nowrap"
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
                  <h2 className="text-base font-semibold text-slate-900">
                    Verified 1-Transfer Junction Interchanges (Min 30m layover)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click any interchange card to visualize both legs and the transfer junction on the Leaflet map.
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {result.transfer_count} interchange corridor(s)
                </span>
              </div>

              {result.transfers.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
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
                            ? 'bg-blue-50/60 border-blue-500'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <MapPin className={`w-3.5 h-3.5 ${isMapped ? 'text-blue-700' : 'text-slate-400'}`} />
                            <span className="font-medium text-slate-900">
                              Via <span className="font-mono font-semibold text-blue-700">{tf.transfer_station_code}</span>{' '}
                              {tf.transfer_station_name}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums text-slate-700 font-semibold">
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
                              className="text-left hover:text-blue-700"
                            >
                              Leg 1: <span className="font-mono font-semibold">{tf.leg1.train_number}</span> {tf.leg1.train_name}
                            </button>
                            <span className="font-mono tabular-nums text-slate-600 shrink-0 ml-2">
                              {tf.leg1.departure} → {tf.leg1.arrival}
                            </span>
                          </div>
                          <div className="text-[11px] text-amber-800 font-mono">
                            Interchange layover at {tf.transfer_station_code}: {formatMinutes(tf.transfer_wait_mins)}
                          </div>
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectTrain(tf.leg2.train_number);
                              }}
                              className="text-left hover:text-blue-700"
                            >
                              Leg 2: <span className="font-mono font-semibold">{tf.leg2.train_number}</span> {tf.leg2.train_name}
                            </button>
                            <span className="font-mono tabular-nums text-slate-600 shrink-0 ml-2">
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
          <h2 className="text-base font-semibold text-slate-900">
            Highest-Density Timetable-Reconstructed Railway Sections (Top 25 of {overview.quality_report.graph.verified_undirected_sections.toLocaleString()})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Connectivity edges reconstructed from consecutive scheduled timetable stops (0 physical track centerlines verified; express non-stop leaps are separated from local adjacent segments).
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                <th className="py-2.5 px-4">From Node</th>
                <th className="py-2.5 px-4">To Node</th>
                <th className="py-2.5 px-4 text-right">Combined Trains</th>
                <th className="py-2.5 px-4">Sample Operating Services</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sections.map((sec) => (
                <tr key={`${sec.from_code}-${sec.to_code}`} className="hover:bg-slate-50">
                  <td className="py-2 px-4">
                    <button
                      type="button"
                      onClick={() => onInspectStation(sec.from_code)}
                      className="hover:text-blue-700"
                    >
                      <span className="font-mono font-semibold text-blue-700 mr-1.5">{sec.from_code}</span>
                      <span className="text-slate-800">{sec.from_name}</span>
                    </button>
                  </td>
                  <td className="py-2 px-4">
                    <button
                      type="button"
                      onClick={() => onInspectStation(sec.to_code)}
                      className="hover:text-blue-700"
                    >
                      <span className="font-mono font-semibold text-blue-700 mr-1.5">{sec.to_code}</span>
                      <span className="text-slate-800">{sec.to_name}</span>
                    </button>
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                    {sec.combined_trains.toLocaleString()}
                  </td>
                  <td className="py-2 px-4 font-mono text-slate-500">
                    {sec.sample_trains.map((t: string, idx: number) => (
                      <React.Fragment key={t}>
                        {idx > 0 && ', '}
                        <button
                          type="button"
                          onClick={() => onInspectTrain(t)}
                          className="hover:text-blue-700 hover:underline"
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
