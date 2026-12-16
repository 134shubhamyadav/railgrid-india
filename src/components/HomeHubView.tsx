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
import { StationAutocompleteInput } from './StationAutocompleteInput';
import { QuickFareCalculatorWidget } from './QuickFareCalculatorWidget';
import { HiggsfieldRailBackdrop } from './HiggsfieldRailBackdrop';
import { MotionShowcaseSection } from './MotionShowcaseSection';
import {
  CountUpMetric,
  MaskedEditorialHeadline,
  RG_EASE_SETTLE,
  RG_EASE_SHEET,
  RG_SPRING_LENS,
  RG_SPRING_TACTILE,
  ScrollReveal,
  ShimmerSkeleton,
  SpotlightSurface,
  TiltDeckCard
} from './MotionPrimitives';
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

const MARQUEE_CORRIDORS = [
  { num: '27421', name: 'Howrah – Kamakhya Vande Bharat Sleeper', meta: '958 km · 1A / 2A / 3A' },
  { num: '12951', name: 'Mumbai Central – New Delhi Rajdhani', meta: '1,384 km · Daily' },
  { num: '22436', name: 'New Delhi – Varanasi Vande Bharat', meta: '759 km · EC / CC' },
  { num: '26655', name: 'KSR Bengaluru – Ernakulam Vande Bharat', meta: '598 km · Coastal West' },
  { num: '12051', name: 'Mumbai CSMT – Madgaon Jan Shatabdi', meta: 'Konkan Scenic · 2S / CC' },
  { num: '22589', name: 'Varanasi – Gwalior Vande Bharat', meta: 'High-speed trunk corridor' },
  { num: '15595', name: 'Darbhanga – Anand Vihar Amrit Bharat', meta: 'Non-AC Push-Pull LHB' },
  { num: '12301', name: 'Howrah – New Delhi Rajdhani Express', meta: '1,452 km · Grand Chord' }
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
        if (!cancelled) setFeaturedTrains(rows.filter(Boolean));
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
    if (!cleanFrom || !cleanTo) {
      setFormHint('Please enter both an origin and destination station.');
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
  const refDate = String(overview.verification_reference_date || '').slice(0, 10) || '2026-12-15';

  const capabilityDeck = [
    {
      num: '01',
      title: 'Stations & Congestion Atlas',
      metric: `${q.stations.valid_coordinates.toLocaleString()} geocoded stations`,
      body: 'Pan across 36 State & UT boundaries, 737 Districts, and 24-hour IST platform congestion profiles.',
      cta: 'Open interactive atlas',
      icon: MapPin,
      tab: 'stations'
    },
    {
      num: '02',
      title: 'Live IST & GPS Tracker',
      metric: `${activeCount.toLocaleString()} active 2026 trains`,
      body: 'Follow scheduled IST track progress, snap onboard device GPS onto the active corridor, or jump to NTES.',
      cta: 'Track a live train',
      icon: Radio,
      tab: 'live'
    },
    {
      num: '03',
      title: 'Zones & Provenance Graph',
      metric: `${q.schedules.normalized_stop_count.toLocaleString()} verified stops`,
      body: 'Audit 18 Indian Railways zones plus Konkan Railway, 68 divisions, and SQLite 3 indexed source tiers.',
      cta: 'Inspect railway zones',
      icon: Database,
      tab: 'overview'
    },
    {
      num: '04',
      title: 'Open Data & REST API v1',
      metric: `Synced ${refDate} · MIT`,
      body: 'Download normalized CSV, JSON, GeoJSON, full ZIP bundles, OpenAPI 3.1 specs, and PostGIS DDL schemas.',
      cta: 'Open GitHub Exports',
      icon: Download,
      tab: 'exports',
      href: 'https://github.com/134shubhamyadav/railgrid-india'
    }
  ];

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* 1. Full-Bleed Higgsfield Indian Railways Cinematic Video Reel Hero + Command Dock */}
      <HiggsfieldRailBackdrop>
        <div className="text-center flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: RG_EASE_SETTLE }}
            className="text-xs font-mono tabular-nums text-[#f5f3ef]/62 tracking-wide"
          >
            Synced {refDate} · {q.stations.normalized_count.toLocaleString()} stations · {activeCount.toLocaleString()} active trains
          </motion.div>

          <MaskedEditorialHeadline
            words={[
              { text: 'The' },
              { text: 'fastlane', italic: true },
              { text: 'across' },
              { text: 'Indian' },
              { text: 'Railways.' }
            ]}
            className="mt-4 font-serif text-[clamp(42px,6.2vw,88px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#f5f3ef] text-balance max-w-4xl"
          />

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.24, ease: RG_EASE_SETTLE }}
            className="mt-5 max-w-[54ch] text-balance text-base sm:text-lg leading-relaxed text-[#f5f3ef]/72"
          >
            Search live timetables, compare 60-day and Tatkal fares across every class, inspect hourly station congestion, and query verified open datasets.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.34, ease: RG_EASE_SETTLE }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={() => commandDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="hg-paper-cta inline-flex items-center justify-center gap-2.5 h-12 px-6 text-sm sm:text-[15px] font-medium rounded-full whitespace-nowrap"
            >
              <span>Plan a journey</span>
              <ArrowRight className="w-4 h-4 rg-cta-arrow" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('stations')}
              className="hg-glass-cta inline-flex items-center justify-center gap-2.5 h-12 px-6 text-sm sm:text-[15px] font-medium rounded-full whitespace-nowrap"
            >
              <span>Explore stations atlas</span>
              <ArrowRight className="w-4 h-4 rg-cta-arrow" />
            </button>
          </motion.div>
        </div>

        {/* Floating Refractive Obsidian Command Dock Anchored Over the Lower Hero Scrim */}
        <motion.div
          ref={commandDockRef}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.62, delay: 0.42, ease: RG_EASE_SETTLE }}
          className="mt-10 sm:mt-12"
        >
          <SpotlightSurface className="rounded-2xl p-5 sm:p-7 space-y-5 backdrop-blur-xl">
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
                      className={`relative px-4 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 ${
                        isSelected ? 'text-[#17161a]' : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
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
              <span className="text-xs text-[#f5f3ef]/55">
                Enter any Indian Railways station name or code
              </span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {searchMode === 'journey' ? (
                <motion.form
                  key="journey-form"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.2, ease: RG_EASE_SETTLE }
                  }}
                  exit={{
                    opacity: 0,
                    y: -4,
                    transition: { duration: 0.13, ease: RG_EASE_SHEET }
                  }}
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
                        className="rg-cta h-10 w-10 inline-flex items-center justify-center border border-white/14 bg-white/[0.04] rounded-full text-[#f5f3ef]/75 hover:bg-white/[0.1] hover:border-[#e3c28d]/45 hover:text-[#f5f3ef]"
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
                      <label htmlFor="home-booking-window" className="block text-xs font-medium text-[#f5f3ef]/62 mb-1.5">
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

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-white/[0.07]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#f5f3ef]/52">
                      <span className="font-medium text-[#f5f3ef]/80">Popular routes:</span>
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
                            className="text-[#f5f3ef]/72 hover:text-[#e3c28d] transition-colors whitespace-nowrap"
                          >
                            {c.label}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="hg-paper-cta inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-medium rounded-full whitespace-nowrap shrink-0"
                    >
                      <Search className="w-4 h-4" />
                      <span>Search trains</span>
                      <ArrowRight className="w-4 h-4 rg-cta-arrow" />
                    </button>
                  </div>
                  {formHint && (
                    <div className="text-xs text-[#f08a6b] font-medium">
                      {formHint}
                    </div>
                  )}
                </motion.form>
              ) : (
                <motion.div
                  key="lookup-panel"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.2, ease: RG_EASE_SETTLE }
                  }}
                  exit={{
                    opacity: 0,
                    y: -4,
                    transition: { duration: 0.13, ease: RG_EASE_SHEET }
                  }}
                  className="space-y-4"
                >
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#e3c28d]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                      placeholder="Search by train number, train name, or station"
                      className="hg-input w-full pl-10 pr-4 h-11 text-sm rounded-xl"
                    />
                  </div>

                  {lookupQuery.trim().length < 2 ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#f5f3ef]/55">
                      <span className="font-medium text-[#f5f3ef]/80">Try:</span>
                      {['Vande Bharat Sleeper', 'Amrit Bharat', '12951', '26655', 'Varanasi', 'Madgaon'].map((sample, i) => (
                        <React.Fragment key={sample}>
                          {i > 0 && <span aria-hidden="true" className="text-white/20">·</span>}
                          <button
                            type="button"
                            onClick={() => setLookupQuery(sample)}
                            className="text-[#e3c28d] hover:text-[#f5f3ef] transition-colors"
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
                    <div className="text-xs text-[#f5f3ef]/55 py-2">
                      No matching trains or stations found for &ldquo;{lookupQuery}&rdquo;.
                    </div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: RG_EASE_SETTLE } }}
                      className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1"
                    >
                      <div>
                        <div className="text-xs font-medium text-[#f5f3ef]/55 mb-2">
                          Matching Trains ({lookupTrains.length})
                        </div>
                        <div className="divide-y divide-white/[0.06] border border-white/[0.1] rounded-xl overflow-hidden bg-black/35">
                          {lookupTrains.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-[#f5f3ef]/45">No trains matched.</div>
                          ) : (
                            lookupTrains.map((t) => (
                              <div
                                key={t.train_number}
                                className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.05] transition-colors text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => onInspectTrain(t.train_number)}
                                  className="text-left min-w-0 flex-1"
                                >
                                  <div className="font-medium text-[#f5f3ef] truncate">
                                    <span className="font-mono text-[#e3c28d] font-semibold mr-2">{t.train_number}</span>
                                    {t.train_name}
                                  </div>
                                  <div className="text-[11px] text-[#f5f3ef]/48 font-mono">
                                    {t.origin_code} → {t.destination_code} · {t.train_type}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onTrackTrain(t.train_number)}
                                  className="text-[11px] font-medium text-[#e3c28d] hover:text-[#f5f3ef] whitespace-nowrap shrink-0"
                                >
                                  Track
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-medium text-[#f5f3ef]/55 mb-2">
                          Matching Stations ({lookupStations.length})
                        </div>
                        <div className="divide-y divide-white/[0.06] border border-white/[0.1] rounded-xl overflow-hidden bg-black/35">
                          {lookupStations.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-[#f5f3ef]/45">No stations matched.</div>
                          ) : (
                            lookupStations.map((st) => (
                              <button
                                key={st.station_code}
                                type="button"
                                onClick={() => onInspectStation(st.station_code)}
                                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.05] transition-colors text-xs text-left"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono font-semibold text-[#e3c28d] mr-2">{st.station_code}</span>
                                  <span className="font-medium text-[#f5f3ef]">{st.station_name}</span>
                                </div>
                                <span className="text-[11px] text-[#f5f3ef]/48 shrink-0">
                                  {st.state || st.railway_zone_code || 'View map'}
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
          </SpotlightSurface>
        </motion.div>
      </HiggsfieldRailBackdrop>

      {/* 2. MotionSites Infinite Corridor Navigation Ticker (Pauses on Hover, Click to Inspect) */}
      <ScrollReveal>
        <section aria-label="Featured Indian Railways corridors" className="rg-marquee-wrap rg-edge-fade-x overflow-hidden py-2">
          <div className="rg-marquee-track gap-3">
            {[...MARQUEE_CORRIDORS, ...MARQUEE_CORRIDORS].map((item, idx) => (
              <button
                key={`${item.num}-${idx}`}
                type="button"
                onClick={() => onInspectTrain(item.num)}
                className="group flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-[#e3c28d]/45 hover:bg-white/[0.06] transition-colors shrink-0 text-left"
              >
                <span className="font-mono text-xs font-semibold text-[#e3c28d] tabular-nums">
                  {item.num}
                </span>
                <span className="text-xs font-medium text-[#f5f3ef]/88 group-hover:text-[#f5f3ef] whitespace-nowrap">
                  {item.name}
                </span>
                <span className="text-[11px] font-mono text-[#f5f3ef]/42 whitespace-nowrap">
                  · {item.meta}
                </span>
              </button>
            ))}
          </div>
        </section>
      </ScrollReveal>

      {/* 3. MotionSites Interactive Visual Chapter Showcase */}
      <MotionShowcaseSection
        activeTrainsCount={activeCount}
        geocodedStationsCount={q.stations.valid_coordinates}
        normalizedStopsCount={q.schedules.normalized_stop_count}
        onNavigateTab={onNavigateTab}
      />

      {/* 4. Framer 3D Pointer-Tilt Capability Deck */}
      <ScrollReveal>
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
                Every rail workflow, <em className="italic text-[#f5f3ef]/60">engineered to glide.</em>
              </h2>
            </div>
            <div className="text-xs font-mono tabular-nums text-[#f5f3ef]/48">
              {rt?.india_admin_entities_count ?? 36} States &amp; UTs · {(rt?.india_districts_count ?? 737).toLocaleString()} Districts · SQLite 3 Indexed
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 [perspective:1100px]">
            {capabilityDeck.map((card) => {
              const Icon = card.icon;
              return (
                <TiltDeckCard
                  key={card.num}
                  href={'href' in card ? card.href : undefined}
                  onClick={'href' in card && card.href ? undefined : () => onNavigateTab(card.tab)}
                  className="text-left rounded-2xl p-6 flex flex-col justify-between min-h-[248px] group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-serif text-3xl font-light text-[#e3c28d]/85 leading-none">
                      {card.num}
                    </span>
                    <Icon className="w-4 h-4 text-[#f5f3ef]/45 group-hover:text-[#e3c28d] transition-colors shrink-0" />
                  </div>

                  <div className="mt-6 space-y-2">
                    <div className="text-[11px] font-mono tabular-nums text-[#e3c28d]/90">
                      {card.metric}
                    </div>
                    <div className="font-serif text-xl font-normal text-[#f5f3ef] leading-snug">
                      {card.title}
                    </div>
                    <p className="text-xs text-[#f5f3ef]/55 leading-relaxed">
                      {card.body}
                    </p>
                  </div>

                  <div className="mt-6 pt-3.5 border-t border-white/[0.08] flex items-center justify-between text-xs font-medium text-[#f5f3ef]/80 group-hover:text-[#e3c28d] transition-colors">
                    <span>{card.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
                  </div>
                </TiltDeckCard>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* 5. Quick Multi-Class Fare Calculator (Obsidian Configurator + Warm Ivory Perforated Stubs) */}
      <ScrollReveal>
        <QuickFareCalculatorWidget
          instanceId="home"
          onLaunchRouteSearch={onLaunchJourney}
        />
      </ScrollReveal>

      {/* 6. Flagship 2026 Trains Obsidian Dossier Sheet */}
      <ScrollReveal>
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
                Latest 2026 <em className="italic text-[#f5f3ef]/60">flagship services.</em>
              </h2>
              <p className="text-xs sm:text-sm text-[#f5f3ef]/55 mt-1">
                Overnight Vande Bharat Sleeper, coastal Vande Bharat, Amrit Bharat Express, and flagship Rajdhani timetables synced through {refDate}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('trains')}
              className="rg-cta inline-flex items-center gap-1.5 text-xs font-medium text-[#e3c28d] hover:text-[#f5f3ef] self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              <span>Browse all {q.trains.normalized_count.toLocaleString()} trains</span>
              <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
            </button>
          </div>

          <SpotlightSurface className="rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/[0.09] bg-white/[0.03] text-xs font-medium text-[#f5f3ef]/52">
                    <th className="py-3 px-5">Train</th>
                    <th className="py-3 px-5">Route</th>
                    <th className="py-3 px-5">Dep / Arr (IST)</th>
                    <th className="py-3 px-5">Classes</th>
                    <th className="py-3 px-5 text-right">Actions</th>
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
                      <tr key={t.train_number} className="hover:bg-white/[0.035] transition-colors duration-150">
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => onInspectTrain(t.train_number)}
                            className="text-left group"
                          >
                            <div className="font-medium text-[#f5f3ef] group-hover:text-[#e3c28d] transition-colors">
                              <span className="font-mono text-xs font-semibold text-[#e3c28d] mr-2.5">{t.train_number}</span>
                              {t.train_name}
                            </div>
                            <div className="text-xs text-[#f5f3ef]/48 mt-0.5">
                              {t.train_type} · {t.stop_count} stops · {t.operating_days?.length || 0} days/wk
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-5 text-xs">
                          <div className="font-mono font-medium text-[#f5f3ef]/88">
                            {t.origin_code} → {t.destination_code}
                          </div>
                          <div className="text-[#f5f3ef]/48 truncate max-w-[220px]">
                            {t.origin_name} to {t.destination_name}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-[#f5f3ef]/80 whitespace-nowrap">
                          {t.departure_time || '—'} → {t.arrival_time || '—'}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#f5f3ef]/58">
                          {(t.classes || []).join(' · ') || '—'}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3 text-xs font-medium">
                            <button
                              type="button"
                              onClick={() => onInspectTrain(t.train_number)}
                              className="text-[#e3c28d] hover:text-[#f5f3ef] transition-colors"
                            >
                              Timetable &amp; Fares
                            </button>
                            <span aria-hidden="true" className="text-white/15">|</span>
                            <button
                              type="button"
                              onClick={() => onTrackTrain(t.train_number)}
                              className="text-[#f5f3ef]/62 hover:text-[#f5f3ef] transition-colors"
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
          </SpotlightSurface>
        </section>
      </ScrollReveal>

      {/* 7. Quiet Quantitative Count-Up Network Proof & Developer Contact */}
      <ScrollReveal>
        <SpotlightSurface className="rounded-2xl overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] border-b border-white/[0.08]">
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/50">Active 2026 Trains</div>
              <div className="mt-1.5 font-serif text-3xl font-normal text-[#f5f3ef]">
                <CountUpMetric value={activeCount} />
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-[#f5f3ef]/45">
                {q.trains.normalized_count.toLocaleString()} total · 100% weekly-day verified
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/50">Geocoded Stations</div>
              <div className="mt-1.5 font-serif text-3xl font-normal text-[#f5f3ef]">
                <CountUpMetric value={q.stations.valid_coordinates} />
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-[#f5f3ef]/45">
                of {q.stations.normalized_count.toLocaleString()} ({((q.stations.valid_coordinates / Math.max(1, q.stations.normalized_count)) * 100).toFixed(1)}% WGS84)
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/50">Passenger Stops</div>
              <div className="mt-1.5 font-serif text-3xl font-normal text-[#f5f3ef]">
                <CountUpMetric value={q.schedules.normalized_stop_count} />
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-[#f5f3ef]/45">
                {q.graph.skipped_station_corridors_analyzed.toLocaleString()} corridors · {q.graph.verified_undirected_sections.toLocaleString()} links
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#f5f3ef]/50">Network &amp; Storage</div>
              <div className="mt-1.5 font-serif text-3xl font-normal tabular-nums text-[#e3c28d]">
                {rt?.india_admin_entities_count ?? 36} / {(rt?.india_districts_count ?? 737).toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#f5f3ef]/45">
                States &amp; Districts · SQLite 3 Indexed
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1">
              <div className="text-xs font-mono text-[#e3c28d]">Maintainer &amp; Open Source</div>
              <div className="font-serif text-xl text-[#f5f3ef]">
                Developed by Shubham Yadav · Made in Mumbai, India
              </div>
              <p className="text-xs text-[#f5f3ef]/55 max-w-2xl leading-relaxed">
                Independent open-source Indian Railways atlas built for travelers, researchers, and developers.
                Reach out for collaborations, timetable corrections, or API feedback.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs shrink-0">
              <div>
                <span className="text-[#f5f3ef]/40 mr-2">Email</span>
                <a
                  href="mailto:shubhamyadavcodes@gmail.com"
                  className="font-mono text-[#f5f3ef]/85 hover:text-[#e3c28d] transition-colors"
                >
                  shubhamyadavcodes@gmail.com
                </a>
              </div>
              <div>
                <span className="text-[#f5f3ef]/40 mr-2">GitHub</span>
                <a
                  href="https://github.com/134shubhamyadav"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#f5f3ef]/85 hover:text-[#e3c28d] transition-colors"
                >
                  github.com/134shubhamyadav
                </a>
              </div>
              <div>
                <span className="text-[#f5f3ef]/40 mr-2">LinkedIn</span>
                <a
                  href="https://www.linkedin.com/in/shubham-yadav-dev"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#f5f3ef]/85 hover:text-[#e3c28d] transition-colors"
                >
                  in/shubham-yadav-dev
                </a>
              </div>
              <div>
                <span className="text-[#f5f3ef]/40 mr-2">Instagram</span>
                <a
                  href="https://www.instagram.com/shubham.yadav.28"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#f5f3ef]/85 hover:text-[#e3c28d] transition-colors"
                >
                  @shubham.yadav.28
                </a>
              </div>
            </div>
          </div>
        </SpotlightSurface>
      </ScrollReveal>
    </div>
  );
};
