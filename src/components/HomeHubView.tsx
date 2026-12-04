import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Download,
  MapPin,
  Radio,
  Search,
  TrainFront,
  Database
} from 'lucide-react';
import { StationAutocompleteInput } from './StationAutocompleteInput';
import type { OverviewResponse, TrainRecord } from '../types/railway';

export interface JourneyLaunchParams {
  from: string;
  to: string;
  daysAhead: number;
  quota: 'GN' | 'TQ';
}

interface HomeHubViewProps {
  overview: OverviewResponse;
  onLaunchJourney: (params: JourneyLaunchParams) => void;
  onInspectTrain: (trainNumber: string) => void;
  onInspectStation: (stationCode: string) => void;
  onTrackTrain: (trainNumber: string) => void;
  onNavigateTab: (tab: string) => void;
}

const POPULAR_CORRIDORS: Array<{ label: string; from: string; to: string }> = [
  { label: 'Mumbai → New Delhi', from: 'MMCT', to: 'NDLS' },
  { label: 'Varanasi → New Delhi', from: 'BSB', to: 'NDLS' },
  { label: 'Howrah → Kamakhya', from: 'HWH', to: 'KYQ' },
  { label: 'Bengaluru → Madgaon', from: 'YPR', to: 'MAO' },
  { label: 'New Delhi → Varanasi', from: 'NDLS', to: 'BSB' },
  { label: 'Mumbai Local (CCG → VR)', from: 'CCG', to: 'VR' }
];

const FEATURED_TRAIN_NUMBERS = [
  '27421',
  '27575',
  '26655',
  '22436',
  '12951',
  '22589',
  '22111',
  '15595'
];

export const HomeHubView: React.FC<HomeHubViewProps> = ({
  overview,
  onLaunchJourney,
  onInspectTrain,
  onInspectStation,
  onTrackTrain,
  onNavigateTab
}) => {
  const [searchMode, setSearchMode] = useState<'journey' | 'lookup'>('journey');
  const [fromCode, setFromCode] = useState('MMCT');
  const [toCode, setToCode] = useState('NDLS');
  const [bookingPreset, setBookingPreset] = useState<'60_GN' | '30_GN' | '7_GN' | '1_TQ'>('60_GN');

  // Unified lookup state
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupTrains, setLookupTrains] = useState<TrainRecord[]>([]);
  const [lookupStations, setLookupStations] = useState<
    Array<{ station_code: string; station_name: string; state: string | null; railway_zone_code: string | null }>
  >([]);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Featured late-2026 trains fetched directly from the live backend
  const [featuredTrains, setFeaturedTrains] = useState<TrainRecord[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setFeaturedLoading(true);
    Promise.all(
      FEATURED_TRAIN_NUMBERS.map((num) =>
        fetch(`/api/trains/${encodeURIComponent(num)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => j?.train || null)
          .catch(() => null)
      )
    )
      .then((rows) => {
        if (!cancelled) {
          setFeaturedTrains(rows.filter(Boolean));
        }
      })
      .finally(() => {
        if (!cancelled) setFeaturedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const q = lookupQuery.trim();
    if (searchMode !== 'lookup' || q.length < 2) {
      setLookupTrains([]);
      setLookupStations([]);
      return;
    }
    let cancelled = false;
    setLookupLoading(true);
    const timer = setTimeout(async () => {
      try {
        const [tRes, sRes] = await Promise.all([
          fetch(`/api/trains?q=${encodeURIComponent(q)}&limit=6`),
          fetch(`/api/stations?q=${encodeURIComponent(q)}&limit=5&sortBy=trains_desc`)
        ]);
        const [tJson, sJson] = await Promise.all([
          tRes.ok ? tRes.json() : { items: [] },
          sRes.ok ? sRes.json() : { items: [] }
        ]);
        if (!cancelled) {
          setLookupTrains(tJson.items || []);
          setLookupStations(sJson.items || []);
        }
      } finally {
        if (!cancelled) setLookupLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [lookupQuery, searchMode]);

  const handleJourneySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFrom = fromCode.trim().toUpperCase();
    const cleanTo = toCode.trim().toUpperCase();
    if (!cleanFrom || !cleanTo) return;
    const [daysStr, quotaStr] = bookingPreset.split('_');
    onLaunchJourney({
      from: cleanFrom,
      to: cleanTo,
      daysAhead: Number(daysStr) || 60,
      quota: quotaStr === 'TQ' ? 'TQ' : 'GN'
    });
  };

  const q = overview.quality_report;
  const rt = overview.runtime_architecture;
  const activeCount = rt?.active_2026_trains_count ?? q.trains.modern_verified_overlay;
  const refDate = String(overview.verification_reference_date || '').slice(0, 10) || '2026-12-04';

  return (
    <div className="space-y-8">
      {/* Page Intro */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
            Indian Railways Planner, Timetables &amp; Open Atlas
          </h1>
          <p className="mt-2 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
            Search trains between any two stations, compare 60-day advance and Tatkal fares with seat confirmation
            estimates, track live IST progress, and explore all {q.stations.normalized_count.toLocaleString()} stations
            on an interactive India map.
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
          Synced {refDate} · {activeCount.toLocaleString()} active trains · Open Source (MIT)
        </div>
      </section>

      {/* Primary Interactive Search Focal Anchor */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setSearchMode('journey')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                searchMode === 'journey'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Plan a Journey
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('lookup')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                searchMode === 'lookup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Find Train or Station
            </button>
          </div>
          <span className="text-xs text-slate-500">
            Type any city name (e.g. Mumbai, Varanasi, Goa) or station code (MMCT, NDLS, BSB)
          </span>
        </div>

        {searchMode === 'journey' ? (
          <form onSubmit={handleJourneySubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <StationAutocompleteInput
                  id="home-from-station"
                  label="From Station"
                  value={fromCode}
                  onChange={setFromCode}
                  placeholder="Mumbai, New Delhi, MMCT..."
                />
              </div>

              <div className="md:col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    const prev = fromCode;
                    setFromCode(toCode);
                    setToCode(prev);
                  }}
                  aria-label="Swap origin and destination stations"
                  className="h-[38px] w-[38px] inline-flex items-center justify-center border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="md:col-span-4">
                <StationAutocompleteInput
                  id="home-to-station"
                  label="To Station"
                  value={toCode}
                  onChange={setToCode}
                  placeholder="New Delhi, Varanasi, NDLS..."
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="home-booking-window" className="block text-xs font-medium text-slate-600 mb-1.5">
                  Booking Window
                </label>
                <select
                  id="home-booking-window"
                  value={bookingPreset}
                  onChange={(e) => setBookingPreset(e.target.value as '60_GN' | '30_GN' | '7_GN' | '1_TQ')}
                  className="w-full h-[38px] px-3 text-sm bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-blue-600"
                >
                  <option value="60_GN">60 Days Ahead (2 Months)</option>
                  <option value="30_GN">30 Days Ahead</option>
                  <option value="7_GN">7 Days Ahead</option>
                  <option value="1_TQ">1 Day Ahead (Tatkal)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                <span className="font-medium text-slate-700">Popular routes:</span>
                {POPULAR_CORRIDORS.map((c, idx) => (
                  <React.Fragment key={c.label}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchJourney({
                          from: c.from,
                          to: c.to,
                          daysAhead: Number(bookingPreset.split('_')[0]) || 60,
                          quota: bookingPreset.endsWith('TQ') ? 'TQ' : 'GN'
                        })
                      }
                      className="text-slate-600 hover:text-blue-700 hover:underline transition-colors whitespace-nowrap"
                    >
                      {c.label}
                    </button>
                  </React.Fragment>
                ))}
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Search className="w-4 h-4" />
                Search Trains
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Search by train number (27421, 12951, 26655), train name (Vande Bharat, Rajdhani), or station (NDLS, Pune)..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            {lookupQuery.trim().length < 2 ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">Try:</span>
                {['Vande Bharat Sleeper', 'Amrit Bharat', '12951', '26655', 'Varanasi', 'Madgaon'].map((sample, i) => (
                  <React.Fragment key={sample}>
                    {i > 0 && <span aria-hidden="true">·</span>}
                    <button
                      type="button"
                      onClick={() => setLookupQuery(sample)}
                      className="text-blue-700 hover:underline"
                    >
                      {sample}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            ) : lookupLoading ? (
              <div className="text-xs text-slate-500 py-2">Searching trains and stations...</div>
            ) : lookupTrains.length === 0 && lookupStations.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">
                No matching trains or stations found for &ldquo;{lookupQuery}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">
                    Matching Trains ({lookupTrains.length})
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {lookupTrains.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-slate-500">No trains matched.</div>
                    ) : (
                      lookupTrains.map((t) => (
                        <div
                          key={t.train_number}
                          className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => onInspectTrain(t.train_number)}
                            className="text-left min-w-0 flex-1"
                          >
                            <div className="font-medium text-slate-900 truncate">
                              <span className="font-mono text-blue-700 font-semibold mr-2">{t.train_number}</span>
                              {t.train_name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {t.origin_code} → {t.destination_code} · {t.train_type}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onTrackTrain(t.train_number)}
                            className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                          >
                            Track
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">
                    Matching Stations ({lookupStations.length})
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {lookupStations.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-slate-500">No stations matched.</div>
                    ) : (
                      lookupStations.map((st) => (
                        <button
                          key={st.station_code}
                          type="button"
                          onClick={() => onInspectStation(st.station_code)}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 text-xs text-left"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-blue-700 mr-2">{st.station_code}</span>
                            <span className="font-medium text-slate-900">{st.station_name}</span>
                          </div>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {st.state || st.railway_zone_code || 'View map'}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Calm 4-Column Network Coverage Strip */}
      <section className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Active 2026 Trains</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {activeCount.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
            {q.trains.normalized_count.toLocaleString()} total · 100% weekly-day verified
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Geocoded Stations</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {q.stations.valid_coordinates.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
            of {q.stations.normalized_count.toLocaleString()} ({((q.stations.valid_coordinates / Math.max(1, q.stations.normalized_count)) * 100).toFixed(1)}% WGS84)
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Passenger Stops</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {q.schedules.normalized_stop_count.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
            {q.graph.skipped_station_corridors_analyzed.toLocaleString()} corridors · {q.graph.verified_undirected_sections.toLocaleString()} links
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Boundaries &amp; Engine</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {rt?.india_admin_entities_count ?? 36} / {(rt?.india_districts_count ?? 737).toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            States &amp; Districts · SQLite 3 Indexed
          </div>
        </div>
      </section>

      {/* Latest December 2026 Featured Trains */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Latest 2026 Flagship &amp; Newly Launched Trains
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Includes overnight Vande Bharat Sleeper, coastal Vande Bharat, Amrit Bharat Express, and flagship Rajdhani services synced through {refDate}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('trains')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            Browse all {q.trains.normalized_count.toLocaleString()} trains <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Train</th>
                <th className="py-2.5 px-4">Route</th>
                <th className="py-2.5 px-4">Dep / Arr (IST)</th>
                <th className="py-2.5 px-4">Classes</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {featuredLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3 px-4"><div className="h-4 w-56 bg-slate-100 rounded" /></td>
                    <td className="py-3 px-4"><div className="h-4 w-32 bg-slate-100 rounded" /></td>
                    <td className="py-3 px-4"><div className="h-4 w-24 bg-slate-100 rounded" /></td>
                    <td className="py-3 px-4"><div className="h-4 w-20 bg-slate-100 rounded" /></td>
                    <td className="py-3 px-4"><div className="h-4 w-28 bg-slate-100 rounded ml-auto" /></td>
                  </tr>
                ))
              ) : (
                featuredTrains.map((t) => (
                  <tr key={t.train_number} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onInspectTrain(t.train_number)}
                        className="text-left group"
                      >
                        <div className="font-medium text-slate-900 group-hover:text-blue-700 transition-colors">
                          <span className="font-mono text-xs font-semibold text-blue-700 mr-2">{t.train_number}</span>
                          {t.train_name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {t.train_type} · {t.stop_count} stops · {t.operating_days?.length || 0} days/wk
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-mono font-medium text-slate-800">
                        {t.origin_code} → {t.destination_code}
                      </div>
                      <div className="text-slate-500 truncate max-w-[210px]">
                        {t.origin_name} to {t.destination_name}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {t.departure_time || '—'} → {t.arrival_time || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {(t.classes || []).join(' · ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => onInspectTrain(t.train_number)}
                          className="text-blue-700 hover:underline"
                        >
                          Timetable &amp; Fares
                        </button>
                        <span aria-hidden="true" className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => onTrackTrain(t.train_number)}
                          className="text-slate-600 hover:text-slate-900 hover:underline"
                        >
                          Track Live
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Explore All Capabilities (4 Flat Direct Pathways) */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Explore the Platform</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('stations')}
            className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-blue-600 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MapPin className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Stations &amp; India Map</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Pan and zoom across all 9,742 geocoded stations with 36 State &amp; UT and 737 District borders.
              </p>
            </div>
            <span className="text-xs font-medium text-blue-700 inline-flex items-center gap-1">
              Open interactive map <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('live')}
            className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-blue-600 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Radio className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Live Train Tracker</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Follow scheduled IST track progress, snap onboard device GPS to the route, or open official NTES.
              </p>
            </div>
            <span className="text-xs font-medium text-blue-700 inline-flex items-center gap-1">
              Track a train <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('overview')}
            className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-blue-600 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Database className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Zones &amp; Provenance</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Inspect all 18 Railway Zones, 68 Divisions, SQLite 3 storage metrics, and open-data source tiers.
              </p>
            </div>
            <span className="text-xs font-medium text-blue-700 inline-flex items-center gap-1">
              Inspect network <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('exports')}
            className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-blue-600 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Download className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Open Data &amp; SQL Exports</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Download normalized CSV, JSON, GeoJSON, full ZIP bundle, and PostgreSQL/PostGIS DDL schemas.
              </p>
            </div>
            <span className="text-xs font-medium text-blue-700 inline-flex items-center gap-1">
              Download datasets <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      </section>

      {/* Developer & Contact Section */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">About &amp; Contact</div>
          <h2 className="text-base font-semibold text-slate-900">
            Developed by Shubham Yadav · Made in Mumbai, India
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Independent open-source Indian Railways explorer built for travelers, commuters, and developers.
            Reach out for collaborations, timetable corrections, or feedback.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 text-xs shrink-0">
          <div>
            <span className="text-slate-400 mr-2">Email</span>
            <a
              href="mailto:shubhamyadavcodes@gmail.com"
              className="font-mono text-slate-800 hover:text-blue-700 hover:underline transition-colors"
            >
              shubhamyadavcodes@gmail.com
            </a>
          </div>
          <div>
            <span className="text-slate-400 mr-2">GitHub</span>
            <a
              href="https://github.com/134shubhamyadav"
              target="_blank"
              rel="noreferrer"
              className="font-mono text-slate-800 hover:text-blue-700 hover:underline transition-colors"
            >
              github.com/134shubhamyadav
            </a>
          </div>
          <div>
            <span className="text-slate-400 mr-2">LinkedIn</span>
            <a
              href="https://www.linkedin.com/in/shubham-yadav-dev"
              target="_blank"
              rel="noreferrer"
              className="font-mono text-slate-800 hover:text-blue-700 hover:underline transition-colors"
            >
              in/shubham-yadav-dev
            </a>
          </div>
          <div>
            <span className="text-slate-400 mr-2">Instagram</span>
            <a
              href="https://www.instagram.com/shubham.yadav.28"
              target="_blank"
              rel="noreferrer"
              className="font-mono text-slate-800 hover:text-blue-700 hover:underline transition-colors"
            >
              @shubham.yadav.28
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
