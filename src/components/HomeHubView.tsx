import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Database,
  Download,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Sparkles,
  TrainFront
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { StationAutocompleteInput } from './StationAutocompleteInput';
import { QuickFareCalculatorWidget } from './QuickFareCalculatorWidget';
import { RailHeroBackdrop } from './RailHeroBackdrop';
import { MotionShowcaseSection } from './MotionShowcaseSection';
import { RailGridWalkthroughVideo } from './RailGridWalkthroughVideo';
import { SavedBookmarksStrip } from './SavedBookmarksStrip';
import metrics from '../data/generated_metrics.json';
import {
  CountUpMetric,
  FlowingStepConnector,
  LusionCrosshairDivider,
  MaskedEditorialHeadline,
  RG_EASE_SETTLE,
  RG_EASE_SHEET,
  RG_SPRING_LENS,
  RG_SPRING_TACTILE,
  ScrollReveal,
  ShimmerSkeleton
} from './MotionPrimitives';
import { SurfaceFlat, SurfacePrimary } from './ui/card';
import { apiFetch } from '../lib/queryClient';
import { REPO_URL } from '../lib/utils';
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

const ROLE_SHOWCASE = [
  {
    id: 'travelers',
    label: 'Travelers',
    title: 'Plan smarter journeys with real routes & fare slabs.',
    desc: 'Compare direct and 1-transfer connections across India with transparent IRCA base fares, GST, and Tatkal surcharge estimates.',
    cta: 'Open Journey Planner',
    tab: 'planner',
    image: '/images/rail/vande_bharat_sleeper_jul2026.jpg'
  },
  {
    id: 'commuters',
    label: 'Daily Commuters',
    title: 'Track schedules & suburban corridors at a glance.',
    desc: 'Inspect station arrival patterns, 24-hour IST station activity load, and real-time GPS corridor snapping for active services.',
    cta: 'Open Schedule Tracker',
    tab: 'live',
    image: '/images/rail/vande_bharat_sleeper_jun2026.jpg'
  },
  {
    id: 'analysts',
    label: 'Data Analysts',
    title: `Audit ${metrics.stations_total.toLocaleString()} stations & ${metrics.scheduled_stops_total.toLocaleString()} scheduled stops.`,
    desc: `Explore ${metrics.zones_count - 1} Indian Railways zones plus Konkan Railway (${metrics.divisions_count} operational divisions), ${metrics.states_ut_count} States & UTs, ${metrics.districts_count} Districts, and automated data quality reports.`,
    cta: 'Explore Data Quality',
    tab: 'quality',
    image: '/images/rail/bangalore_rajdhani_apr2026.jpg'
  },
  {
    id: 'developers',
    label: 'Developers',
    title: 'Build with REST API v1, GeoJSON & SQLite exports.',
    desc: 'Download SHA-256 verified CSV/JSON/GeoJSON bundles, OpenAPI 3.1 specs, and PostGIS DDL schemas under MIT License.',
    cta: 'Open Developer Docs',
    tab: 'docs',
    image: '/images/rail/svdk_vande_bharat_apr2026.jpg'
  }
];

export const HomeHubView: React.FC<HomeHubViewProps> = ({
  overview,
  onLaunchJourney,
  onInspectTrain,
  onInspectStation,
  onTrackTrain,
  onNavigateTab
}) => {
  const commandDockRef = useRef<HTMLDivElement>(null);
  const [searchMode, setSearchMode] = useState<'journey' | 'lookup'>('journey');
  const [fromCode, setFromCode] = useState('');
  const [toCode, setToCode] = useState('');
  const [formHint, setFormHint] = useState<string | null>(null);
  const [swapCount, setSwapCount] = useState(0);
  const [bookingPreset, setBookingPreset] = useState<'60_GN' | '30_GN' | '7_GN' | '1_TQ'>('60_GN');
  const [activeRoleId, setActiveRoleId] = useState<string>('travelers');
  const [marqueePaused, setMarqueePaused] = useState<boolean>(false);

  const [lookupQuery, setLookupQuery] = useState('');
  const [debouncedLookup, setDebouncedLookup] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedLookup(lookupQuery.trim()), 180);
    return () => clearTimeout(timer);
  }, [lookupQuery]);

  const { data: featuredTrains = [], isLoading: featuredLoading } = useQuery({
    queryKey: ['featured-trains'],
    queryFn: async () => {
      const results = await Promise.all(
        FEATURED_TRAIN_NUMBERS.map((num) =>
          apiFetch<{ train?: TrainRecord }>(`/api/trains/${encodeURIComponent(num)}`)
            .then((j) => j.train || null)
            .catch(() => null)
        )
      );
      return results.filter((t): t is TrainRecord => Boolean(t));
    }
  });

  const { data: lookupData, isLoading: lookupLoading } = useQuery({
    queryKey: ['home-lookup', debouncedLookup],
    enabled: searchMode === 'lookup' && debouncedLookup.length >= 2,
    queryFn: async ({ signal }) => {
      const [tJson, sJson] = await Promise.all([
        apiFetch<{ items?: TrainRecord[] }>(
          `/api/trains?q=${encodeURIComponent(debouncedLookup)}&limit=6`,
          { signal }
        ).catch(() => ({ items: [] })),
        apiFetch<{
          items?: Array<{
            station_code: string;
            station_name: string;
            state: string | null;
            railway_zone_code: string | null;
          }>;
        }>(`/api/stations?q=${encodeURIComponent(debouncedLookup)}&limit=5&sortBy=trains_desc`, {
          signal
        }).catch(() => ({ items: [] }))
      ]);
      return {
        trains: tJson.items || [],
        stations: sJson.items || []
      };
    }
  });

  const lookupTrains = lookupData?.trains ?? [];
  const lookupStations = lookupData?.stations ?? [];

  const handleJourneySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFrom = fromCode.trim().toUpperCase();
    const cleanTo = toCode.trim().toUpperCase();
    if (!cleanFrom || !cleanTo) {
      setFormHint('Please enter both an origin and destination station.');
      return;
    }
    if (cleanFrom === cleanTo) {
      setFormHint('Origin and destination must be different stations.');
      return;
    }
    setFormHint(null);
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
  const refDate = String(overview.verification_reference_date || '').slice(0, 10) || '2026-12-31';

  const howItWorksSteps = [
    {
      num: '01',
      title: 'Search Any Corridor',
      body: 'Type official station names, codes, or train numbers with instant matching across 9,915 stations.',
      swatch: 'rg-swatch-blue',
      badgeBg: 'bg-[#0049ff] text-white',
      Icon: Search
    },
    {
      num: '02',
      title: 'Compare Routes & Fares',
      body: 'Evaluate direct trains, timed transfers, 60-day advance pricing, and Tatkal surcharges side by side.',
      swatch: 'rg-swatch-green',
      badgeBg: 'bg-[#2e7d32] text-white',
      Icon: BarChart3
    },
    {
      num: '03',
      title: 'Inspect Live Activity',
      body: 'Check 24-hour IST platform dwell load, active running days, and map-snapped corridor positions.',
      swatch: 'rg-swatch-yellow',
      badgeBg: 'bg-[#ffb300] text-[#111827]',
      Icon: Radio
    },
    {
      num: '04',
      title: 'Export Open Data',
      body: 'Download SHA-256 verified CSV, JSON, GeoJSON, and PostGIS DDL schemas via REST API v1.',
      swatch: 'rg-swatch-purple',
      badgeBg: 'bg-[#8e24aa] text-white',
      Icon: Download
    }
  ];

  const activeRole = ROLE_SHOWCASE.find((r) => r.id === activeRoleId) || ROLE_SHOWCASE[0];

  return (
    <div className="space-y-16 sm:space-y-24">
      {/* 1. Hero + Non-Overlapping Command Bar */}
      <RailHeroBackdrop>
        <div className="text-center flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: RG_EASE_SETTLE }}
            className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-white border border-blue-200/80 shadow-xs text-[11px] sm:text-xs font-semibold text-[#0049ff] max-w-full"
          >
            <span className="w-2 h-2 rounded-full bg-[#2e7d32] shrink-0" />
            <span>Snapshot {refDate} · {q.stations.normalized_count.toLocaleString()} stations · {activeCount.toLocaleString()} active 2026 trains</span>
          </motion.div>

          <MaskedEditorialHeadline
            words={[
              { text: 'Precision' },
              { text: 'Rail Intelligence', italic: true },
              { text: 'for' },
              { text: 'India.' }
            ]}
            className="mt-5 text-[clamp(36px,6vw,76px)] font-extrabold leading-[1.15] tracking-[-0.04em] text-[#0049ff] text-balance max-w-4xl"
          />

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: RG_EASE_SETTLE }}
            className="mt-4 max-w-[58ch] text-balance text-sm sm:text-lg leading-relaxed text-slate-600"
          >
            Plan direct and 1-transfer journeys, compare IRCA advance and Tatkal fare estimates, inspect hourly station activity profiles, and query open Indian Railways datasets.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3, ease: RG_EASE_SETTLE }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={() => commandDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="hg-paper-cta inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-6 sm:px-7 text-sm font-semibold rounded-full whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Plan a Journey</span>
              <ArrowRight className="w-4 h-4 rg-cta-arrow" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('stations')}
              className="lusion-dot-pill h-11 sm:h-12 cursor-pointer"
            >
              <span className="lusion-dot-pill-dot" />
              <span>Explore Stations Atlas</span>
            </button>
          </motion.div>
        </div>

        {/* Clean Non-Overlapping Glassmorphic Search Command Dock */}
        <motion.div
          ref={commandDockRef}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.35, ease: RG_EASE_SETTLE }}
          className="rg-search-dock relative mt-10 z-20"
        >
          <div
            aria-hidden="true"
            className="rg-search-glow pointer-events-none absolute -inset-x-4 -inset-y-3 rounded-[32px] blur-2xl opacity-50"
            style={{
              background:
                'radial-gradient(60% 80% at 50% 50%, rgba(255, 214, 0, 0.28), rgba(0, 149, 255, 0.16) 55%, transparent 80%)'
            }}
          />
          <SurfacePrimary className="rg-search-dock-surface relative p-4 sm:p-7 space-y-5 rounded-[28px] backdrop-blur-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-full self-start">
                {(
                  [
                    { id: 'journey', label: 'Plan a Journey' },
                    { id: 'lookup', label: 'Find Train or Station' }
                  ] as const
                ).map((tab) => {
                  const isSelected = searchMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSearchMode(tab.id)}
                      className={`relative px-4 py-1.5 text-xs font-semibold rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected ? 'text-white' : 'text-slate-600 hover:text-[#0f172a]'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="home-search-mode-lens"
                          transition={RG_SPRING_LENS}
                          aria-hidden="true"
                          className="absolute inset-0 bg-[#0049ff] rounded-full shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-slate-500 font-medium">
                Search by official Indian Railways station name or code
              </span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {searchMode === 'journey' ? (
                <motion.form
                  key="journey-form"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: RG_EASE_SETTLE } }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.13, ease: RG_EASE_SHEET } }}
                  onSubmit={handleJourneySubmit}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
                    <div className="md:col-span-4">
                      <StationAutocompleteInput
                        id="home-from-station"
                        label="From Station"
                        value={fromCode}
                        onChange={(code) => {
                          setFromCode(code);
                          if (formHint) setFormHint(null);
                        }}
                        placeholder="Search origin station or code"
                      />
                    </div>

                    <div className="md:col-span-1 flex justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          const prev = fromCode;
                          setFromCode(toCode);
                          setToCode(prev);
                          setSwapCount((c) => c + 1);
                        }}
                        aria-label="Swap origin and destination stations"
                        className="rg-cta h-10 w-10 inline-flex items-center justify-center border border-slate-200 bg-white rounded-full text-slate-600 hover:bg-blue-50 hover:border-[#0049ff]/40 hover:text-[#0049ff] shadow-xs cursor-pointer"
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
                        id="home-to-station"
                        label="To Station"
                        value={toCode}
                        onChange={(code) => {
                          setToCode(code);
                          if (formHint) setFormHint(null);
                        }}
                        placeholder="Search destination station or code"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label htmlFor="home-booking-window" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Booking Window
                      </label>
                      <select
                        id="home-booking-window"
                        value={bookingPreset}
                        onChange={(e) => setBookingPreset(e.target.value as '60_GN' | '30_GN' | '7_GN' | '1_TQ')}
                        className="hg-select w-full h-10 px-3 text-sm rounded-xl"
                      >
                        <option value="60_GN">60 Days Ahead (2 Months)</option>
                        <option value="30_GN">30 Days Ahead</option>
                        <option value="7_GN">7 Days Ahead</option>
                        <option value="1_TQ">1 Day Ahead (Tatkal)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">Popular:</span>
                      {POPULAR_CORRIDORS.map((c) => (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() =>
                            onLaunchJourney({
                              from: c.from,
                              to: c.to,
                              daysAhead: Number(bookingPreset.split('_')[0]) || 60,
                              quota: bookingPreset.endsWith('TQ') ? 'TQ' : 'GN'
                            })
                          }
                          className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#0049ff] font-medium transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="hg-paper-cta inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-semibold rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>Search trains</span>
                      <ArrowRight className="w-4 h-4 rg-cta-arrow" />
                    </button>
                  </div>
                  {formHint && (
                    <div role="alert" className="text-xs text-red-600 font-medium">
                      {formHint}
                    </div>
                  )}
                </motion.form>
              ) : (
                <motion.div
                  key="lookup-panel"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: RG_EASE_SETTLE } }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.13, ease: RG_EASE_SHEET } }}
                  className="space-y-4"
                >
                  <div className="rg-search-field">
                    <label htmlFor="home-unified-lookup" className="sr-only">
                      Search train number, train name, or station
                    </label>
                    <Search className="rg-search-icon w-4 h-4 text-[#0049ff] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="home-unified-lookup"
                      type="text"
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                      placeholder="Search by train number, train name, or station"
                      className="hg-input rg-search-input w-full pl-10 pr-4 h-11 text-sm rounded-xl"
                    />
                  </div>

                  {lookupQuery.trim().length < 2 ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">Try:</span>
                      {['Vande Bharat Sleeper', 'Amrit Bharat', '12951', '26655', 'Varanasi', 'Madgaon'].map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => setLookupQuery(sample)}
                          className="px-2.5 py-1 rounded-full bg-blue-50 text-[#0049ff] hover:bg-blue-100 font-medium transition-colors cursor-pointer"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                  ) : lookupLoading ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                      <ShimmerSkeleton className="h-28 rounded-xl" />
                      <ShimmerSkeleton className="h-28 rounded-xl" />
                    </div>
                  ) : lookupTrains.length === 0 && lookupStations.length === 0 ? (
                    <div className="text-sm text-slate-500 py-2">
                      No matching trains or stations found for &ldquo;{lookupQuery}&rdquo;.
                    </div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: RG_EASE_SETTLE } }}
                      className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-700 mb-2">
                          Matching Trains ({lookupTrains.length})
                        </div>
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                          {lookupTrains.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-slate-500">No trains matched.</div>
                          ) : (
                            lookupTrains.map((t) => (
                              <div
                                key={t.train_number}
                                className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-blue-50/50 transition-colors text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => onInspectTrain(t.train_number)}
                                  className="text-left min-w-0 flex-1 cursor-pointer"
                                >
                                  <div className="font-semibold text-[#0f172a] truncate">
                                    <span className="font-mono text-[#0049ff] mr-2">{t.train_number}</span>
                                    {t.train_name}
                                  </div>
                                  <div className="text-xs text-slate-500 font-mono">
                                    {t.origin_code} → {t.destination_code} · {t.train_type}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onTrackTrain(t.train_number)}
                                  className="text-xs font-semibold text-[#0049ff] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Track
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-semibold text-slate-700 mb-2">
                          Matching Stations ({lookupStations.length})
                        </div>
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                          {lookupStations.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-slate-500">No stations matched.</div>
                          ) : (
                            lookupStations.map((st) => (
                              <button
                                key={st.station_code}
                                type="button"
                                onClick={() => onInspectStation(st.station_code)}
                                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-blue-50/50 transition-colors text-xs text-left cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono font-semibold text-[#0049ff] mr-2">{st.station_code}</span>
                                  <span className="font-semibold text-[#0f172a]">{st.station_name}</span>
                                </div>
                                <span className="text-xs text-slate-500 shrink-0">
                                  {st.state || st.railway_zone_code || 'View atlas'}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </SurfacePrimary>
        </motion.div>

        <div className="mt-6">
          <SavedBookmarksStrip
            onLaunchJourney={onLaunchJourney}
            onInspectTrain={onInspectTrain}
            onInspectStation={onInspectStation}
          />
        </div>
      </RailHeroBackdrop>

      {/* 2. Dumroo Interactive Module Switcher with Genuine 2026 Photography */}
      <LusionCrosshairDivider label="01 · INTELLIGENCE ENGINES" />
      <MotionShowcaseSection
        activeTrainsCount={activeCount}
        geocodedStationsCount={q.stations.valid_coordinates}
        normalizedStopsCount={q.schedules.normalized_stop_count}
        onNavigateTab={onNavigateTab}
      />

      {/* 3. Inline 3-Minute RailGrid Walkthrough Video (loads only on click) */}
      <LusionCrosshairDivider label="VIDEO WALKTHROUGH · 3 MIN" />
      <RailGridWalkthroughVideo />

      {/* 4. High-Contrast Dark Role Showcase Card */}
      <LusionCrosshairDivider label="02 · BUILT FOR EVERYONE" />
      <ScrollReveal>
        <section className="relative rounded-[32px] overflow-hidden bg-[#0b1120] text-white shadow-[0_30px_70px_-24px_rgba(15,23,42,0.45)] min-h-[420px] flex items-stretch">
          <AnimatePresence mode="wait" initial={false}>
            <motion.img
              key={activeRole.id}
              src={activeRole.image}
              alt={activeRole.label}
              initial={{ opacity: 0, scale: 1.03 }}
              animate={{ opacity: 0.62, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: RG_EASE_SETTLE }}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          </AnimatePresence>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0b1120]/95 via-[#0b1120]/75 to-[#0b1120]/25"
          />

          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8 lg:gap-10">
            <div className="space-y-4 lg:w-[290px] shrink-0">
              <div className="text-xs font-bold uppercase tracking-widest text-[#ffd600]">
                Who Should Use RailGrid
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                {ROLE_SHOWCASE.map((role) => {
                  const active = role.id === activeRole.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => setActiveRoleId(role.id)}
                      className={`group flex items-center gap-3 px-4 py-3 rounded-full text-sm font-semibold transition-all duration-300 cursor-pointer border ${
                        active
                          ? 'bg-[#0049ff] border-[#60a5fa] text-white shadow-[0_12px_28px_-8px_rgba(0,73,255,0.65)]'
                          : 'bg-white/10 backdrop-blur-md border-white/15 text-white/85 hover:bg-white/20'
                      }`}
                    >
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 ${active ? 'border-white/50 bg-white/20' : 'border-white/30'}`}>
                        <Plus className={`w-3.5 h-3.5 transition-transform ${active ? 'rotate-45' : ''}`} />
                      </span>
                      <span className="truncate">{role.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeRole.id}
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.28, ease: RG_EASE_SETTLE }}
                className="max-w-xl space-y-5"
              >
                <h2 className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-[-0.03em] leading-[1.1] text-white">
                  {activeRole.title}
                </h2>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                  {activeRole.desc}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab(activeRole.tab)}
                  className="hg-amber-cta inline-flex items-center gap-2 h-11 px-6 rounded-full text-sm font-semibold cursor-pointer"
                >
                  <span>{activeRole.cta}</span>
                  <ArrowRight className="w-4 h-4 rg-cta-arrow" />
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>
      </ScrollReveal>

      {/* 5. How It Works 01-04 Step Cards with Multi-Color Flowing SVG Wave */}
      <LusionCrosshairDivider label="03 · WORKFLOW" />
      <ScrollReveal>
        <section className="relative space-y-10 py-4">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-blue-100 shadow-xs text-xs font-bold tracking-wider uppercase text-[#0049ff]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0049ff]" />
              <span>How It Works</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#ff6d00]" />
            </div>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0f172a]">
              Simple Steps to Smarter Rail Travel
            </h2>
          </div>

          <div className="relative">
            <FlowingStepConnector className="hidden lg:block absolute top-1/2 -translate-y-1/2 inset-x-0 z-0" />

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-4">
              {howItWorksSteps.map((step) => {
                const Icon = step.Icon;
                return (
                  <div
                    key={step.num}
                    className="relative bg-white rounded-[28px] p-6 pt-8 border border-slate-200/80 shadow-[0_18px_40px_-20px_rgba(15,23,42,0.14)] hover:-translate-y-1.5 transition-all duration-300 flex flex-col items-center text-center"
                  >
                    <span
                      className={`absolute -top-4 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full flex items-center justify-center text-xs font-mono font-bold shadow-md ${step.badgeBg}`}
                    >
                      {step.num}
                    </span>
                    <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-5 text-white shadow-sm ${step.swatch}`}>
                      <Icon className="w-7 h-7 drop-shadow-sm" />
                    </div>
                    <h3 className="text-lg font-bold text-[#0f172a] tracking-tight">{step.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">{step.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* 6. Quick Multi-Class Fare Estimator */}
      <ScrollReveal>
        <QuickFareCalculatorWidget
          instanceId="home"
          onLaunchRouteSearch={onLaunchJourney}
        />
      </ScrollReveal>

      {/* 7. Flagship Trains Infinite Marquee with WCAG Pause/Play */}
      <LusionCrosshairDivider label="04 · FLAGSHIP SERVICES" />
      <ScrollReveal>
        <section aria-label="Featured Indian Railways services" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[#0f172a]">
                Featured 2026 Flagship Services
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Vande Bharat Sleeper, Amrit Bharat Express, and Rajdhani timetables synced through {refDate}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMarqueePaused((p) => !p)}
              aria-label={marqueePaused ? 'Play scrolling train cards' : 'Pause scrolling train cards'}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 hover:border-[#0049ff]/40 text-xs font-semibold text-slate-700 hover:text-[#0049ff] shadow-xs transition-colors cursor-pointer"
            >
              {marqueePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{marqueePaused ? 'Play reel' : 'Pause reel'}</span>
            </button>
          </div>

          <div className="rg-marquee-wrap rg-edge-fade-x overflow-hidden py-3">
            {featuredLoading ? (
              <div className="flex gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <ShimmerSkeleton key={i} className="h-32 w-72 rounded-3xl shrink-0" />
                ))}
              </div>
            ) : featuredTrains.length > 0 ? (
              <div
                className="rg-marquee-track gap-5"
                data-paused={marqueePaused ? 'true' : 'false'}
              >
                {[...featuredTrains, ...featuredTrains].map((item, idx) => (
                  <button
                    key={`${item.train_number}-${idx}`}
                    type="button"
                    onClick={() => onInspectTrain(item.train_number)}
                    className="rg-marquee-card w-[280px] sm:w-[310px] p-5 text-left shrink-0 cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-[#0049ff] font-mono text-xs font-bold tabular-nums shrink-0">
                        <TrainFront className="w-3.5 h-3.5" />
                        {item.train_number}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 truncate">
                        {item.train_type}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#0f172a] line-clamp-1">
                      {item.train_name}
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono text-slate-600 pt-2 border-t border-slate-100">
                      <span>{item.origin_code} → {item.destination_code}</span>
                      <span className="text-[#2e7d32] font-bold">
                        {item.total_distance_km ? `${item.total_distance_km.toLocaleString()} km` : `${item.stop_count} stops`}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      </ScrollReveal>

      {/* 8. Network Scale Stats + Snapshot Table */}
      <ScrollReveal>
        <section className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-blue-100 shadow-sm space-y-2">
              <div className="h-1.5 w-14 rounded-full rg-swatch-blue" />
              <div className="text-xs font-bold text-[#0049ff] uppercase tracking-wider">Active 2026 Trains</div>
              <div className="text-3xl sm:text-4xl font-bold text-[#0f172a]">
                <CountUpMetric value={activeCount} />
              </div>
              <div className="text-xs font-mono text-slate-500">{q.trains.normalized_count.toLocaleString()} total verified</div>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-emerald-100 shadow-sm space-y-2">
              <div className="h-1.5 w-14 rounded-full rg-swatch-green" />
              <div className="text-xs font-bold text-[#2e7d32] uppercase tracking-wider">Geocoded Stations</div>
              <div className="text-3xl sm:text-4xl font-bold text-[#0f172a]">
                <CountUpMetric value={q.stations.valid_coordinates} />
              </div>
              <div className="text-xs font-mono text-slate-500">
                {((q.stations.valid_coordinates / Math.max(1, q.stations.normalized_count)) * 100).toFixed(1)}% WGS84 mapped
              </div>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-purple-100 shadow-sm space-y-2">
              <div className="h-1.5 w-14 rounded-full rg-swatch-purple" />
              <div className="text-xs font-bold text-[#7b1fa2] uppercase tracking-wider">Scheduled Stops</div>
              <div className="text-3xl sm:text-4xl font-bold text-[#0f172a]">
                <CountUpMetric value={q.schedules.normalized_stop_count} />
              </div>
              <div className="text-xs font-mono text-slate-500">{q.graph.verified_undirected_sections.toLocaleString()} network links</div>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-amber-200 shadow-sm space-y-2">
              <div className="h-1.5 w-14 rounded-full rg-swatch-yellow" />
              <div className="text-xs font-bold text-[#ca8a04] uppercase tracking-wider">States &amp; Districts</div>
              <div className="text-3xl sm:text-4xl font-bold text-[#0f172a] tabular-nums">
                {rt?.india_admin_entities_count ?? 36} / {(rt?.india_districts_count ?? 737).toLocaleString()}
              </div>
              <div className="text-xs font-mono text-slate-500">SQLite 3 Indexed</div>
            </div>
          </div>

          <SurfaceFlat className="overflow-hidden rounded-3xl">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
              <div className="text-sm font-bold text-[#0f172a]">Timetable Snapshot</div>
              <button
                type="button"
                onClick={() => onNavigateTab('trains')}
                className="rg-cta inline-flex items-center gap-1.5 text-xs font-semibold text-[#0049ff] hover:underline cursor-pointer"
              >
                <span>Browse all {q.trains.normalized_count.toLocaleString()} trains</span>
                <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
              </button>
            </div>
            <div className="overflow-x-auto w-full">
              <table className="w-full min-w-[680px] text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                    <th scope="col" className="py-3 px-5">Train</th>
                    <th scope="col" className="py-3 px-5">Route</th>
                    <th scope="col" className="py-3 px-5">Dep / Arr (IST)</th>
                    <th scope="col" className="py-3 px-5">Classes</th>
                    <th scope="col" className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {featuredLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i}>
                        <td className="py-3.5 px-5"><ShimmerSkeleton className="h-4 w-56" /></td>
                        <td className="py-3.5 px-5"><ShimmerSkeleton className="h-4 w-32" /></td>
                        <td className="py-3.5 px-5"><ShimmerSkeleton className="h-4 w-24" /></td>
                        <td className="py-3.5 px-5"><ShimmerSkeleton className="h-4 w-20" /></td>
                        <td className="py-3.5 px-5"><ShimmerSkeleton className="h-4 w-28 ml-auto" /></td>
                      </tr>
                    ))
                  ) : (
                    featuredTrains.map((t) => (
                      <tr key={t.train_number} className="hover:bg-blue-50/40 transition-colors duration-150">
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => onInspectTrain(t.train_number)}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-semibold text-[#0f172a] group-hover:text-[#0049ff] transition-colors">
                              <span className="font-mono text-xs font-bold text-[#0049ff] mr-2.5">{t.train_number}</span>
                              {t.train_name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {t.train_type} · {t.stop_count} stops · {t.operating_days?.length || 0} days/wk
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-5 text-xs">
                          <div className="font-mono font-semibold text-slate-800">
                            {t.origin_code} → {t.destination_code}
                          </div>
                          <div className="text-slate-500 truncate max-w-[200px]">
                            {t.origin_name} to {t.destination_name}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {t.departure_time || '—'} → {t.arrival_time || '—'}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-xs text-slate-500">
                          {(t.classes || []).join(' · ') || '—'}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3 text-xs font-semibold">
                            <button
                              type="button"
                              onClick={() => onInspectTrain(t.train_number)}
                              className="text-[#0049ff] hover:underline cursor-pointer"
                            >
                              Timetable
                            </button>
                            <span aria-hidden="true" className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => onTrackTrain(t.train_number)}
                              className="text-slate-600 hover:text-[#0049ff] cursor-pointer"
                            >
                              Tracker
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SurfaceFlat>
        </section>
      </ScrollReveal>

      {/* 9. Unified Open Platform CTA */}
      <LusionCrosshairDivider label="05 · OPEN DATA ATLAS" />
      <ScrollReveal>
        <section className="rounded-[32px] bg-gradient-to-br from-[#eef4ff] via-white to-[#fff9e6] border border-blue-100 p-6 sm:p-12 shadow-[0_20px_50px_-24px_rgba(0,73,255,0.16)] flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-4 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0049ff]">
              <Database className="w-4 h-4" />
              <span>Unified Open Platform</span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] leading-[1.08] text-[#0f172a]">
              One Open Data Atlas.{' '}
              <span className="text-[#0049ff] font-semibold">Endless Rail Insights.</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Independent open-source Indian Railways platform built by Shubham Yadav in Mumbai, India. Explore timetables, export SQLite/GeoJSON, or integrate REST API v1.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigateTab('exports')}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#0049ff] hover:bg-[#325bff] text-white text-sm font-semibold shadow-[0_10px_24px_-6px_rgba(0,73,255,0.5)] transition-all cursor-pointer"
              >
                <span>Get Started with Exports</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-white border border-slate-200 hover:border-[#0049ff]/40 text-slate-800 hover:text-[#0049ff] text-sm font-semibold transition-all"
              >
                <span>View on GitHub</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 shrink-0 lg:w-[340px]">
            <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-sm text-center space-y-2">
              <div className="h-1.5 w-full rounded-full rg-swatch-blue" />
              <div className="text-xl sm:text-2xl font-bold text-[#0049ff]">CSV</div>
              <div className="text-xs text-slate-500">Stations &amp; Trains</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-purple-100 shadow-sm text-center space-y-2">
              <div className="h-1.5 w-full rounded-full rg-swatch-purple" />
              <div className="text-xl sm:text-2xl font-bold text-[#7b1fa2]">JSON</div>
              <div className="text-xs text-slate-500">REST API v1</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm text-center space-y-2">
              <div className="h-1.5 w-full rounded-full rg-swatch-green" />
              <div className="text-xl sm:text-2xl font-bold text-[#2e7d32]">GeoJSON</div>
              <div className="text-xs text-slate-500">Network Links</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-amber-200 shadow-sm text-center space-y-2">
              <div className="h-1.5 w-full rounded-full rg-swatch-yellow" />
              <div className="text-xl sm:text-2xl font-bold text-[#ca8a04]">SQLite</div>
              <div className="text-xs text-slate-500">Indexed Engine</div>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
};
