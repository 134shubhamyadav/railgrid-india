import React, { useEffect, useState } from 'react';
import type { ForecastQuota, TrainFareForecastResponse } from '../types/railway';

interface FareForecastPanelProps {
  trainNumber: string;
  initialForecast?: TrainFareForecastResponse | null;
}

const HORIZON_PRESETS: Array<{ label: string; days: number; quota: ForecastQuota }> = [
  { label: '60d (2 Months)', days: 60, quota: 'GN' },
  { label: '30d (1 Month)', days: 30, quota: 'GN' },
  { label: '14d (2 Weeks)', days: 14, quota: 'GN' },
  { label: '7d (1 Week)', days: 7, quota: 'GN' },
  { label: '1d (Tatkal)', days: 1, quota: 'TQ' },
  { label: '0d (Current)', days: 0, quota: 'CURR' }
];

function chanceBarColor(pct: number): string {
  if (pct >= 75) return 'bg-emerald-600';
  if (pct >= 50) return 'bg-blue-600';
  if (pct >= 32) return 'bg-amber-600';
  return 'bg-red-600';
}

function chanceTextColor(pct: number): string {
  if (pct >= 75) return 'text-emerald-700';
  if (pct >= 50) return 'text-blue-700';
  if (pct >= 32) return 'text-amber-700';
  return 'text-red-700';
}

export const FareForecastPanel: React.FC<FareForecastPanelProps> = ({
  trainNumber,
  initialForecast
}) => {
  const [daysAhead, setDaysAhead] = useState<number>(60);
  const [quota, setQuota] = useState<ForecastQuota>('GN');
  const [isWeekend, setIsWeekend] = useState<boolean>(false);
  const [forecast, setForecast] = useState<TrainFareForecastResponse | null>(
    initialForecast || null
  );
  const [loading, setLoading] = useState<boolean>(false);

  // Reset cleanly when user selects a different train
  useEffect(() => {
    setDaysAhead(60);
    setQuota('GN');
    setIsWeekend(false);
    setForecast(initialForecast || null);
  }, [trainNumber, initialForecast]);

  // Fetch dynamic forecast whenever user adjusts horizon, quota, or weekend toggle
  useEffect(() => {
    if (!trainNumber) return;
    if (
      daysAhead === 60 &&
      quota === 'GN' &&
      !isWeekend &&
      initialForecast &&
      initialForecast.train_number === trainNumber
    ) {
      setForecast(initialForecast);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      daysAhead: String(daysAhead),
      quota,
      isWeekend: String(isWeekend)
    });
    fetch(`/api/trains/${encodeURIComponent(trainNumber)}/fare-forecast?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json) setForecast(json);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [trainNumber, daysAhead, quota, isWeekend, initialForecast]);

  if (!forecast) {
    return (
      <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
        Loading booking-window fare &amp; seat confirmation forecast...
      </div>
    );
  }

  const isUnreserved = forecast.applicability_mode === 'UNRESERVED_ONLY';
  const hasPremiumTatkal = forecast.classes.some((c) => c.premium_tatkal_applicable);

  return (
    <div className="space-y-4">
      {/* Applicability Header & Corridor Demand Signals */}
      <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900">
            {forecast.applicability_headline}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-slate-600">
            Corridor Demand: <span className="font-semibold text-slate-900">{forecast.corridor_demand_tier.replace('_', ' ')}</span>
            {' · '}Runs {forecast.demand_signals.weekly_frequency_days}d/wk
            {forecast.journey_distance_km ? ` · ${forecast.journey_distance_km.toLocaleString()} km` : ''}
          </div>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">{forecast.applicability_detail}</p>
      </div>

      {/* Interactive Booking Horizon & Quota Controls (only for reserved services) */}
      {!isUnreserved && (
        <div className="border border-slate-200 rounded-md p-3.5 bg-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
              {HORIZON_PRESETS.map((preset) => {
                const active = daysAhead === preset.days && quota === preset.quota;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDaysAhead(preset.days);
                      setQuota(preset.quota);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'GN', label: 'General (GN)', enabled: true },
                    { id: 'TQ', label: 'Tatkal (TQ)', enabled: true },
                    { id: 'PT', label: 'Premium Tatkal', enabled: hasPremiumTatkal },
                    { id: 'CURR', label: 'Current', enabled: true }
                  ] as const
                ).map((qOpt) => (
                  <button
                    key={qOpt.id}
                    type="button"
                    disabled={!qOpt.enabled}
                    onClick={() => {
                      setQuota(qOpt.id);
                      if (qOpt.id === 'TQ' || qOpt.id === 'PT') setDaysAhead(1);
                      else if (qOpt.id === 'CURR') setDaysAhead(0);
                      else if (daysAhead <= 1) setDaysAhead(14);
                    }}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      quota === qOpt.id
                        ? 'bg-blue-700 text-white'
                        : qOpt.enabled
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 cursor-not-allowed'
                    }`}
                    title={qOpt.enabled ? undefined : 'Not applicable to this train category'}
                  >
                    {qOpt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setIsWeekend((v) => !v)}
                className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  isWeekend
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {isWeekend ? 'Weekend / Peak (Fri–Sun)' : 'Mid-Week Travel'}
              </button>
            </div>
          </div>

          {/* Smooth 0–60 Day Advance Booking Slider */}
          <div className="flex items-center gap-3 pt-1">
            <span className="text-[11px] font-medium text-slate-600 whitespace-nowrap">
              Booking Window:
            </span>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={daysAhead}
              onChange={(e) => {
                const d = Number(e.target.value);
                setDaysAhead(d);
                if (d === 0) setQuota('CURR');
                else if (d === 1 && quota === 'GN') setQuota('TQ');
                else if (d >= 2 && (quota === 'TQ' || quota === 'PT' || quota === 'CURR')) setQuota('GN');
              }}
              aria-label="Days before departure"
              className="flex-1 accent-blue-700 cursor-pointer"
            />
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 w-32 text-right whitespace-nowrap">
              {daysAhead === 0
                ? 'Same Day (0d)'
                : daysAhead === 1
                ? '1 Day Before'
                : `${daysAhead} Days Ahead`}
            </span>
          </div>
        </div>
      )}

      {/* Class-by-Class Dynamic Fare & Confirmation Chance Table */}
      <div className={`overflow-x-auto border border-slate-200 rounded-md transition-opacity ${loading ? 'opacity-60' : 'opacity-100'}`}>
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2 px-3">Class</th>
              <th className="py-2 px-3 text-right">60d Early (GN)</th>
              <th className="py-2 px-3 text-right">Dynamic / Tatkal</th>
              <th className="py-2 px-3 text-right">Est. Total ({forecast.effective_quota})</th>
              <th className="py-2 px-3 min-w-[180px]">Est. Seat Confirmation Chance</th>
              <th className="py-2 px-3">Applicability &amp; Rule</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {forecast.classes.map((cls) => (
              <tr key={cls.class_code} className="hover:bg-slate-50/70 align-top">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-semibold text-slate-900">{cls.class_code}</div>
                  <div className="text-[11px] text-slate-500">{cls.passenger_class}</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  ₹{cls.early_60d_fare.toLocaleString()}
                  <div className="text-[10px] text-slate-400">
                    {isUnreserved ? 'Flat UTS' : `${cls.early_60d_chance_pct}% at 60d`}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {cls.dynamic_surcharge > 0 ? (
                    <span className="text-amber-700 font-medium">
                      +₹{cls.dynamic_surcharge.toLocaleString()}
                    </span>
                  ) : cls.dynamic_surcharge < 0 ? (
                    <span className="text-emerald-700 font-medium">
                      -₹{Math.abs(cls.dynamic_surcharge).toLocaleString()}
                    </span>
                  ) : (
                    <span className="text-slate-400">₹0</span>
                  )}
                  {!isUnreserved && cls.tatkal_fare !== null && (
                    <div className="text-[10px] text-slate-500">
                      TQ: ₹{cls.tatkal_fare.toLocaleString()}
                      {cls.premium_tatkal_fare !== null ? ` · PT: ₹${cls.premium_tatkal_fare.toLocaleString()}` : ''}
                    </div>
                  )}
                  {!isUnreserved && cls.tatkal_fare === null && (
                    <div className="text-[10px] text-slate-400">No Tatkal in {cls.class_code}</div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  ₹{cls.estimated_total_fare.toLocaleString()}
                  <div className="text-[10px] font-normal text-slate-500">{cls.selected_quota}</div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                    <span className={`font-semibold ${chanceTextColor(cls.confirmation_chance_pct)}`}>
                      {isUnreserved ? 'Walk-in' : `${cls.confirmation_chance_pct}%`}
                    </span>
                    <span className="text-[11px] text-slate-600">{cls.expected_status}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${chanceBarColor(
                        cls.confirmation_chance_pct
                      )}`}
                      style={{ width: `${cls.confirmation_chance_pct}%` }}
                    />
                  </div>
                </td>
                <td className="py-2.5 px-3 text-[11px] text-slate-600 leading-snug max-w-xs">
                  {cls.applicability_note}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 60-Day (2 Months Ahead) -> Near-Departure -> Tatkal Progression Strip */}
      {!isUnreserved && forecast.horizon_comparison.length > 1 && (
        <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
          <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">
              Booking Horizon Comparison ({forecast.horizon_comparison[0].representative_class} Representative Class)
            </span>
            <span className="text-[11px] text-slate-500">
              Click any window to inspect full class breakdown above
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            {forecast.horizon_comparison.slice(0, 6).map((pt) => {
              const selected = daysAhead === pt.days_ahead && quota === pt.quota;
              return (
                <button
                  key={`${pt.days_ahead}-${pt.quota}`}
                  type="button"
                  disabled={!pt.applicable}
                  onClick={() => {
                    setDaysAhead(pt.days_ahead);
                    setQuota(pt.quota);
                  }}
                  className={`p-3 text-left transition-colors ${
                    selected
                      ? 'bg-blue-50/80'
                      : pt.applicable
                      ? 'hover:bg-slate-50'
                      : 'opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-600 truncate">{pt.label}</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-slate-900">
                    {pt.estimated_fare !== null ? `₹${pt.estimated_fare.toLocaleString()}` : 'N/A'}
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-[11px]">
                    {pt.confirmation_chance_pct !== null ? (
                      <span className={chanceTextColor(pt.confirmation_chance_pct)}>
                        {pt.confirmation_chance_pct}% · {pt.expected_status}
                      </span>
                    ) : (
                      <span className="text-slate-400">Not Applicable</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="text-[11px] text-slate-500 leading-relaxed">
        {forecast.methodology_disclosure}
      </div>
    </div>
  );
};
