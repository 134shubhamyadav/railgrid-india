import React, { useState } from 'react';
import { Activity, Clock, Gauge, Layers } from 'lucide-react';
import { motion } from 'motion/react';
import { RG_EASE_SETTLE, SpotlightSurface } from './MotionPrimitives';

export interface HourlyCongestionBin {
  hour: number;
  label: string;
  halting_count: number;
  passing_count: number;
  origin_dest_count: number;
  platform_dwell_mins: number;
}

export interface PlatformCongestionMetrics {
  congestion_index: number;
  congestion_tier: 'SEVERE' | 'HIGH' | 'MODERATE' | 'LOW';
  peak_hour: number;
  peak_window_label: string;
  peak_hour_trains: number;
  peak_hour_passing: number;
  peak_hour_dwell_mins: number;
  quietest_hour: number;
  quiet_window_label: string;
  quiet_hour_trains: number;
  morning_peak_trains: number;
  evening_peak_trains: number;
  night_trains: number;
  estimated_concurrent_platforms_peak: number;
  hourly_bins: HourlyCongestionBin[];
  methodology_note: string;
}

interface StationCongestionCardProps {
  stationCode: string;
  congestion: PlatformCongestionMetrics;
}

const TIER_STYLES: Record<
  PlatformCongestionMetrics['congestion_tier'],
  { label: string; text: string; bar: string; peakBar: string }
> = {
  SEVERE: {
    label: 'Severe Congestion',
    text: 'text-[#f08a6b]',
    bar: 'bg-[#f08a6b]',
    peakBar: 'bg-[#f08a6b]'
  },
  HIGH: {
    label: 'High Density',
    text: 'text-[#e3c28d]',
    bar: 'bg-[#e3c28d]',
    peakBar: 'bg-[#e3c28d]'
  },
  MODERATE: {
    label: 'Moderate Flow',
    text: 'text-sky-300',
    bar: 'bg-sky-400',
    peakBar: 'bg-sky-300'
  },
  LOW: {
    label: 'Low Traffic',
    text: 'text-emerald-400',
    bar: 'bg-emerald-400',
    peakBar: 'bg-emerald-300'
  }
};

export const StationCongestionCard: React.FC<StationCongestionCardProps> = ({
  stationCode,
  congestion
}) => {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const style = TIER_STYLES[congestion.congestion_tier];

  const maxCount = Math.max(
    1,
    ...congestion.hourly_bins.map((b) => b.halting_count + b.passing_count)
  );

  const activeBin =
    hoveredHour !== null
      ? congestion.hourly_bins[hoveredHour]
      : congestion.hourly_bins[congestion.peak_hour];

  return (
    <SpotlightSurface className="rounded-xl overflow-hidden">
      {/* Header Row */}
      <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#f5f3ef]">
            <Gauge className="w-3.5 h-3.5 text-[#e3c28d] shrink-0" />
            <span>Platform Congestion &amp; Peak-Hour Density</span>
          </div>
          <div className="mt-1 text-[11px] text-[#f5f3ef]/55 font-mono tabular-nums">
            Peak: <span className="text-[#f5f3ef] font-medium">{congestion.peak_window_label}</span> (
            {congestion.peak_hour_trains} halting
            {congestion.peak_hour_passing > 0 ? ` · ${congestion.peak_hour_passing} passing` : ''})
          </div>
        </div>

        <div className="text-right font-mono tabular-nums">
          <div className="flex items-baseline justify-end gap-1">
            <span className={`font-serif text-2xl font-normal leading-none ${style.text}`}>
              {congestion.congestion_index}
            </span>
            <span className="text-[11px] text-[#f5f3ef]/40">/100</span>
          </div>
          <div className={`text-[11px] font-medium mt-0.5 ${style.text}`}>{style.label}</div>
        </div>
      </div>

      {/* Linear Density Meter & 24-Hour IST Chart */}
      <div className="px-4 pt-3.5 pb-3 space-y-3">
        <div className="h-1.5 w-full bg-white/[0.07] rounded-full overflow-hidden">
          <motion.div
            key={`${stationCode}-${congestion.congestion_index}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: Math.max(0.03, congestion.congestion_index / 100) }}
            transition={{ duration: 0.48, ease: RG_EASE_SETTLE }}
            className={`h-full w-full origin-left rounded-full ${style.bar}`}
          />
        </div>

        <div className="pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-2">
            <span className="text-[#f5f3ef]/55 font-medium">24-Hour IST Traffic Profile</span>
            {activeBin && (
              <span className="font-mono tabular-nums text-[#f5f3ef]/85">
                {String(activeBin.hour).padStart(2, '0')}:00–
                {String((activeBin.hour + 1) % 24).padStart(2, '0')}:00 ·{' '}
                <strong className="text-[#e3c28d]">{activeBin.halting_count}</strong> halt
                {activeBin.origin_dest_count > 0 ? ` (${activeBin.origin_dest_count} O/D)` : ''} ·{' '}
                {activeBin.platform_dwell_mins}m dwell
              </span>
            )}
          </div>

          <div
            className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px] items-end h-24 pt-2 pb-1 px-1.5 bg-black/45 border border-white/[0.08] rounded-lg"
            onMouseLeave={() => setHoveredHour(null)}
            role="img"
            aria-label={`24-hour scheduled train density chart for ${stationCode}, peaking at ${congestion.peak_window_label}`}
          >
            {congestion.hourly_bins.map((bin) => {
              const total = bin.halting_count + bin.passing_count;
              const pct = total === 0 ? 4 : Math.max(10, Math.round((total / maxCount) * 100));
              const isPeak = bin.hour === congestion.peak_hour && total > 0;
              const isHovered = hoveredHour === bin.hour;

              return (
                <button
                  key={bin.hour}
                  type="button"
                  onMouseEnter={() => setHoveredHour(bin.hour)}
                  onFocus={() => setHoveredHour(bin.hour)}
                  aria-label={`${bin.label} IST: ${bin.halting_count} halting trains, ${bin.platform_dwell_mins} min dwell`}
                  className="h-full flex items-end justify-center group focus:outline-none"
                >
                  <motion.span
                    key={`${stationCode}-bar-${bin.hour}`}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{
                      duration: 0.34,
                      delay: bin.hour * 0.008,
                      ease: RG_EASE_SETTLE
                    }}
                    style={{ height: `${pct}%` }}
                    className={`w-full origin-bottom rounded-t-[2px] transition-colors duration-100 ${
                      total === 0
                        ? 'bg-white/[0.08]'
                        : isPeak
                          ? style.peakBar
                          : isHovered
                            ? 'bg-[#f3f0e8]'
                            : 'bg-white/30 group-hover:bg-[#e3c28d]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#f5f3ef]/40 mt-1.5 px-0.5">
            <span>00h</span>
            <span>06h</span>
            <span>12h</span>
            <span>18h</span>
            <span>23h</span>
          </div>
        </div>
      </div>

      {/* 3-Column Breakdown */}
      <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] bg-white/[0.02] text-[11px]">
        <div className="p-3">
          <div className="flex items-center gap-1 text-[#f5f3ef]/50">
            <Clock className="w-3 h-3 text-[#e3c28d] shrink-0" />
            <span className="truncate">Morning 07–11h</span>
          </div>
          <div className="mt-1 font-mono tabular-nums font-semibold text-[#f5f3ef]">
            {congestion.morning_peak_trains} trains
          </div>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-1 text-[#f5f3ef]/50">
            <Activity className="w-3 h-3 text-sky-300 shrink-0" />
            <span className="truncate">Evening 17–21h</span>
          </div>
          <div className="mt-1 font-mono tabular-nums font-semibold text-[#f5f3ef]">
            {congestion.evening_peak_trains} trains
          </div>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-1 text-[#f5f3ef]/50">
            <Layers className="w-3 h-3 text-[#f5f3ef]/50 shrink-0" />
            <span className="truncate">Peak Plat. Load</span>
          </div>
          <div className="mt-1 font-mono tabular-nums font-semibold text-[#f5f3ef]">
            ~{congestion.estimated_concurrent_platforms_peak} concurrent
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 border-t border-white/[0.07] text-[10px] text-[#f5f3ef]/48 leading-relaxed">
        Quietest window: <span className="font-mono text-[#f5f3ef]/80">{congestion.quiet_window_label}</span> (
        {congestion.quiet_hour_trains} trains) · {congestion.methodology_note}
      </div>
    </SpotlightSurface>
  );
};
