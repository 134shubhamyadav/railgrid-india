import React from 'react';

const DAYS_ORDER = [
  { full: 'Monday', short: 'M', abbr: 'Mon' },
  { full: 'Tuesday', short: 'T', abbr: 'Tue' },
  { full: 'Wednesday', short: 'W', abbr: 'Wed' },
  { full: 'Thursday', short: 'T', abbr: 'Thu' },
  { full: 'Friday', short: 'F', abbr: 'Fri' },
  { full: 'Saturday', short: 'S', abbr: 'Sat' },
  { full: 'Sunday', short: 'S', abbr: 'Sun' }
] as const;

interface OperatingDaysStripProps {
  operatingDays?: string[];
  operatingDaysStatus?: string | null;
  frequencyHint?: string | null;
  compact?: boolean;
  showSourceLabel?: boolean;
}

export const OperatingDaysStrip: React.FC<OperatingDaysStripProps> = ({
  operatingDays = [],
  operatingDaysStatus,
  frequencyHint,
  compact = false,
  showSourceLabel = false
}) => {
  const activeSet = new Set(operatingDays.map((d) => d.toLowerCase()));
  const hasVerifiedDays = activeSet.size > 0;

  if (!hasVerifiedDays) {
    if (operatingDaysStatus === 'NUMBER_REASSIGNED_IN_2026') {
      return (
        <span className="font-mono text-[11px] text-[#e3c28d]">
          {compact ? 'No. reassigned (2026)' : '2016 train number reassigned to another route in 2026'}
        </span>
      );
    }
    if (operatingDaysStatus === 'DISCONTINUED_OR_RENUMBERED_SINCE_2016') {
      return (
        <span className="font-mono text-[11px] text-[#f5f3ef]/40">
          {compact ? 'Discontinued / renumbered (2016)' : 'Discontinued or renumbered since 2016 baseline'}
        </span>
      );
    }
    const hintLabel =
      frequencyHint === 'WEEKLY'
        ? 'Weekly (day unverified)'
        : frequencyHint === 'BI_WEEKLY'
          ? 'Bi-Weekly (days unverified)'
          : frequencyHint === 'TRI_WEEKLY'
            ? 'Tri-Weekly (days unverified)'
            : compact
              ? 'Days unverified'
              : 'Days unverified (2016 baseline — never assumed daily)';
    return (
      <span className="font-mono text-[11px] text-[#f5f3ef]/42">
        {hintLabel}
      </span>
    );
  }

  const isDaily = activeSet.size === 7;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <div
        className="inline-flex items-center gap-0.5 font-mono"
        aria-label={`Runs on ${operatingDays.join(', ')}`}
      >
        {DAYS_ORDER.map((day) => {
          const runs = activeSet.has(day.full.toLowerCase());
          return (
            <span
              key={day.full}
              title={`${day.full}: ${runs ? 'Runs' : 'Does not run'}`}
              className={`inline-flex items-center justify-center rounded-sm font-semibold tabular-nums ${
                compact ? 'w-4 h-4 text-[10px]' : 'w-5 h-5 text-[11px]'
              } ${
                runs
                  ? 'bg-[#f3f0e8] text-[#17161a]'
                  : 'bg-white/[0.06] text-[#f5f3ef]/30'
              }`}
            >
              {day.short}
            </span>
          );
        })}
      </div>
      {!compact && (
        <span className="font-mono text-[11px] text-[#f5f3ef]/62">
          {isDaily ? 'Daily (7d/wk)' : `${activeSet.size}d/wk`}
        </span>
      )}
      {showSourceLabel && operatingDaysStatus && (
        <span className="font-mono text-[10px] text-emerald-400">
          · {operatingDaysStatus.replace(/_/g, ' ')}
        </span>
      )}
    </div>
  );
};
