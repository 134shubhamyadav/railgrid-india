import React from 'react';
import { Activity, Clock, Gauge, Layers } from 'lucide-react';
import { motion } from 'motion/react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';
import { RG_EASE_SETTLE, SpotlightSurface } from './MotionPrimitives';
import { MethodologyHint } from './ui/tooltip';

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
  { label: string; text: string; bar: string; hex: string }
> = {
  SEVERE: {
    label: 'Severe Scheduled Activity',
    text: 'text-[#f08a6b]',
    bar: 'bg-[#f08a6b]',
    hex: '#f08a6b'
  },
  HIGH: {
    label: 'High Scheduled Activity',
    text: 'text-[#e3c28d]',
    bar: 'bg-[#e3c28d]',
    hex: '#e3c28d'
  },
  MODERATE: {
    label: 'Moderate Flow',
    text: 'text-sky-300',
    bar: 'bg-sky-400',
    hex: '#38bdf8'
  },
  LOW: {
    label: 'Low Activity',
    text: 'text-emerald-400',
    bar: 'bg-emerald-400',
    hex: '#34d399'
  }
};

export const StationCongestionCard: React.FC<StationCongestionCardProps> = ({
  stationCode,
  congestion
}) => {
  const style = TIER_STYLES[congestion.congestion_tier];
  const peakBin = congestion.hourly_bins[congestion.peak_hour];

  return (
    <SpotlightSurface className="rounded-xl overflow-hidden">
      {/* Header Row */}
      <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#f5f3ef]">
            <Gauge className="w-3.5 h-3.5 text-[#e3c28d] shrink-0" />
            <span>Scheduled Platform Activity Index</span>
            <MethodologyHint
              label="Explain Scheduled Platform Activity Index"
              content="Derived solely from scheduled timetable halts, passing trains, and cumulative platform dwell minutes — not real-time passenger crowd sensors or live platform occupancy."
            />
          </div>
          <div className="mt-1 text-xs text-[#f5f3ef]/62 font-mono tabular-nums">
            Peak window: <span className="text-[#f5f3ef] font-medium">{congestion.peak_window_label}</span> (
            {congestion.peak_hour_trains} halting
            {congestion.peak_hour_passing > 0 ? ` · ${congestion.peak_hour_passing} passing` : ''})
          </div>
        </div>

        <div className="text-right font-mono tabular-nums">
          <div className="flex items-baseline justify-end gap-1">
            <span className={`font-serif text-2xl font-normal leading-none ${style.text}`}>
              {congestion.congestion_index}
            </span>
            <span className="text-[11px] text-[#f5f3ef]/45">/100</span>
          </div>
          <div className={`text-[11px] font-medium mt-0.5 ${style.text}`}>{style.label}</div>
        </div>
      </div>

      {/* Linear Activity Meter & 24-Hour IST Recharts Profile */}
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
            <span className="text-[#f5f3ef]/62 font-medium">24-Hour Scheduled Train Volume (IST)</span>
            {peakBin && (
              <span className="font-mono tabular-nums text-[#f5f3ef]/85">
                Peak {String(peakBin.hour).padStart(2, '0')}:00–
                {String((peakBin.hour + 1) % 24).padStart(2, '0')}:00 ·{' '}
                <strong className="text-[#e3c28d]">{peakBin.halting_count}</strong> halts ·{' '}
                {peakBin.platform_dwell_mins}m dwell
              </span>
            )}
          </div>

          <div
            className="h-32 w-full bg-black/45 border border-white/[0.08] rounded-lg px-2 pt-2 pb-1"
            role="img"
            aria-label={`24-hour scheduled platform activity chart for ${stationCode}, peaking at ${congestion.peak_window_label}`}
          >
            <ResponsiveContainer width="100%" height={112} initialDimension={{ width: 340, height: 112 }}>
              <BarChart data={congestion.hourly_bins} margin={{ top: 4, right: 2, left: -24, bottom: 0 }}>
                <XAxis
                  dataKey="hour"
                  tickFormatter={(h: number) => (h % 6 === 0 || h === 23 ? `${String(h).padStart(2, '0')}h` : '')}
                  tick={{ fill: 'rgba(245,243,239,0.45)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'rgba(245,243,239,0.4)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(227,194,141,0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const bin = payload[0].payload as HourlyCongestionBin;
                    return (
                      <div className="rounded-lg bg-[#0e0f13]/95 border border-white/[0.15] px-2.5 py-2 text-[11px] font-mono shadow-xl space-y-0.5">
                        <div className="text-[#e3c28d] font-semibold">{bin.label} IST</div>
                        <div className="text-[#f5f3ef]">Halting trains: {bin.halting_count}</div>
                        <div className="text-[#f5f3ef]/75">Passing trains: {bin.passing_count}</div>
                        <div className="text-[#f5f3ef]/62">Platform dwell: {bin.platform_dwell_mins}m</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="halting_count" stackId="trains" radius={[2, 2, 0, 0]} maxBarSize={14}>
                  {congestion.hourly_bins.map((bin) => (
                    <Cell
                      key={`halt-${bin.hour}`}
                      fill={bin.hour === congestion.peak_hour ? style.hex : 'rgba(245,243,239,0.34)'}
                    />
                  ))}
                </Bar>
                <Bar dataKey="passing_count" stackId="trains" fill="rgba(227,194,141,0.28)" radius={[2, 2, 0, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3-Column Breakdown */}
      <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] bg-white/[0.02] text-xs">
        <div className="p-3">
          <div className="flex items-center gap-1 text-[#f5f3ef]/55">
            <Clock className="w-3 h-3 text-[#e3c28d] shrink-0" />
            <span className="truncate">Morning 07–11h</span>
          </div>
          <div className="mt-1 font-mono tabular-nums font-semibold text-[#f5f3ef]">
            {congestion.morning_peak_trains} trains
          </div>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-1 text-[#f5f3ef]/55">
            <Activity className="w-3 h-3 text-sky-300 shrink-0" />
            <span className="truncate">Evening 17–21h</span>
          </div>
          <div className="mt-1 font-mono tabular-nums font-semibold text-[#f5f3ef]">
            {congestion.evening_peak_trains} trains
          </div>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-1 text-[#f5f3ef]/55">
            <Layers className="w-3 h-3 text-[#f5f3ef]/55 shrink-0" />
            <span className="truncate">Peak Overlap</span>
          </div>
          <div className="mt-1 font-mono tabular-nums font-semibold text-[#f5f3ef]">
            ~{congestion.estimated_concurrent_platforms_peak} concurrent
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 border-t border-white/[0.07] text-[11px] text-[#f5f3ef]/55 leading-relaxed">
        Quietest window: <span className="font-mono text-[#f5f3ef]/85">{congestion.quiet_window_label}</span> (
        {congestion.quiet_hour_trains} trains) · Timetable movement &amp; dwell index only (not real-time passenger counts). {congestion.methodology_note}
      </div>
    </SpotlightSurface>
  );
};
