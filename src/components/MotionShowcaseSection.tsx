import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  RG_EASE_SETTLE,
  RG_EASE_SHEET,
  RG_SPRING_LENS,
  ScrollReveal,
  SpotlightSurface
} from './MotionPrimitives';

export interface ShowcaseChapter {
  id: string;
  num: string;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  imageAlt: string;
  caption: string;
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
      image: '/src/assets/images/rail_hero_csmt_night_1797395348962.jpg',
      imageAlt: 'Mumbai CSMT platforms illuminated with express train light trails at night',
      caption: 'Mumbai CSMT Terminus · Multi-hop junction graph',
      metrics: [
        { label: 'Active Services', value: activeTrainsCount.toLocaleString() },
        { label: 'Verified Stops', value: normalizedStopsCount.toLocaleString() }
      ],
      ctaLabel: 'Open Journey Planner',
      targetTab: 'planner'
    },
    {
      id: 'fares',
      num: '02',
      title: '60-Day Advance & Tatkal Fare Engine',
      subtitle: 'Transparent base tariff, reservation & GST math',
      description:
        'Compare First AC cabin comfort down to Sleeper across Rajdhani, Shatabdi, Vande Bharat Sleeper, Amrit Bharat, and Mail Express stock.',
      image: '/src/assets/images/rail_showcase_cabin_window_1797395351362.jpg',
      imageAlt: 'View from inside an Indian Railways First AC cabin at twilight',
      caption: 'First AC Coupe · Tariff & confirmation forecast',
      metrics: [
        { label: 'Ticket Classes', value: '1A · 2A · 3A · 3E · CC · SL' },
        { label: 'Advance Window', value: '60 Days / Tatkal' }
      ],
      ctaLabel: 'Browse All Timetables',
      targetTab: 'trains'
    },
    {
      id: 'congestion',
      num: '03',
      title: '24-Hour Platform Congestion Matrix',
      subtitle: 'Hourly halt dwell density & turnaround windows',
      description:
        'Inspect hour-by-hour IST arrivals, halting load scores, and quietest platform windows for every junction before boarding.',
      image: '/src/assets/images/rail_showcase_concourse_night_1797395352222.jpg',
      imageAlt: 'Architectural contemporary railway concourse illuminated in champagne light at night',
      caption: 'Terminal Concourse · Hourly dwell distribution',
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
        'Download SHA-256 verified ZIP bundles, 36 State & UT polygons, 737 district boundaries, and production PostGIS DDL schemas under MIT.',
      image: '/src/assets/images/rail_hero_viaduct_mist_1797395350240.jpg',
      imageAlt: 'Express train crossing misty stone viaduct across emerald hills at twilight',
      caption: 'Konkan Corridor · Verified spatial topology',
      metrics: [
        { label: 'Admin Polygons', value: '36 States · 737 Districts' },
        { label: 'License', value: 'MIT Open Data' }
      ],
      ctaLabel: 'Inspect Open Datasets',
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
              Built like cinema. <em className="italic text-[#e3c28d]">Engineered for precision.</em>
            </h2>
            <p className="text-xs sm:text-sm text-[#f5f3ef]/55 mt-1.5 max-w-2xl">
              Step through the four operational layers connecting live timetables, fare mathematics, station congestion, and open spatial exports.
            </p>
          </div>
          <span className="text-xs font-mono text-[#f5f3ef]/45 shrink-0">
            Select chapter to preview
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: Interactive Framer Chapter Switcher */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
            {chapters.map((chapter) => {
              const isSelected = chapter.id === activeChapter.id;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => setActiveId(chapter.id)}
                  className={`relative text-left rounded-2xl p-4 sm:p-5 transition-colors duration-200 border ${
                    isSelected
                      ? 'bg-[#14151b]/95 border-[#e3c28d]/45 text-[#f5f3ef]'
                      : 'bg-white/[0.02] border-white/[0.08] text-[#f5f3ef]/62 hover:bg-white/[0.045] hover:border-white/[0.15] hover:text-[#f5f3ef]'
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
                        isSelected ? 'text-[#e3c28d]' : 'text-[#f5f3ef]/35'
                      }`}
                    >
                      {chapter.num}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <div className="font-serif text-lg sm:text-xl font-normal text-[#f5f3ef] leading-snug">
                        {chapter.title}
                      </div>
                      <div className="text-xs font-mono text-[#e3c28d]/80">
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
                              transition: { duration: 0.28, ease: RG_EASE_SETTLE }
                            }}
                            exit={{
                              opacity: 0,
                              height: 0,
                              marginTop: 0,
                              transition: { duration: 0.18, ease: RG_EASE_SHEET }
                            }}
                            className="text-xs text-[#f5f3ef]/62 leading-relaxed overflow-hidden"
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

          {/* Right Column: Cinematic Frame Preview Stage */}
          <div className="lg:col-span-7 flex">
            <SpotlightSurface className="relative w-full min-h-[380px] sm:min-h-[440px] rounded-2xl overflow-hidden flex flex-col justify-end">
              {/* Zero-Broken-Image CSS Fallback Gradient */}
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(80% 70% at 50% 30%, rgba(227, 194, 141, 0.14), rgba(16, 17, 23, 0.96) 70%, #0b0c10 100%)'
                }}
              />

              <AnimatePresence mode="wait" initial={false}>
                {!failedSrc[activeChapter.id] && (
                  <motion.div
                    key={activeChapter.id}
                    initial={{ opacity: 0, scale: 1.04 }}
                    animate={{
                      opacity: 1,
                      scale: 1,
                      transition: { duration: 0.55, ease: RG_EASE_SETTLE }
                    }}
                    exit={{
                      opacity: 0,
                      scale: 0.985,
                      transition: { duration: 0.22, ease: RG_EASE_SHEET }
                    }}
                    className="absolute inset-0"
                  >
                    <img
                      src={activeChapter.image}
                      alt={activeChapter.imageAlt}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedSrc((prev) => ({ ...prev, [activeChapter.id]: true }))
                      }
                      className="w-full h-full object-cover object-center"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Measured Readability Gradient Scrim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/55 to-black/15"
              />

              {/* Bottom Floating Telemetry & Direct CTA */}
              <div className="relative z-10 p-5 sm:p-7 space-y-4">
                <div className="text-xs font-mono text-[#e3c28d]">
                  {activeChapter.caption}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="grid grid-cols-2 gap-6">
                    {activeChapter.metrics.map((m) => (
                      <div key={m.label}>
                        <div className="text-[11px] text-[#f5f3ef]/55">{m.label}</div>
                        <div className="font-mono text-sm sm:text-base font-medium text-[#f5f3ef] tabular-nums mt-0.5">
                          {m.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {activeChapter.targetTab === 'exports' ? (
                    <a
                      href="https://github.com/134shubhamyadav/railgrid-india"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hg-paper-cta inline-flex items-center justify-center gap-2 h-10 px-5 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      <span>{activeChapter.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(activeChapter.targetTab)}
                      className="hg-paper-cta inline-flex items-center justify-center gap-2 h-10 px-5 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      <span>{activeChapter.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
                    </button>
                  )}
                </div>
              </div>
            </SpotlightSurface>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
};
