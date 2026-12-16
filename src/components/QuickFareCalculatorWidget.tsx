import React, { useEffect, useState } from 'react';
import { ArrowRight, Calculator, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { StationAutocompleteInput } from './StationAutocompleteInput';
import { RG_EASE_SETTLE, RG_SPRING_LENS, ShimmerSkeleton } from './MotionPrimitives';
import { SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';
import { MethodologyHint } from './ui/tooltip';

interface QuickFareClassRow {
  class_code: string;
  class_name: string;
  is_ac: boolean;
  base_fare: number;
  reservation_charge: number;
  superfast_charge: number;
  gst_charge: number;
  quota_adjustment: number;
  per_passenger_total: number;
  group_total: number;
  general_reference_total: number;
  tatkal_applicable: boolean;
  flexi_applicable: boolean;
  note: string;
}

interface QuickFareResponse {
  from_station: { code: string; name: string; zone: string | null } | null;
  to_station: { code: string; name: string; zone: string | null } | null;
  resolved_distance_km: number;
  distance_source: 'DIRECT_TRAIN_TIMETABLE' | 'GEODESIC_RAIL_ESTIMATE' | 'MANUAL_INPUT';
  direct_trains_found: number;
  category: string;
  category_label: string;
  quota: 'GN' | 'TQ' | 'PT' | 'CURR';
  passengers: number;
  days_ahead: number;
  classes: QuickFareClassRow[];
  tariff_note: string;
}

interface QuickFareCalculatorWidgetProps {
  instanceId: string;
  syncedFromCode?: string;
  syncedToCode?: string;
  compact?: boolean;
  onLaunchRouteSearch?: (params: {
    from: string;
    to: string;
    daysAhead: number;
    quota: 'GN' | 'TQ';
  }) => void;
}

const TRAIN_CATEGORIES = [
  { id: 'SUPERFAST', label: 'Superfast Express' },
  { id: 'MAIL_EXPRESS', label: 'Mail / Express' },
  { id: 'VANDE_BHARAT', label: 'Vande Bharat Express' },
  { id: 'VANDE_BHARAT_SLEEPER', label: 'Vande Bharat Sleeper' },
  { id: 'RAJDHANI', label: 'Rajdhani (Flexi-Fare)' },
  { id: 'SHATABDI', label: 'Shatabdi (Flexi-Fare)' },
  { id: 'DURONTO', label: 'Duronto (Flexi-Fare)' },
  { id: 'AMRIT_BHARAT', label: 'Amrit Bharat Express' }
] as const;

const QUOTA_OPTIONS: Array<{ id: 'GN' | 'TQ' | 'PT' | 'CURR'; label: string }> = [
  { id: 'GN', label: 'General (60d)' },
  { id: 'TQ', label: 'Tatkal (1d)' },
  { id: 'PT', label: 'Prem. Tatkal' },
  { id: 'CURR', label: 'Current (-10%)' }
];

export const QuickFareCalculatorWidget: React.FC<QuickFareCalculatorWidgetProps> = ({
  instanceId,
  syncedFromCode,
  syncedToCode,
  compact = false,
  onLaunchRouteSearch
}) => {
  const [inputMode, setInputMode] = useState<'route' | 'distance'>('route');
  const [fromCode, setFromCode] = useState(syncedFromCode || '');
  const [toCode, setToCode] = useState(syncedToCode || '');
  const [manualDistance, setManualDistance] = useState(850);
  const [category, setCategory] = useState<string>('SUPERFAST');
  const [quota, setQuota] = useState<'GN' | 'TQ' | 'PT' | 'CURR'>('GN');
  const [passengers, setPassengers] = useState<number>(1);
  const [daysAhead, setDaysAhead] = useState<number>(60);

  const [estimate, setEstimate] = useState<QuickFareResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (syncedFromCode && syncedFromCode.trim()) {
      setFromCode(syncedFromCode.trim().toUpperCase());
    }
  }, [syncedFromCode]);

  useEffect(() => {
    if (syncedToCode && syncedToCode.trim()) {
      setToCode(syncedToCode.trim().toUpperCase());
    }
  }, [syncedToCode]);

  const hasRouteInputs = fromCode.trim().length >= 2 && toCode.trim().length >= 2;

  useEffect(() => {
    if (inputMode === 'route' && !hasRouteInputs) {
      setEstimate(null);
      setLoading(false);
      setErrorMsg(null);
      return;
    }
    let cancelled = false;
    const ctrl = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          category,
          quota,
          passengers: String(passengers),
          daysAhead: String(daysAhead)
        });
        if (inputMode === 'route' && hasRouteInputs) {
          params.set('from', fromCode.trim().toUpperCase());
          params.set('to', toCode.trim().toUpperCase());
        } else {
          params.set('distanceKm', String(manualDistance));
          params.set('manualOverride', 'true');
        }
        const res = await fetch(`/api/fares/quick-estimate?${params.toString()}`, { signal: ctrl.signal });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json: QuickFareResponse = await res.json();
        if (!cancelled) {
          setEstimate(json);
        }
      } catch (err) {
        if (!cancelled && (err as Error)?.name !== 'AbortError') {
          setErrorMsg('Unable to compute fare estimate right now. Verify station codes or try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 140);

    return () => {
      cancelled = true;
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [inputMode, fromCode, toCode, hasRouteInputs, manualDistance, category, quota, passengers, daysAhead]);

  const distanceSourceLabel =
    estimate?.distance_source === 'DIRECT_TRAIN_TIMETABLE'
      ? `Timetable corridor · ${estimate.direct_trains_found} direct train${estimate.direct_trains_found === 1 ? '' : 's'}`
      : estimate?.distance_source === 'GEODESIC_RAIL_ESTIMATE'
        ? 'WGS84 rail distance estimate'
        : 'Custom manual distance';

  const isFlexiCategory = category === 'RAJDHANI' || category === 'SHATABDI' || category === 'DURONTO';

  return (
    <SurfaceSecondary className="p-5 sm:p-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Calculator className="w-4 h-4 text-[#e3c28d] shrink-0" />
            <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#f5f3ef]">
              Quick multi-class <em className="italic text-[#e3c28d]">fare</em> estimator
            </h2>
            <span className="font-mono text-xs text-[#e3c28d]">· IRCA Modeled Estimate</span>
            <MethodologyHint
              label="About fare estimation methodology"
              detail="Fares are deterministically modeled from IRCA telescopic distance slabs, fixed reservation/superfast fees, dynamic Flexi/Tatkal rules, and 5% AC GST. They are NOT guaranteed live IRCTC booking prices."
            />
          </div>
          <p className="text-sm text-[#f5f3ef]/62 mt-1">
            Estimate indicative General, Tatkal, Premium Tatkal, and Current Booking fares across classes for 1–6 passengers.
          </p>
        </div>

        {/* Route vs Custom Distance Toggle */}
        <div className="inline-flex items-center gap-1 p-1 bg-white/[0.05] border border-white/[0.09] rounded-full self-start shrink-0">
          {(
            [
              { id: 'route', label: 'By Station Pair' },
              { id: 'distance', label: 'By Distance (km)' }
            ] as const
          ).map((m) => {
            const active = inputMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setInputMode(m.id)}
                className={`relative px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  active ? 'text-[#17161a]' : 'text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${instanceId}-fare-mode-lens`}
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#f3f0e8] rounded-full"
                  />
                )}
                <span className="relative z-10">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
        {inputMode === 'route' ? (
          <>
            <div className="md:col-span-3">
              <StationAutocompleteInput
                id={`${instanceId}-fare-from`}
                label="From Station"
                value={fromCode}
                onChange={setFromCode}
                placeholder="Origin station or code"
              />
            </div>
            <div className="md:col-span-3">
              <StationAutocompleteInput
                id={`${instanceId}-fare-to`}
                label="To Station"
                value={toCode}
                onChange={setToCode}
                placeholder="Destination station or code"
              />
            </div>
          </>
        ) : (
          <div className="md:col-span-6">
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor={`${instanceId}-fare-dist`} className="text-xs font-medium text-[#f5f3ef]/68">
                Journey Distance
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#e3c28d]">
                {manualDistance.toLocaleString()} km
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id={`${instanceId}-fare-dist`}
                type="range"
                min={50}
                max={3000}
                step={25}
                value={manualDistance}
                onChange={(e) => setManualDistance(Number(e.target.value))}
                className="flex-1 accent-[#e3c28d] cursor-pointer"
              />
              <input
                type="number"
                min={10}
                max={4500}
                value={manualDistance}
                onChange={(e) => setManualDistance(Math.min(4500, Math.max(10, Number(e.target.value) || 50)))}
                aria-label="Distance in kilometers"
                className="hg-input w-20 px-2.5 h-10 text-xs font-mono tabular-nums rounded-xl"
              />
            </div>
          </div>
        )}

        <div className="md:col-span-4">
          <label htmlFor={`${instanceId}-fare-cat`} className="block text-xs font-medium text-[#f5f3ef]/68 mb-1.5">
            Train Category
          </label>
          <select
            id={`${instanceId}-fare-cat`}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="hg-select w-full h-10 px-3 text-xs sm:text-sm rounded-xl"
          >
            {TRAIN_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor={`${instanceId}-fare-pax`} className="block text-xs font-medium text-[#f5f3ef]/68 mb-1.5">
            Passengers
          </label>
          <div className="relative">
            <Users className="w-3.5 h-3.5 text-[#e3c28d]/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id={`${instanceId}-fare-pax`}
              value={passengers}
              onChange={(e) => setPassengers(Number(e.target.value))}
              className="hg-select w-full h-10 pl-8 pr-2 text-xs sm:text-sm font-mono tabular-nums rounded-xl"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Adult' : 'Adults'}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Quota Switch + Corridor Distance Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="inline-flex flex-nowrap items-center gap-1 p-1 bg-white/[0.05] border border-white/[0.09] rounded-full max-w-full overflow-x-auto">
          {QUOTA_OPTIONS.map((q) => {
            const active = quota === q.id;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setQuota(q.id)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-[#17161a]' : 'text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${instanceId}-fare-quota-lens`}
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#f3f0e8] rounded-full"
                  />
                )}
                <span className="relative z-10">{q.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#f5f3ef]/62 font-mono tabular-nums">
          {isFlexiCategory && quota === 'GN' && (
            <label htmlFor={`${instanceId}-fare-advance`} className="inline-flex items-center gap-1.5 text-[#f5f3ef]/85 font-sans">
              <span>Advance:</span>
              <select
                id={`${instanceId}-fare-advance`}
                value={daysAhead}
                onChange={(e) => setDaysAhead(Number(e.target.value))}
                className="hg-select px-2.5 py-1 text-xs font-mono rounded-lg"
              >
                <option value={60}>60d (1.0x Base)</option>
                <option value={30}>30d (1.1x Flexi)</option>
                <option value={15}>15d (1.2x Flexi)</option>
                <option value={7}>7d (1.3x Flexi)</option>
                <option value={2}>2d (1.4x Cap)</option>
              </select>
            </label>
          )}
          {estimate && (
            <span>
              <strong className="text-[#e3c28d]">{estimate.resolved_distance_km.toLocaleString()} km</strong> ·{' '}
              {distanceSourceLabel}
            </span>
          )}
        </div>
      </div>

      {/* Results State */}
      {errorMsg ? (
        <StatusBanner tone="danger">{errorMsg}</StatusBanner>
      ) : inputMode === 'route' && !hasRouteInputs ? (
        <div className="rounded-xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-6 text-center text-sm text-[#f5f3ef]/62">
          Enter an origin and destination station above (or switch to{' '}
          <button
            type="button"
            onClick={() => setInputMode('distance')}
            className="text-[#e3c28d] underline underline-offset-4 hover:text-[#f5f3ef] cursor-pointer"
          >
            By Distance (km)
          </button>
          ) to calculate indicative IRCA class fares.
        </div>
      ) : loading && !estimate ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ShimmerSkeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : estimate ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${estimate.category}-${estimate.quota}-${estimate.resolved_distance_km}-${estimate.passengers}-${estimate.days_ahead}`}
            initial={{ opacity: 0.45, y: 6 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: RG_EASE_SETTLE } }}
            className={`grid grid-cols-2 sm:grid-cols-3 ${
              compact ? 'lg:grid-cols-4' : 'lg:grid-cols-6'
            } gap-3`}
          >
            {estimate.classes.map((cls) => (
              <div
                key={cls.class_code}
                className="hg-ticket-stub rounded-xl pt-5 pb-3.5 px-3.5 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 font-mono text-[11px] tracking-[0.06em] text-[#5c574e]">
                    <span className="font-bold text-[#7c5319]">{cls.class_code}</span>
                    <span>{cls.is_ac ? 'AC · 5% GST' : 'NON-AC'}</span>
                  </div>
                  <div className="text-xs font-medium text-[#17161a]/85 truncate mt-0.5">
                    {cls.class_name}
                  </div>
                </div>

                <div>
                  <div className="font-serif text-2xl font-medium tabular-nums leading-none tracking-tight text-[#17161a]">
                    ~₹{cls.group_total.toLocaleString('en-IN')}
                  </div>
                  <div className="mt-1 text-[11px] font-mono tabular-nums text-[#5c574e]">
                    {passengers > 1
                      ? `Est. ₹${cls.per_passenger_total.toLocaleString('en-IN')} × ${passengers} pax`
                      : `Est. Base ₹${cls.base_fare}${
                          cls.quota_adjustment > 0
                            ? ` + ₹${cls.quota_adjustment}`
                            : cls.quota_adjustment < 0
                              ? ` - ₹${Math.abs(cls.quota_adjustment)}`
                              : ''
                        }${cls.gst_charge > 0 ? ` + ₹${cls.gst_charge} GST` : ''}`}
                  </div>
                </div>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
      ) : null}

      {/* Mandatory Disclosure Banner */}
      <StatusBanner
        tone="warning"
        actions={
          onLaunchRouteSearch && inputMode === 'route' && fromCode.trim() && toCode.trim() ? (
            <button
              type="button"
              onClick={() =>
                onLaunchRouteSearch({
                  from: fromCode.trim().toUpperCase(),
                  to: toCode.trim().toUpperCase(),
                  daysAhead: quota === 'TQ' ? 1 : daysAhead,
                  quota: quota === 'TQ' ? 'TQ' : 'GN'
                })
              }
              className="rg-cta inline-flex items-center gap-1.5 text-xs font-medium text-[#e3c28d] hover:text-[#f5f3ef] whitespace-nowrap cursor-pointer"
            >
              <span>
                Find trains ({fromCode.toUpperCase()} → {toCode.toUpperCase()})
              </span>
              <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
            </button>
          ) : undefined
        }
      >
        <strong>Estimated IRCA Model Only (0 Live IRCTC Fares):</strong>{' '}
        {estimate?.tariff_note ||
          'Figures use IRCA telescopic distance slabs, fixed reservation/superfast fees, and GST approximations. Exclude catering & IRCTC gateway charges; verify final fare at booking.'}
      </StatusBanner>
    </SurfaceSecondary>
  );
};
