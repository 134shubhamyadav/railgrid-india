import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Database,
  Download,
  MapPin,
  Radio,
  Search
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { StationAutocompleteInput } from './StationAutocompleteInput';
import { QuickFareCalculatorWidget } from './QuickFareCalculatorWidget';
import { RailHeroBackdrop } from './RailHeroBackdrop';
import { MotionShowcaseSection } from './MotionShowcaseSection';
import { SavedBookmarksStrip } from './SavedBookmarksStrip';
import {
  CountUpMetric,
  MaskedEditorialHeadline,
  RG_EASE_SETTLE,
  RG_EASE_SHEET,
  RG_SPRING_LENS,
  RG_SPRING_TACTILE,
  ScrollReveal,
  ShimmerSkeleton,
  TiltDeckCard
} from './MotionPrimitives';
import { SurfaceFlat, SurfacePrimary, SurfaceSecondary } from './ui/card';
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
  const commandDockRef = useRef<HTMLDivElement>(null);
  const [searchMode, setSearchMode] = useState<'journey' | 'lookup'>('journey');
  const [fromCode, setFromCode] = useState('');
  const [toCode, setToCode] = useState('');
  const [formHint, setFormHint] = useState<string | null>(null);
  const [swapCount, setSwapCount] = useState(0);
  const [bookingPreset, setBookingPreset] = useState<'60_GN' | '30_GN' | '7_GN' | '1_TQ'>('60_GN');

  const [lookupQuery, setLookupQuery] = useState('');
  const [debouncedLookup, setDebouncedLookup] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedLookup(lookupQuery.trim()), 180);
    return () => clearTimeout(timer);
  }, [lookupQuery]);

  // Featured flagship trains loaded directly from backend dataset (shared by marquee + flagship table)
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
  const refDate = String(overview.verification_reference_date || '').slice(0, 10) || '2026-12-29';

  const capabilityDeck = [
    {
      num: '01',
      title: 'Stations & Activity Atlas',
      metric: `${q.stations.valid_coordinates.toLocaleString()} geocoded stations`,
      body: 'Explore 36 State & UT boundaries, 737 Districts, and 24-hour IST scheduled platform activity profiles.',
      cta: 'Open stations atlas',
      icon: MapPin,
      tab: 'stations'
    },
    {
      num: '02',
      title: 'Schedule & GPS Tracker',
      metric: `${activeCount.toLocaleString()} active 2026 trains`,
      body: 'Follow timetable IST interpolation, snap optional device GPS onto the route corridor, or connect an external feed.',
      cta: 'Open schedule tracker',
      icon: Radio,
      tab: 'live'
    },
    {
      num: '03',
      title: 'Zones & Provenance Graph',
      metric: `${q.schedules.normalized_stop_count.toLocaleString()} scheduled stops`,
      body: 'Audit 18 Indian Railways zones plus Konkan Railway, 68 divisions, and SQLite 3 indexed source tiers.',
      cta: 'Inspect railway zones',
      icon: Database,
      tab: 'overview'
    },
    {
      num: '04',
      title: 'Open Data & REST API v1',
      metric: `Synced ${refDate} · MIT`,
      body: 'Download normalized CSV, JSON, GeoJSON, OpenAPI 3.1 specs, and exportable PostGIS DDL schemas.',
      cta: 'Open Exports & SQL',
      icon: Download,
      tab: 'exports'
    }
  ];

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* 1. Hero & Prominent Command Dock */}
      <RailHeroBackdrop>
        <div className="text-center flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: RG_EASE_SETTLE }}
            className="text-xs font-mono tabular-nums text-[#f5f3ef]/68 tracking-wide"
          >
            Snapshot {refDate} · {q.stations.normalized_count.toLocaleString()} stations · {activeCount.toLocaleString()} active 2026 trains
          </motion.div>

          <MaskedEditorialHeadline
            words={[
              { text: 'Precision' },
              { text: 'rail', italic: true },
              { text: 'intelligence' },
              { text: 'for' },
              { text: 'India.' }
            ]}
            className="mt-4 font-serif text-[clamp(40px,6vw,82px)] font-normal leading-[1.03] tracking-[-0.03em] text-[#f5f3ef] text-balance max-w-4xl"
          />

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: RG_EASE_SETTLE }}
            className="mt-5 max-w-[58ch] text-balance text-base sm:text-lg leading-relaxed text-[#f5f3ef]/75"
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
              className="hg-paper-cta inline-flex items-center justify-center gap-2.5 h-12 px-6 text-sm sm:text-[15px] font-medium rounded-full whitespace-nowrap cursor-pointer"
            >
              <span>Plan a journey</span>
              <ArrowRight className="w-4 h-4 rg-cta-arrow" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('stations')}
              className="hg-glass-cta inline-flex items-center justify-center gap-2.5 h-12 px-6 text-sm sm:text-[15px] font-medium rounded-full whitespace-nowrap cursor-pointer"
            >
              <span>Explore stations atlas</span>
              <ArrowRight className="w-4 h-4 rg-cta-arrow" />
            </button>
          </motion.div>
        </div>

        {/* Focal Search Command Dock (Primary Surface) */}
        <motion.div
          ref={commandDockRef}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.36, ease: RG_EASE_SETTLE }}
          className="mt-10 sm:mt-12"
        >
          <SurfacePrimary className="p-5 sm:p-7 space-y-5 backdrop-blur-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-white/[0.05] border border-white/[0.09] rounded-full self-start">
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
                      className={`relative px-4 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected ? 'text-[#17161a]' : 'text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="home-search-mode-lens"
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
              <span className="text-xs text-[#f5f3ef]/58">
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
                        className="rg-cta h-10 w-10 inline-flex items-center justify-center border border-white/14 bg-white/[0.04] rounded-full text-[#f5f3ef]/75 hover:bg-white/[0.1] hover:border-[#e3c28d]/45 hover:text-[#f5f3ef] cursor-pointer"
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
                      <label htmlFor="home-booking-window" className="block text-xs font-medium text-[#f5f3ef]/68 mb-1.5">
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

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#f5f3ef]/58">
                      <span className="font-medium text-[#f5f3ef]/85">Popular routes:</span>
                      {POPULAR_CORRIDORS.map((c, idx) => (
                        <React.Fragment key={c.label}>
                          {idx > 0 && (
                            <span aria-hidden="true" className="text-white/20">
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
                            className="text-[#f5f3ef]/75 hover:text-[#e3c28d] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {c.label}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="hg-paper-cta inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>Search trains</span>
                      <ArrowRight className="w-4 h-4 rg-cta-arrow" />
                    </button>
                  </div>
                  {formHint && (
                    <div role="alert" className="text-xs text-[#f08a6b] font-medium">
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
                  <div className="relative">
                    <label htmlFor="home-unified-lookup" className="sr-only">
                      Search train number, train name, or station
                    </label>
                    <Search className="w-4 h-4 text-[#e3c28d]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="home-unified-lookup"
                      type="text"
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                      placeholder="Search by train number, train name, or station"
                      className="hg-input w-full pl-10 pr-4 h-11 text-sm rounded-xl"
                    />
                  </div>

                  {lookupQuery.trim().length < 2 ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#f5f3ef]/58">
                      <span className="font-medium text-[#f5f3ef]/85">Try:</span>
                      {['Vande Bharat Sleeper', 'Amrit Bharat', '12951', '26655', 'Varanasi', 'Madgaon'].map((sample, i) => (
                        <React.Fragment key={sample}>
                          {i > 0 && <span aria-hidden="true" className="text-white/20">·</span>}
                          <button
                            type="button"
                            onClick={() => setLookupQuery(sample)}
                            className="text-[#e3c28d] hover:text-[#f5f3ef] transition-colors cursor-pointer"
                          >
                            {sample}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                  ) : lookupLoading ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                      <ShimmerSkeleton className="h-28 rounded-xl" />
                      <ShimmerSkeleton className="h-28 rounded-xl" />
                    </div>
                  ) : lookupTrains.length === 0 && lookupStations.length === 0 ? (
                    <div className="text-sm text-[#f5f3ef]/58 py-2">
                      No matching trains or stations found for &ldquo;{lookupQuery}&rdquo;.
                    </div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: RG_EASE_SETTLE } }}
                      className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1"
                    >
                      <div>
                        <div className="text-xs font-medium text-[#f5f3ef]/62 mb-2">
                          Matching Trains ({lookupTrains.length})
                        </div>
                        <div className="divide-y divide-white/[0.06] border border-white/[0.1] rounded-xl overflow-hidden bg-black/35">
                          {lookupTrains.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-[#f5f3ef]/50">No trains matched.</div>
                          ) : (
                            lookupTrains.map((t) => (
                              <div
                                key={t.train_number}
                                className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.05] transition-colors text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => onInspectTrain(t.train_number)}
                                  className="text-left min-w-0 flex-1 cursor-pointer"
                                >
                                  <div className="font-medium text-[#f5f3ef] truncate">
                                    <span className="font-mono text-[#e3c28d] font-semibold mr-2">{t.train_number}</span>
                                    {t.train_name}
                                  </div>
                                  <div className="text-xs text-[#f5f3ef]/52 font-mono">
                                    {t.origin_code} → {t.destination_code} · {t.train_type}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onTrackTrain(t.train_number)}
                                  className="text-xs font-medium text-[#e3c28d] hover:text-[#f5f3ef] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Track
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-medium text-[#f5f3ef]/62 mb-2">
                          Matching Stations ({lookupStations.length})
                        </div>
                        <div className="divide-y divide-white/[0.06] border border-white/[0.1] rounded-xl overflow-hidden bg-black/35">
                          {lookupStations.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-[#f5f3ef]/50">No stations matched.</div>
                          ) : (
                            lookupStations.map((st) => (
                              <button
                                key={st.station_code}
                                type="button"
                                onClick={() => onInspectStation(st.station_code)}
                                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.05] transition-colors text-xs text-left cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono font-semibold text-[#e3c28d] mr-2">{st.station_code}</span>
                                  <span className="font-medium text-[#f5f3ef]">{st.station_name}</span>
                                </div>
                                <span className="text-xs text-[#f5f3ef]/52 shrink-0">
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
      </RailHeroBackdrop>

      <SavedBookmarksStrip
        onLaunchJourney={onLaunchJourney}
        onInspectTrain={onInspectTrain}
        onInspectStation={onInspectStation}
      />

      {/* 2. API-Driven Featured Corridor Ticker (Zero hardcoded duplicate strings) */}
      <ScrollReveal>
        <section aria-label="Featured Indian Railways services" className="rg-marquee-wrap rg-edge-fade-x overflow-hidden py-2">
          {featuredLoading ? (
            <div className="flex gap-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <ShimmerSkeleton key={i} className="h-10 w-64 rounded-xl shrink-0" />
              ))}
            </div>
          ) : featuredTrains.length > 0 ? (
            <div className="rg-marquee-track gap-3">
              {[...featuredTrains, ...featuredTrains].map((item, idx) => (
                <button
                  key={`${item.train_number}-${idx}`}
                  type="button"
                  onClick={() => onInspectTrain(item.train_number)}
                  className="group flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0e0f13] border border-white/[0.09] hover:border-[#e3c28d]/45 hover:bg-[#131419] transition-colors shrink-0 text-left cursor-pointer"
                >
                  <span className="font-mono text-xs font-semibold text-[#e3c28d] tabular-nums">
                    {item.train_number}
                  </span>
                  <span className="text-xs font-medium text-[#f5f3ef]/90 group-hover:text-[#f5f3ef] whitespace-nowrap">
                    {item.train_name}
                  </span>
                  <span className="text-xs font-mono text-[#f5f3ef]/48 whitespace-nowrap">
                    · {item.origin_code} → {item.destination_code}
                    {item.total_distance_km ? ` · ${item.total_distance_km.toLocaleString()} km` : ''}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      </ScrollReveal>

      {/* 3. Interactive Module Preview */}
      <MotionShowcaseSection
        activeTrainsCount={activeCount}
        geocodedStationsCount={q.stations.valid_coordinates}
        normalizedStopsCount={q.schedules.normalized_stop_count}
        onNavigateTab={onNavigateTab}
      />

      {/* 4. Capability Deck */}
      <ScrollReveal>
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
              Every rail workflow, <em className="italic text-[#f5f3ef]/62">unified in one workspace.</em>
            </h2>
            <div className="text-xs font-mono tabular-nums text-[#f5f3ef]/52">
              {rt?.india_admin_entities_count ?? 36} States &amp; UTs · {(rt?.india_districts_count ?? 737).toLocaleString()} Districts · SQLite 3 Indexed
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 [perspective:1100px]">
            {capabilityDeck.map((card) => {
              const Icon = card.icon;
              return (
                <TiltDeckCard
                  key={card.num}
                  onClick={() => onNavigateTab(card.tab)}
                  className="text-left rounded-2xl p-6 flex flex-col justify-between min-h-[248px] group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-serif text-3xl font-light text-[#e3c28d]/85 leading-none">
                      {card.num}
                    </span>
                    <Icon className="w-4 h-4 text-[#f5f3ef]/48 group-hover:text-[#e3c28d] transition-colors shrink-0" />
                  </div>

                  <div className="mt-6 space-y-2">
                    <div className="text-xs font-mono tabular-nums text-[#e3c28d]/90">
                      {card.metric}
                    </div>
                    <div className="font-serif text-xl font-normal text-[#f5f3ef] leading-snug">
                      {card.title}
                    </div>
                    <p className="text-sm text-[#f5f3ef]/62 leading-relaxed">
                      {card.body}
                    </p>
                  </div>

                  <div className="mt-6 pt-3.5 border-t border-white/[0.08] flex items-center justify-between text-xs font-medium text-[#f5f3ef]/85 group-hover:text-[#e3c28d] transition-colors">
                    <span>{card.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
                  </div>
                </TiltDeckCard>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* 5. Quick Multi-Class Fare Estimator */}
      <ScrollReveal>
        <QuickFareCalculatorWidget
          instanceId="home"
          onLaunchRouteSearch={onLaunchJourney}
        />
      </ScrollReveal>

      {/* 6. Flagship 2026 Trains Flat Table */}
      <ScrollReveal>
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
                Featured 2026 <em className="italic text-[#f5f3ef]/62">flagship services.</em>
              </h2>
              <p className="text-sm text-[#f5f3ef]/58 mt-1">
                Overnight Vande Bharat Sleeper, Vande Bharat Express, Amrit Bharat Express, and Rajdhani timetables synced through {refDate}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('trains')}
              className="rg-cta inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#e3c28d] hover:text-[#f5f3ef] self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Browse all {q.trains.normalized_count.toLocaleString()} trains</span>
              <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
            </button>
          </div>

          <SurfaceFlat className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/[0.09] bg-white/[0.03] text-xs font-medium text-[#f5f3ef]/58">
                    <th scope="col" className="py-3 px-5">Train</th>
                    <th scope="col" className="py-3 px-5">Route</th>
                    <th scope="col" className="py-3 px-5">Dep / Arr (IST)</th>
                    <th scope="col" className="py-3 px-5">Classes</th>
                    <th scope="col" className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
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
                      <tr key={t.train_number} className="hover:bg-white/[0.03] transition-colors duration-150">
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => onInspectTrain(t.train_number)}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-medium text-[#f5f3ef] group-hover:text-[#e3c28d] transition-colors">
                              <span className="font-mono text-xs font-semibold text-[#e3c28d] mr-2.5">{t.train_number}</span>
                              {t.train_name}
                            </div>
                            <div className="text-xs text-[#f5f3ef]/52 mt-0.5">
                              {t.train_type} · {t.stop_count} stops · {t.operating_days?.length || 0} days/wk
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-5 text-xs">
                          <div className="font-mono font-medium text-[#f5f3ef]/90">
                            {t.origin_code} → {t.destination_code}
                          </div>
                          <div className="text-[#f5f3ef]/52 truncate max-w-[220px]">
                            {t.origin_name} to {t.destination_name}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-[#f5f3ef]/85 whitespace-nowrap">
                          {t.departure_time || '—'} → {t.arrival_time || '—'}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#f5f3ef]/62">
                          {(t.classes || []).join(' · ') || '—'}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3 text-xs font-medium">
                            <button
                              type="button"
                              onClick={() => onInspectTrain(t.train_number)}
                              className="text-[#e3c28d] hover:text-[#f5f3ef] transition-colors cursor-pointer"
                            >
                              Timetable &amp; Fares
                            </button>
                            <span aria-hidden="true" className="text-white/15">|</span>
                            <button
                              type="button"
                              onClick={() => onTrackTrain(t.train_number)}
                              className="text-[#f5f3ef]/68 hover:text-[#f5f3ef] transition-colors cursor-pointer"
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

      {/* 7. Network Scale Summary & Maintainer Contact (Secondary Surface) */}
      <ScrollReveal>
        <SurfaceSecondary className="overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] border-b border-white/[0.08]">
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/58">Active 2026 Trains</div>
              <div className="mt-1.5 font-serif text-3xl font-normal text-[#f5f3ef]">
                <CountUpMetric value={activeCount} />
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-[#f5f3ef]/48">
                {q.trains.normalized_count.toLocaleString()} total · weekly-day verified
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/58">Geocoded Stations</div>
              <div className="mt-1.5 font-serif text-3xl font-normal text-[#f5f3ef]">
                <CountUpMetric value={q.stations.valid_coordinates} />
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-[#f5f3ef]/48">
                of {q.stations.normalized_count.toLocaleString()} ({((q.stations.valid_coordinates / Math.max(1, q.stations.normalized_count)) * 100).toFixed(1)}% WGS84)
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/58">Scheduled Stops</div>
              <div className="mt-1.5 font-serif text-3xl font-normal text-[#f5f3ef]">
                <CountUpMetric value={q.schedules.normalized_stop_count} />
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-[#f5f3ef]/48">
                {q.graph.skipped_station_corridors_analyzed.toLocaleString()} corridors · {q.graph.verified_undirected_sections.toLocaleString()} links
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/58">Spatial &amp; Index Engine</div>
              <div className="mt-1.5 font-serif text-3xl font-normal tabular-nums text-[#e3c28d]">
                {rt?.india_admin_entities_count ?? 36} / {(rt?.india_districts_count ?? 737).toLocaleString()}
              </div>
              <div className="mt-1 text-xs font-mono text-[#f5f3ef]/48">
                States &amp; Districts · SQLite 3 Indexed
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="text-xs font-mono text-[#e3c28d]">Maintainer &amp; Open Source</div>
              <div className="font-serif text-xl text-[#f5f3ef]">
                Developed by Shubham Yadav · Made in Mumbai, India
              </div>
              <p className="text-sm text-[#f5f3ef]/62 max-w-2xl leading-relaxed">
                Independent open-source Indian Railways atlas built for travelers, researchers, and developers.
                Reach out for collaborations, timetable corrections, or API feedback.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs shrink-0">
              <div>
                <span className="text-[#f5f3ef]/45 mr-2">Email</span>
                <a
                  href="mailto:shubhamyadavcodes@gmail.com"
                  className="font-mono text-[#f5f3ef]/88 hover:text-[#e3c28d] transition-colors"
                >
                  shubhamyadavcodes@gmail.com
                </a>
              </div>
              <div>
                <span className="text-[#f5f3ef]/45 mr-2">GitHub</span>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[#f5f3ef]/88 hover:text-[#e3c28d] transition-colors"
                >
                  railgrid-india
                </a>
              </div>
              <div>
                <span className="text-[#f5f3ef]/45 mr-2">LinkedIn</span>
                <a
                  href="https://www.linkedin.com/in/shubham-yadav-dev"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#f5f3ef]/88 hover:text-[#e3c28d] transition-colors"
                >
                  in/shubham-yadav-dev
                </a>
              </div>
              <div>
                <span className="text-[#f5f3ef]/45 mr-2">Instagram</span>
                <a
                  href="https://www.instagram.com/shubham.yadav.28"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#f5f3ef]/88 hover:text-[#e3c28d] transition-colors"
                >
                  @shubham.yadav.28
                </a>
              </div>
            </div>
          </div>
        </SurfaceSecondary>
      </ScrollReveal>
    </div>
  );
};
