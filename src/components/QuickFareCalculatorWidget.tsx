import React, { useEffect, useState } from 'react';
import { ArrowRight, Calculator, TrainFront, Users } from 'lucide-react';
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

const QUOTA_STUB_LABEL: Record<'GN' | 'TQ' | 'PT' | 'CURR', string> = {
  GN: 'GENERAL',
  TQ: 'TATKAL',
  PT: 'PREM. TATKAL',
  CURR: 'CURRENT -10%'
};

const TICKET_CLASS_THEME: Record<string, { bar: string; badge: string; stubBg: string; accent: string }> = {
  '1A': { bar: 'bg-[#880e4f]', badge: 'bg-[#880e4f]/10 text-[#880e4f] border-[#880e4f]/25', stubBg: 'bg-[#fdf2f8]', accent: 'text-[#880e4f]' },
  '2A': { bar: 'bg-[#0049ff]', badge: 'bg-blue-50 text-[#0049ff] border-blue-200', stubBg: 'bg-[#f4f7ff]', accent: 'text-[#0049ff]' },
  '3A': { bar: 'bg-[#0284c7]', badge: 'bg-sky-50 text-sky-700 border-sky-200', stubBg: 'bg-[#f0f9ff]', accent: 'text-sky-700' },
  '3E': { bar: 'bg-[#0d9488]', badge: 'bg-teal-50 text-teal-700 border-teal-200', stubBg: 'bg-[#f0fdfa]', accent: 'text-teal-700' },
  SL: { bar: 'bg-[#15803d]', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200', stubBg: 'bg-[#f0fdf4]', accent: 'text-emerald-800' },
  '2S': { bar: 'bg-[#475569]', badge: 'bg-slate-100 text-slate-700 border-slate-300', stubBg: 'bg-slate-50', accent: 'text-slate-700' },
  CC: { bar: 'bg-[#4338ca]', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200', stubBg: 'bg-[#eef2ff]', accent: 'text-indigo-700' },
  EC: { bar: 'bg-[#b45309]', badge: 'bg-amber-50 text-amber-800 border-amber-200', stubBg: 'bg-[#fffbeb]', accent: 'text-amber-800' }
};

const DEFAULT_TICKET_THEME = {
  bar: 'bg-[#0049ff]',
  badge: 'bg-blue-50 text-[#0049ff] border-blue-200',
  stubBg: 'bg-[#f4f7ff]',
  accent: 'text-[#0049ff]'
};

const BARCODE_WIDTHS = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3];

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Calculator className="w-4 h-4 text-[#0049ff] shrink-0" />
            <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#0f172a]">
              Quick multi-class <em className="italic text-[#0049ff]">fare</em> estimator
            </h2>
            <span className="font-mono text-xs text-[#0049ff]">· IRCA Modeled Estimate</span>
            <MethodologyHint
              label="About fare estimation methodology"
              detail="Fares are deterministically modeled from IRCA telescopic distance slabs, fixed reservation/superfast fees, dynamic Flexi/Tatkal rules, and 5% AC GST. They are NOT guaranteed live IRCTC booking prices."
            />
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Estimate indicative General, Tatkal, Premium Tatkal, and Current Booking fares across classes for 1–6 passengers.
          </p>
        </div>

        {/* Route vs Custom Distance Toggle */}
        <div className="inline-flex items-center gap-1 p-1 bg-slate-50 border border-slate-200/80 rounded-full self-start shrink-0">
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
                  active ? 'text-white' : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${instanceId}-fare-mode-lens`}
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#0049ff] rounded-full"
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
              <label htmlFor={`${instanceId}-fare-dist`} className="text-xs font-medium text-slate-600">
                Journey Distance
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#0049ff]">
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
                className="flex-1 accent-[#0049ff] cursor-pointer"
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
          <label htmlFor={`${instanceId}-fare-cat`} className="block text-xs font-medium text-slate-600 mb-1.5">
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
          <label htmlFor={`${instanceId}-fare-pax`} className="block text-xs font-medium text-slate-600 mb-1.5">
            Passengers
          </label>
          <div className="relative">
            <Users className="w-3.5 h-3.5 text-[#0049ff] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
        <div className="inline-flex flex-nowrap items-center gap-1 p-1 bg-slate-50 border border-slate-200/80 rounded-full max-w-full overflow-x-auto">
          {QUOTA_OPTIONS.map((q) => {
            const active = quota === q.id;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setQuota(q.id)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-white' : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${instanceId}-fare-quota-lens`}
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#0049ff] rounded-full"
                  />
                )}
                <span className="relative z-10">{q.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
          {isFlexiCategory && quota === 'GN' && (
            <label htmlFor={`${instanceId}-fare-advance`} className="inline-flex items-center gap-1.5 text-slate-800 font-sans">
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
              <strong className="text-[#0049ff]">{estimate.resolved_distance_km.toLocaleString()} km</strong> ·{' '}
              {distanceSourceLabel}
            </span>
          )}
        </div>
      </div>

      {/* Results State */}
      {errorMsg ? (
        <StatusBanner tone="danger">{errorMsg}</StatusBanner>
      ) : inputMode === 'route' && !hasRouteInputs ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-6 text-center text-sm text-slate-600">
          Enter an origin and destination station above (or switch to{' '}
          <button
            type="button"
            onClick={() => setInputMode('distance')}
            className="text-[#0049ff] underline underline-offset-4 hover:text-[#0f172a] cursor-pointer"
          >
            By Distance (km)
          </button>
          ) to calculate indicative IRCA class fares.
        </div>
      ) : loading && !estimate ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ShimmerSkeleton key={i} className="h-[156px] rounded-2xl" />
          ))}
        </div>
      ) : estimate ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${estimate.category}-${estimate.quota}-${estimate.resolved_distance_km}-${estimate.passengers}-${estimate.days_ahead}`}
            initial={{ opacity: 0.45, y: 6 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: RG_EASE_SETTLE } }}
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              compact ? 'xl:grid-cols-3' : 'lg:grid-cols-3'
            } gap-4`}
          >
            {estimate.classes.map((cls) => {
              const theme = TICKET_CLASS_THEME[cls.class_code] || DEFAULT_TICKET_THEME;
              const fromLabel = estimate.from_station?.code || (inputMode === 'route' ? fromCode.trim().toUpperCase() : '');
              const toLabel = estimate.to_station?.code || (inputMode === 'route' ? toCode.trim().toUpperCase() : '');
              const fixedFees = (cls.reservation_charge || 0) + (cls.superfast_charge || 0);

              return (
                <article
                  key={cls.class_code}
                  className="group relative flex flex-col sm:flex-row rounded-2xl bg-white border border-slate-200/90 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.12)] hover:shadow-[0_14px_28px_-12px_rgba(0,73,255,0.22)] hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 overflow-hidden"
                >
                  {/* Top / Left Class Color Accent Band */}
                  <span aria-hidden="true" className={`w-full h-1.5 sm:w-1.5 sm:h-auto shrink-0 ${theme.bar}`} />

                  {/* Main Ticket Body */}
                  <div className="flex-1 min-w-0 p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-bold tracking-wider rounded border ${theme.badge}`}
                          >
                            {cls.class_code}
                          </span>
                          <span className="text-[11px] font-mono font-medium uppercase tracking-wider text-slate-500">
                            {QUOTA_STUB_LABEL[estimate.quota]}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-[#0f172a] mt-1.5 truncate">
                          {cls.class_name}
                        </h3>
                      </div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 shrink-0 pt-0.5">
                        {cls.is_ac ? 'AC · 5% GST' : 'NON-AC'}
                      </span>
                    </div>

                    {/* Route Strip */}
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#0f172a]">
                      {fromLabel && toLabel ? (
                        <>
                          <span className="font-bold tracking-wide">{fromLabel}</span>
                          <span className="flex-1 flex items-center gap-1 min-w-0 text-slate-300">
                            <span className="flex-1 border-t border-dashed border-slate-300" />
                            <TrainFront className={`w-3.5 h-3.5 shrink-0 ${theme.accent}`} />
                            <span className="flex-1 border-t border-dashed border-slate-300" />
                          </span>
                          <span className="font-bold tracking-wide">{toLabel}</span>
                        </>
                      ) : (
                        <>
                          <TrainFront className={`w-3.5 h-3.5 shrink-0 ${theme.accent}`} />
                          <span className="font-semibold text-slate-700">
                            {estimate.resolved_distance_km.toLocaleString()} km
                          </span>
                          <span className="flex-1 border-t border-dashed border-slate-300" />
                          <span className="text-[10px] text-slate-500">SLAB</span>
                        </>
                      )}
                    </div>

                    {/* Itemized Fare Line */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                      <span>Base ₹{cls.base_fare.toLocaleString('en-IN')}</span>
                      {fixedFees > 0 && <span>· Fees ₹{fixedFees}</span>}
                      {cls.quota_adjustment > 0 && (
                        <span className="text-amber-700">· +₹{cls.quota_adjustment}</span>
                      )}
                      {cls.quota_adjustment < 0 && (
                        <span className="text-emerald-700">· -₹{Math.abs(cls.quota_adjustment)}</span>
                      )}
                      {cls.gst_charge > 0 && <span>· GST ₹{cls.gst_charge}</span>}
                    </div>
                  </div>

                  {/* Perforation Divider + Die-Cut Side Notches */}
                  <div
                    aria-hidden="true"
                    className="relative flex sm:flex-col items-center justify-center shrink-0"
                  >
                    <span className="block w-3 h-3 rounded-full bg-white border border-slate-200/90 -ml-1.5 sm:ml-0 sm:-mt-1.5 z-10 shadow-inner" />
                    <span className="flex-1 border-t sm:border-t-0 sm:border-l border-dashed border-slate-300 w-full sm:w-0 h-0 sm:h-full" />
                    <span className="block w-3 h-3 rounded-full bg-white border border-slate-200/90 -mr-1.5 sm:mr-0 sm:-mb-1.5 z-10 shadow-inner" />
                  </div>

                  {/* Right / Bottom Counterfoil Fare Stub */}
                  <div
                    className={`sm:w-[126px] shrink-0 px-4 py-3 sm:py-4 flex sm:flex-col items-center sm:items-end justify-between gap-2 ${theme.stubBg}`}
                  >
                    <div className="sm:text-right">
                      <div className="text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-500">
                        Est. Fare
                      </div>
                      <div className="font-mono text-2xl font-bold tabular-nums leading-tight tracking-tight text-[#0f172a] mt-0.5">
                        ~₹{cls.group_total.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                        {passengers > 1
                          ? `₹${cls.per_passenger_total.toLocaleString('en-IN')} × ${passengers} pax`
                          : 'per adult'}
                      </div>
                    </div>

                    {/* Minimal Transit Barcode Accent */}
                    <div aria-hidden="true" className="flex items-end gap-[2px] h-5 opacity-45">
                      {BARCODE_WIDTHS.map((w, idx) => (
                        <span
                          key={idx}
                          className="h-full rounded-[0.5px] bg-slate-800"
                          style={{ width: `${w}px` }}
                        />
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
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
              className="rg-cta inline-flex items-center gap-1.5 text-xs font-medium text-[#0049ff] hover:text-[#0f172a] whitespace-nowrap cursor-pointer"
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
