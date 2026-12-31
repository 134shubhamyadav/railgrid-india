import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, BarChart3, Compass, Database, MapPin } from 'lucide-react';
import {
  RG_EASE_SETTLE,
  RG_EASE_SHEET,
  ScrollReveal
} from './MotionPrimitives';

export interface ShowcaseChapter {
  id: string;
  num: string;
  label: string;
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
  swatchClass: string;
  activeBg: string;
  accentText: string;
  dotColor: string;
  Icon: React.ComponentType<{ className?: string }>;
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
      label: 'Route Engine',
      title: 'Direct & Transfer Route Intelligence',
      subtitle: 'Graph shortest-path across 18 zones + Konkan Railway',
      description:
        'Compute direct corridors and realistic timed junction transfers across every passenger station in India, filtered by weekday operating calendars.',
      image: '/images/rail/vande_bharat_sleeper_jul2026.jpg',
      imageAlt: 'Vande Bharat Sleeper Express photographed in July 2026',
      caption: 'Vande Bharat Sleeper · July 2026',
      credit: 'Sameer2905 · CC BY-SA 4.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Active Services', value: activeTrainsCount.toLocaleString() },
        { label: 'Scheduled Stops', value: normalizedStopsCount.toLocaleString() }
      ],
      ctaLabel: 'Open Journey Planner',
      targetTab: 'planner',
      swatchClass: 'rg-swatch-blue',
      activeBg: 'bg-gradient-to-br from-[#0049ff] to-[#0095ff] text-white shadow-[0_18px_36px_-10px_rgba(0,73,255,0.45)] border-white/30',
      accentText: 'text-[#0049ff]',
      dotColor: 'bg-[#0049ff]',
      Icon: Compass
    },
    {
      id: 'fares',
      num: '02',
      label: 'Fare Analytics',
      title: 'IRCA Advance & Tatkal Fare Estimator',
      subtitle: 'Transparent base tariff, reservation & 5% AC GST math',
      description:
        'Compare modeled estimates from First AC cabin comfort down to Sleeper across Rajdhani, Shatabdi, Vande Bharat Sleeper, Amrit Bharat, and Mail Express.',
      image: '/images/rail/bangalore_rajdhani_apr2026.jpg',
      imageAlt: 'Bengaluru Rajdhani Express photographed in April 2026',
      caption: 'Bengaluru Rajdhani Express · April 2026',
      credit: 'Sid Sharma5911 · CC BY 4.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Ticket Classes', value: '1A · 2A · 3A · 3E · CC · SL' },
        { label: 'Model Scope', value: 'IRCA Telescopic Slabs' }
      ],
      ctaLabel: 'Browse All Timetables',
      targetTab: 'trains',
      swatchClass: 'rg-swatch-purple',
      activeBg: 'bg-gradient-to-br from-[#6a1b9a] to-[#ab47bc] text-white shadow-[0_18px_36px_-10px_rgba(142,36,170,0.45)] border-white/30',
      accentText: 'text-[#8e24aa]',
      dotColor: 'bg-[#8e24aa]',
      Icon: BarChart3
    },
    {
      id: 'activity',
      num: '03',
      label: 'Platform Pulse',
      title: '24-Hour Scheduled Platform Activity Index',
      subtitle: 'Hourly halting volume, dwell load & turnaround windows',
      description:
        'Inspect hour-by-hour IST arrivals, scheduled dwell load scores, and quieter off-peak windows computed from published timetables.',
      image: '/images/rail/vande_bharat_sleeper_jun2026.jpg',
      imageAlt: 'Vande Bharat Sleeper Express at SMVT Bengaluru yard in June 2026',
      caption: 'SMVT Bengaluru Yard · June 2026',
      credit: 'Sameer2905 · CC BY-SA 4.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Geocoded Atlas', value: `${geocodedStationsCount.toLocaleString()} stations` },
        { label: 'Resolution', value: '24-Hour IST Bins' }
      ],
      ctaLabel: 'Open Stations Atlas',
      targetTab: 'stations',
      swatchClass: 'rg-swatch-green',
      activeBg: 'bg-gradient-to-br from-[#2e7d32] to-[#66bb6a] text-white shadow-[0_18px_36px_-10px_rgba(46,125,50,0.45)] border-white/30',
      accentText: 'text-[#2e7d32]',
      dotColor: 'bg-[#43a047]',
      Icon: MapPin
    },
    {
      id: 'opendata',
      num: '04',
      label: 'Open Data API',
      title: 'Verifiable Open Datasets & REST API',
      subtitle: 'SQLite 3, GeoJSON boundaries & OpenAPI 3.1',
      description:
        'Download SHA-256 verified dataset exports, 36 State & UT polygons, 737 district boundaries, and production PostGIS DDL schemas under MIT.',
      image: '/images/rail/vande_bharat_mathura_mar2026.jpg',
      imageAlt: 'Vande Bharat Express near Mathura Junction photographed in March 2026',
      caption: 'Mathura Junction Corridor · March 2026',
      credit: 'Sid Sharma5911 · CC BY 4.0 (Wikimedia Commons)',
      metrics: [
        { label: 'Admin Polygons', value: '36 States · 737 Districts' },
        { label: 'License', value: 'MIT Open Data' }
      ],
      ctaLabel: 'Open Exports & SQL',
      targetTab: 'exports',
      swatchClass: 'rg-swatch-orange',
      activeBg: 'bg-gradient-to-br from-[#e65100] to-[#ff9800] text-white shadow-[0_18px_36px_-10px_rgba(255,109,0,0.45)] border-white/30',
      accentText: 'text-[#ff6d00]',
      dotColor: 'bg-[#ff6d00]',
      Icon: Database
    }
  ];

  const activeChapter = chapters.find((c) => c.id === activeId) || chapters[0];

  return (
    <ScrollReveal>
      <section className="space-y-8">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-blue-100 shadow-xs text-xs font-bold tracking-wider uppercase text-[#0049ff]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0049ff]" />
            <span>Why RailGrid Stands Out</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#ffd600]" />
          </div>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0f172a]">
            Built for clarity.{' '}
            <span className="bg-gradient-to-r from-[#0049ff] via-[#0095ff] to-[#8e24aa] bg-clip-text text-transparent">
              Engineered for precision.
            </span>
          </h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto">
            Switch between the four core intelligence engines featuring genuine 2026 Indian Railways photography.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {chapters.map((chapter) => {
            const isSelected = chapter.id === activeChapter.id;
            const Icon = chapter.Icon;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => setActiveId(chapter.id)}
                className={`relative overflow-hidden rounded-2xl p-4 sm:p-5 border-2 text-left transition-all duration-300 cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? `${chapter.activeBg} scale-[1.02] z-10`
                    : 'bg-white border-slate-200/80 text-slate-800 hover:border-slate-300 hover:shadow-lg hover:-translate-y-0.5'
                }`}
              >
                {!isSelected && (
                  <div className={`h-1.5 w-full rounded-full ${chapter.swatchClass}`} />
                )}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-white/20 text-white' : `bg-slate-100 ${chapter.accentText}`
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-xs font-mono font-bold ${
                      isSelected ? 'text-white/85' : 'text-slate-400'
                    }`}
                  >
                    {chapter.num}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold tracking-tight truncate">{chapter.label}</div>
                  <div
                    className={`text-xs mt-0.5 line-clamp-2 ${
                      isSelected ? 'text-white/88' : 'text-slate-500'
                    }`}
                  >
                    {chapter.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-[0_16px_40px_-20px_rgba(15,23,42,0.12)] flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${activeChapter.accentText}`}>
                <span className={`w-2 h-2 rounded-full ${activeChapter.dotColor}`} />
                <span>Module {activeChapter.num} · {activeChapter.label}</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f172a] leading-tight">
                {activeChapter.title}
              </h3>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                {activeChapter.description}
              </p>
            </div>

            <div className="space-y-5 pt-4 border-t border-slate-100">
              <div className="grid grid-cols-2 gap-3.5">
                {activeChapter.metrics.map((m) => (
                  <div key={m.label} className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500">{m.label}</div>
                    <div className="font-mono text-xs sm:text-sm font-bold text-[#0f172a] tabular-nums mt-0.5 leading-snug">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab(activeChapter.targetTab)}
                className="hg-paper-cta inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-semibold rounded-full w-full sm:w-auto cursor-pointer"
              >
                <span>{activeChapter.ctaLabel}</span>
                <ArrowRight className="w-4 h-4 rg-cta-arrow" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[380px] lg:min-h-[420px] rounded-3xl overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,73,255,0.22)] border-4 border-white bg-slate-900">
            <AnimatePresence mode="wait" initial={false}>
              {!failedSrc[activeChapter.id] && (
                <motion.div
                  key={activeChapter.id}
                  initial={{ opacity: 0, scale: 1.03 }}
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
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent"
            />
            <div className="relative z-10 h-full flex flex-col justify-end p-5 sm:p-7 gap-1.5">
              <span className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-mono text-white">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ffd600]" />
                {activeChapter.caption}
              </span>
              <span className="text-[11px] font-mono text-white/75">
                {activeChapter.credit}
              </span>
            </div>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
};
