import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  RG_EASE_SETTLE,
  RG_EASE_SHEET,
  RG_SPRING_LENS,
  ScrollReveal
} from './MotionPrimitives';
import { SurfacePrimary } from './ui/card';

export interface ShowcaseChapter {
  id: string;
  num: string;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  imageAlt: string;
  caption: string;
  credit: string;
  metrics: Array<{ label: string; value: string }>;
  ctaLabel: string;
  targetTab: string;
}

interface MotionShowcaseSectionProps {
  activeTrainsCount: number;
  geocodedStationsCount: number;
  normalizedStopsCount: number;
  onNavigateTab: (tab: string) => void;
}

export const MotionShowcaseSection: React.FC<MotionShowcaseSectionProps> = ({
  activeTrainsCount,
  geocodedStationsCount,
  normalizedStopsCount,
  onNavigateTab
}) => {
  const [activeId, setActiveId] = useState<string>('routing');
  const [failedSrc, setFailedSrc] = useState<Record<string, boolean>>({});

  const chapters: ShowcaseChapter[] = [
    {
      id: 'routing',
      num: '01',
      title: 'Direct & Transfer Route Intelligence',
      subtitle: 'Graph shortest-path across 18 zones + Konkan Railway',
      description:
        'Compute direct corridors and realistic timed junction transfers across every passenger station in India, filtered by weekday operating calendars.',
      image: '/images/rail/csmt_night.jpg',
      imageAlt: 'Chhatrapati Shivaji Maharaj Terminus illuminated at night in Mumbai',
      caption: 'Mumbai CSMT Terminus · Multi-hop junction graph',
      credit: 'Avinash Anand · CC BY 2.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Active Services', value: activeTrainsCount.toLocaleString() },
        { label: 'Scheduled Stops', value: normalizedStopsCount.toLocaleString() }
      ],
      ctaLabel: 'Open Journey Planner',
      targetTab: 'planner'
    },
    {
      id: 'fares',
      num: '02',
      title: 'IRCA Advance & Tatkal Fare Estimator',
      subtitle: 'Transparent base tariff, reservation & 5% AC GST math',
      description:
        'Compare modeled estimates from First AC cabin comfort down to Sleeper across Rajdhani, Shatabdi, Vande Bharat Sleeper, Amrit Bharat, and Mail Express.',
      image: '/images/rail/vande_bharat_interior.jpg',
      imageAlt: 'Interior of a 2nd Generation Vande Bharat Express Executive Chair Car coach',
      caption: 'Tariff Modeling Engine · 60d Advance to Tatkal',
      credit: 'Sameer2905 · CC BY-SA 4.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Ticket Classes', value: '1A · 2A · 3A · 3E · CC · SL' },
        { label: 'Model Scope', value: 'IRCA Telescopic Slabs' }
      ],
      ctaLabel: 'Browse All Timetables',
      targetTab: 'trains'
    },
    {
      id: 'activity',
      num: '03',
      title: '24-Hour Scheduled Platform Activity Index',
      subtitle: 'Hourly halting volume, dwell load & turnaround windows',
      description:
        'Inspect hour-by-hour IST arrivals, scheduled dwell load scores, and quieter off-peak windows computed from published timetables.',
      image: '/images/rail/ndls_platform_rajdhani.jpg',
      imageAlt: '12423 Dibrugarh Rajdhani Express standing on Platform 16 of New Delhi railway station',
      caption: 'New Delhi Junction (NDLS) · Timetable dwell profile',
      credit: 'Ravi Dwivedi · CC BY-SA 4.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Geocoded Atlas', value: `${geocodedStationsCount.toLocaleString()} stations` },
        { label: 'Resolution', value: '24-Hour IST Bins' }
      ],
      ctaLabel: 'Open Stations Atlas',
      targetTab: 'stations'
    },
    {
      id: 'opendata',
      num: '04',
      title: 'Verifiable Open Datasets & REST API',
      subtitle: 'SQLite 3, GeoJSON boundaries & OpenAPI 3.1',
      description:
        'Download SHA-256 verified dataset exports, 36 State & UT polygons, 737 district boundaries, and production PostGIS DDL schemas under MIT.',
      image: '/images/rail/pamban_bridge_sunset.jpg',
      imageAlt: 'Boat Mail Express crossing the Pamban Railway Bridge at sunset',
      caption: 'Open Data Repository · SHA-256 Verified Artifacts',
      credit: 'Suryaprakash.REIT19 · CC BY-SA 4.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Admin Polygons', value: '36 States · 737 Districts' },
        { label: 'License', value: 'MIT Open Data' }
      ],
      ctaLabel: 'Open Exports & SQL',
      targetTab: 'exports'
    }
  ];

  const activeChapter = chapters.find((c) => c.id === activeId) || chapters[0];

  return (
    <ScrollReveal>
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
              Built for clarity. <em className="italic text-[#e3c28d]">Engineered for precision.</em>
            </h2>
            <p className="text-sm text-[#f5f3ef]/62 mt-1.5 max-w-2xl">
              Explore the four core modules spanning route graphs, IRCA fare models, scheduled platform activity profiles, and open spatial datasets.
            </p>
          </div>
          <span className="text-xs font-mono text-[#f5f3ef]/48 shrink-0">
            Select module to inspect
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: Interactive Module Switcher */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
            {chapters.map((chapter) => {
              const isSelected = chapter.id === activeChapter.id;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => setActiveId(chapter.id)}
                  className={`relative text-left rounded-2xl p-4 sm:p-5 transition-colors duration-200 border cursor-pointer ${
                    isSelected
                      ? 'bg-[#131419] border-[#e3c28d]/45 text-[#f5f3ef]'
                      : 'bg-[#0e0f13] border-white/[0.09] text-[#f5f3ef]/65 hover:bg-[#131419]/80 hover:border-white/[0.16] hover:text-[#f5f3ef]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="motionsites-showcase-indicator"
                      transition={RG_SPRING_LENS}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-r from-[#e3c28d]/[0.08] via-transparent to-transparent"
                    />
                  )}
                  <div className="relative z-10 flex items-start gap-3.5">
                    <span
                      className={`font-serif text-xl leading-none mt-0.5 transition-colors ${
                        isSelected ? 'text-[#e3c28d]' : 'text-[#f5f3ef]/38'
                      }`}
                    >
                      {chapter.num}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <div className="font-serif text-lg sm:text-xl font-normal text-[#f5f3ef] leading-snug">
                        {chapter.title}
                      </div>
                      <div className="text-xs font-mono text-[#e3c28d]/85">
                        {chapter.subtitle}
                      </div>
                      <AnimatePresence initial={false}>
                        {isSelected && (
                          <motion.p
                            initial={{ opacity: 0, height: 0, marginTop: 0 }}
                            animate={{
                              opacity: 1,
                              height: 'auto',
                              marginTop: 8,
                              transition: { duration: 0.25, ease: RG_EASE_SETTLE }
                            }}
                            exit={{
                              opacity: 0,
                              height: 0,
                              marginTop: 0,
                              transition: { duration: 0.16, ease: RG_EASE_SHEET }
                            }}
                            className="text-sm text-[#f5f3ef]/68 leading-relaxed overflow-hidden"
                          >
                            {chapter.description}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Visual Preview Stage */}
          <div className="lg:col-span-7 flex">
            <SurfacePrimary className="relative w-full min-h-[380px] sm:min-h-[440px] overflow-hidden flex flex-col justify-end">
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(80% 70% at 50% 30%, rgba(227, 194, 141, 0.12), rgba(16, 17, 23, 0.96) 70%, #0b0c10 100%)'
                }}
              />

              <AnimatePresence mode="wait" initial={false}>
                {!failedSrc[activeChapter.id] && (
                  <motion.div
                    key={activeChapter.id}
                    initial={{ opacity: 0, scale: 1.02 }}
                    animate={{
                      opacity: 1,
                      scale: 1,
                      transition: { duration: 0.42, ease: RG_EASE_SETTLE }
                    }}
                    exit={{
                      opacity: 0,
                      transition: { duration: 0.18, ease: RG_EASE_SHEET }
                    }}
                    className="absolute inset-0"
                  >
                    <img
                      src={activeChapter.image}
                      alt={activeChapter.imageAlt}
                      onError={() =>
                        setFailedSrc((prev) => ({ ...prev, [activeChapter.id]: true }))
                      }
                      className="w-full h-full object-cover object-center"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/62 to-black/20"
              />

              <div className="relative z-10 p-5 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono text-[#e3c28d]">
                    {activeChapter.caption}
                  </div>
                  <div className="text-[11px] font-mono text-[#f5f3ef]/48">
                    {activeChapter.credit}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="grid grid-cols-2 gap-6">
                    {activeChapter.metrics.map((m) => (
                      <div key={m.label}>
                        <div className="text-xs text-[#f5f3ef]/60">{m.label}</div>
                        <div className="font-mono text-sm sm:text-base font-medium text-[#f5f3ef] tabular-nums mt-0.5">
                          {m.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigateTab(activeChapter.targetTab)}
                    className="hg-paper-cta inline-flex items-center justify-center gap-2 h-10 px-5 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                  >
                    <span>{activeChapter.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
                  </button>
                </div>
              </div>
            </SurfacePrimary>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
};
