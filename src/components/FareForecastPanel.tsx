import React, { useEffect, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis
} from 'recharts';
import { StatusBanner } from './ui/status-banner';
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
  if (pct >= 75) return 'bg-emerald-400';
  if (pct >= 50) return 'bg-sky-400';
  if (pct >= 32) return 'bg-[#e3c28d]';
  return 'bg-[#f08a6b]';
}

function chanceTextColor(pct: number): string {
  if (pct >= 75) return 'text-emerald-400';
  if (pct >= 50) return 'text-sky-300';
  if (pct >= 32) return 'text-[#e3c28d]';
  return 'text-[#f08a6b]';
}

interface HorizonTooltipPayload {
  payload?: {
    label: string;
    estimated_fare: number | null;
    confirmation_chance_pct: number | null;
    expected_status: string;
  };
}

const HorizonChartTooltip: React.FC<{ active?: boolean; payload?: HorizonTooltipPayload[] }> = ({
  active,
  payload
}) => {
  if (!active || !payload?.length || !payload[0].payload) return null;
  const pt = payload[0].payload;
  return (
    <div className="rounded-lg bg-[#131419] border border-white/[0.16] px-3 py-2 text-xs shadow-xl space-y-1">
      <div className="font-medium text-[#f5f3ef]">{pt.label}</div>
      <div className="font-mono text-[#e3c28d]">
        Est. Fare: {pt.estimated_fare !== null ? `~₹${pt.estimated_fare.toLocaleString('en-IN')}` : 'N/A'}
      </div>
      <div className="font-mono text-sky-300">
        Heuristic Odds: {pt.confirmation_chance_pct !== null ? `${pt.confirmation_chance_pct}% (${pt.expected_status})` : 'N/A'}
      </div>
    </div>
  );
};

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

  useEffect(() => {
    setDaysAhead(60);
    setQuota('GN');
    setIsWeekend(false);
    setForecast(initialForecast || null);
  }, [trainNumber, initialForecast]);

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
      <div className="py-6 text-center text-sm text-[#f5f3ef]/55 border border-dashed border-white/12 rounded-xl">
        Loading booking-window fare and confirmation model...
      </div>
    );
  }

  const isUnreserved = forecast.applicability_mode === 'UNRESERVED_ONLY';
  const hasPremiumTatkal = forecast.classes.some((c) => c.premium_tatkal_applicable);
  const chartData = forecast.horizon_comparison
    .filter((pt) => pt.applicable && pt.estimated_fare !== null)
    .map((pt) => ({
      ...pt,
      shortLabel: pt.label.split(' ')[0]
    }));

  return (
    <div className="space-y-4">
      <StatusBanner tone="warning" title="Modeled IRCA Slab & Demand Heuristic (Not Live IRCTC Inventory)">
        Prices and confirmation percentages below are simulated analytically from IRCA telescopic rules, corridor train density, and booking-window decay curves. Live berth availability is never queried from IRCTC.
      </StatusBanner>

      <div className="rg-surface-secondary rounded-xl p-4 space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-sm font-semibold text-[#f5f3ef]">
            {forecast.applicability_headline}
          </div>
          <div className="font-mono text-xs tabular-nums text-[#f5f3ef]/68">
            Demand Tier: <span className="font-semibold text-[#e3c28d]">{forecast.corridor_demand_tier.replace('_', ' ')}</span>
            {' · '}Runs {forecast.demand_signals.weekly_frequency_days}d/wk
            {forecast.journey_distance_km ? ` · ${forecast.journey_distance_km.toLocaleString()} km` : ''}
          </div>
        </div>
        <p className="text-xs sm:text-sm text-[#f5f3ef]/62 leading-relaxed">{forecast.applicability_detail}</p>
      </div>

      {!isUnreserved && (
        <div className="rg-surface-secondary rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-nowrap items-center gap-1 p-1 bg-white/[0.05] border border-white/[0.09] rounded-full max-w-full overflow-x-auto">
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
                    className={`px-2.5 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#f3f0e8] text-[#17161a]'
                        : 'text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 max-w-full">
              <div className="inline-flex flex-nowrap items-center gap-1 p-1 bg-white/[0.05] border border-white/[0.09] rounded-full max-w-full overflow-x-auto">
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
                    className={`px-2.5 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      quota === qOpt.id
                        ? 'bg-[#e3c28d] text-[#17161a]'
                        : qOpt.enabled
                          ? 'text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
                          : 'text-[#f5f3ef]/25 cursor-not-allowed'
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
                className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isWeekend
                    ? 'bg-[#f3f0e8] text-[#17161a] border-[#f3f0e8]'
                    : 'bg-white/[0.04] text-[#f5f3ef]/78 border-white/14 hover:bg-white/[0.08]'
                }`}
              >
                {isWeekend ? 'Weekend / Peak (Fri–Sun)' : 'Mid-Week Travel'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <label htmlFor={`forecast-days-${trainNumber}`} className="text-xs font-medium text-[#f5f3ef]/68 whitespace-nowrap">
              Booking Window:
            </label>
            <input
              id={`forecast-days-${trainNumber}`}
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
              className="flex-1 accent-[#e3c28d] cursor-pointer"
            />
            <span className="font-mono tabular-nums text-xs font-semibold text-[#e3c28d] w-32 text-right whitespace-nowrap">
              {daysAhead === 0
                ? 'Same Day (0d)'
                : daysAhead === 1
                  ? '1 Day Before'
                  : `${daysAhead} Days Ahead`}
            </span>
          </div>
        </div>
      )}

      <div className={`rg-surface-flat rounded-xl overflow-x-auto transition-opacity ${loading ? 'opacity-60' : 'opacity-100'}`}>
        <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
          <thead className="bg-white/[0.04] border-b border-white/[0.08] text-[#f5f3ef]/60">
            <tr>
              <th scope="col" className="py-2.5 px-3">Class</th>
              <th scope="col" className="py-2.5 px-3 text-right">60d Early (Est.)</th>
              <th scope="col" className="py-2.5 px-3 text-right">Dynamic / Tatkal</th>
              <th scope="col" className="py-2.5 px-3 text-right">Est. Total ({forecast.effective_quota})</th>
              <th scope="col" className="py-2.5 px-3 min-w-[180px]">Heuristic Confirm Chance</th>
              <th scope="col" className="py-2.5 px-3">Applicability &amp; Rule</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {forecast.classes.map((cls) => (
              <tr key={cls.class_code} className="hover:bg-white/[0.03] align-top transition-colors">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-semibold text-[#e3c28d]">{cls.class_code}</div>
                  <div className="text-xs text-[#f5f3ef]/58">{cls.passenger_class}</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#f5f3ef]/85 whitespace-nowrap">
                  ~₹{cls.early_60d_fare.toLocaleString()}
                  <div className="text-[11px] text-[#f5f3ef]/48">
                    {isUnreserved ? 'Flat UTS model' : `${cls.early_60d_chance_pct}% at 60d`}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {cls.dynamic_surcharge > 0 ? (
                    <span className="text-[#e3c28d] font-medium">
                      +₹{cls.dynamic_surcharge.toLocaleString()}
                    </span>
                  ) : cls.dynamic_surcharge < 0 ? (
                    <span className="text-emerald-400 font-medium">
                      -₹{Math.abs(cls.dynamic_surcharge).toLocaleString()}
                    </span>
                  ) : (
                    <span className="text-[#f5f3ef]/42">₹0</span>
                  )}
                  {!isUnreserved && cls.tatkal_fare !== null && (
                    <div className="text-[11px] text-[#f5f3ef]/52">
                      TQ: ~₹{cls.tatkal_fare.toLocaleString()}
                      {cls.premium_tatkal_fare !== null ? ` · PT: ~₹${cls.premium_tatkal_fare.toLocaleString()}` : ''}
                    </div>
                  )}
                  {!isUnreserved && cls.tatkal_fare === null && (
                    <div className="text-[11px] text-[#f5f3ef]/42">No Tatkal in {cls.class_code}</div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#f5f3ef] whitespace-nowrap">
                  ~₹{cls.estimated_total_fare.toLocaleString()}
                  <div className="text-[11px] font-normal text-[#f5f3ef]/55">{cls.selected_quota} Estimate</div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                    <span className={`font-semibold ${chanceTextColor(cls.confirmation_chance_pct)}`}>
                      {isUnreserved ? 'Walk-in' : `${cls.confirmation_chance_pct}%`}
                    </span>
                    <span className="text-xs text-[#f5f3ef]/68">{cls.expected_status}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full bg-white/[0.08] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${chanceBarColor(
                        cls.confirmation_chance_pct
                      )}`}
                      style={{ width: `${cls.confirmation_chance_pct}%` }}
                    />
                  </div>
                </td>
                <td className="py-2.5 px-3 text-xs text-[#f5f3ef]/62 leading-snug max-w-xs">
                  {cls.applicability_note}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Interactive Recharts Booking Horizon Curve */}
      {!isUnreserved && chartData.length > 1 && (
        <div className="rg-surface-secondary rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-medium text-[#f5f3ef]/88">
              Booking Horizon Comparison ({forecast.horizon_comparison[0].representative_class} Representative Class)
            </div>
            <div className="text-xs text-[#f5f3ef]/55 font-mono">
              Bars: Modeled Fare (₹) · Line: Heuristic Confirm %
            </div>
          </div>

          <div
            className="h-44 w-full"
            role="img"
            aria-label={`Chart comparing estimated fare and heuristic confirmation chance across booking windows for train ${trainNumber}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="rgba(245, 243, 239, 0.07)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: 'rgba(245, 243, 239, 0.6)', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(245, 243, 239, 0.12)' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="fare"
                  tick={{ fill: 'rgba(227, 194, 141, 0.78)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <YAxis
                  yAxisId="pct"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fill: 'rgba(125, 211, 252, 0.78)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <RechartsTooltip content={<HorizonChartTooltip />} />
                <Bar
                  yAxisId="fare"
                  dataKey="estimated_fare"
                  fill="rgba(227, 194, 141, 0.72)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
                <Line
                  yAxisId="pct"
                  type="monotone"
                  dataKey="confirmation_chance_pct"
                  stroke="#7dd3fc"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#7dd3fc' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] border border-white/[0.08] rounded-xl overflow-hidden bg-black/25">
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
                  className={`p-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#e3c28d]/16'
                      : pt.applicable
                        ? 'hover:bg-white/[0.04]'
                        : 'opacity-40 cursor-not-allowed'
                  }`}
                >
                  <div className="text-xs font-medium text-[#f5f3ef]/68 truncate">{pt.label}</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-[#f5f3ef]">
                    {pt.estimated_fare !== null ? `~₹${pt.estimated_fare.toLocaleString()}` : 'N/A'}
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-xs">
                    {pt.confirmation_chance_pct !== null ? (
                      <span className={chanceTextColor(pt.confirmation_chance_pct)}>
                        {pt.confirmation_chance_pct}% · {pt.expected_status}
                      </span>
                    ) : (
                      <span className="text-[#f5f3ef]/42">Not Applicable</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-xs text-[#f5f3ef]/55 leading-relaxed">
        {forecast.methodology_disclosure}
      </p>
    </div>
  );
};
