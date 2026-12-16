/**
 * Indian Railways 2026 Dynamic Booking-Window, Flexi-Fare, Tatkal Surge &
 * Seat Confirmation Probability Engine
 *
 * Models official Ministry of Railways / IRCA 2026 booking rules:
 *  - 60-day Advance Reservation Period (ARP — 2 months ahead)
 *  - Flexi-Fare slabs (+10% per 10% berths up to 1.4x cap) on Rajdhani,
 *    Shatabdi, and Duronto in 2A, 3A, CC, SL (1A and EC exempt)
 *  - Official Tatkal surcharges (1 day before departure — 10:00 AM AC / 11:00 AM Non-AC):
 *      2S: 10% of base (min ₹10, max ₹15)
 *      SL / CC: 30% of base (min ₹100, max ₹200)
 *      3A / 3E: 30% of base (min ₹300, max ₹400)
 *      2A / EC: 30% of base (min ₹400, max ₹500)
 *      1A: Tatkal NOT APPLICABLE per IR rules
 *  - Premium Tatkal dynamic demand surge on eligible reserved Express/Superfast trains
 *    (explicitly NOT applicable to Rajdhani, Shatabdi, Duronto, Vande Bharat, Garib Rath, or Unreserved)
 *  - Current Booking (0 days / <4 hrs before departure): 10% rebate on basic fare if seats remain
 *  - Strict Applicability Guard: Suburban / MMTS / Local / MEMU / DEMU / Ordinary Passenger / GN
 *    explicitly return UNRESERVED_ONLY (Advance Reservation & Tatkal Not Applicable).
 *
 * Seat Confirmation Probability is transparently modeled from real dataset signals:
 * booking horizon (days ahead), corridor station traffic density, train priority tier,
 * weekly frequency, journey distance, class capacity, and weekend demand factor.
 * Explicitly disclosed as a statistical demand estimate — NOT live IRCTC berth inventory.
 */

export type BookingApplicabilityMode =
  | 'UNRESERVED_ONLY'
  | 'FLEXI_FARE_RESERVED'
  | 'STANDARD_RESERVED';

export type ForecastQuota = 'GN' | 'TQ' | 'PT' | 'CURR';

export interface ClassFareForecast {
  class_code: string;
  passenger_class: string;
  base_fare: number;
  fixed_ancillary_charges: number;
  standard_general_total: number;
  selected_quota: ForecastQuota;
  dynamic_surcharge: number;
  estimated_total_fare: number;
  tatkal_fare: number | null;
  premium_tatkal_fare: number | null;
  current_booking_fare: number | null;
  early_60d_fare: number;
  fare_delta_vs_60d: number;
  flexi_applicable: boolean;
  tatkal_applicable: boolean;
  premium_tatkal_applicable: boolean;
  confirmation_chance_pct: number;
  early_60d_chance_pct: number;
  tatkal_chance_pct: number | null;
  expected_status:
    | 'Walk-in Unreserved'
    | 'High CNF'
    | 'Likely CNF'
    | 'RAC / Borderline'
    | 'Waitlist Risk'
    | 'Tatkal Rush Window'
    | 'Quota Not Applicable';
  applicability_note: string;
  fare_basis: string;
}

export interface HorizonComparisonPoint {
  days_ahead: number;
  label: string;
  quota: ForecastQuota;
  applicable: boolean;
  representative_class: string;
  estimated_fare: number | null;
  confirmation_chance_pct: number | null;
  expected_status: string;
}

export interface TrainFareForecastResponse {
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  origin_code: string;
  destination_code: string;
  journey_distance_km: number | null;
  days_ahead: number;
  requested_quota: ForecastQuota;
  effective_quota: ForecastQuota;
  is_weekend_travel: boolean;
  arp_max_days: number;
  applicability_mode: BookingApplicabilityMode;
  applicability_headline: string;
  applicability_detail: string;
  corridor_demand_tier: 'VERY_HIGH' | 'HIGH' | 'MODERATE' | 'LOW';
  demand_signals: {
    origin_daily_trains: number;
    dest_daily_trains: number;
    weekly_frequency_days: number;
    train_tier_weight: string;
  };
  classes: ClassFareForecast[];
  horizon_comparison: HorizonComparisonPoint[];
  methodology_disclosure: string;
}

const FLEXI_TRAIN_TYPES = new Set(['Rajdhani', 'Shatabdi', 'Duronto']);
const NO_PREMIUM_TATKAL_TYPES = new Set([
  'Rajdhani',
  'Shatabdi',
  'Duronto',
  'Vande Bharat',
  'Vande Bharat Sleeper',
  'Namo Bharat Rapid Rail',
  'Garib Rath',
  'Suburban',
  'MEMU',
  'DEMU',
  'Passenger'
]);

const UNRESERVED_TRAIN_TYPES = new Set(['Suburban', 'MEMU', 'DEMU', 'Passenger']);

const CLASS_NAMES: Record<string, string> = {
  '1A': 'First AC (1A)',
  '2A': 'AC 2 Tier (2A)',
  '3A': 'AC 3 Tier (3A)',
  '3E': 'AC 3 Economy (3E)',
  CC: 'AC Chair Car (CC)',
  EC: 'Executive Chair Car (EC)',
  SL: 'Sleeper (SL)',
  '2S': 'Second Sitting (2S)',
  GN: 'Unreserved General (UTS)'
};

function round5(n: number): number {
  return Math.max(5, Math.round(n / 5) * 5);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/**
 * Official Indian Railways Tatkal charge formula on basic fare
 */
export function computeOfficialTatkalCharge(classCode: string, baseFare: number): number | null {
  const c = classCode.toUpperCase();
  if (c === '1A' || c === 'GN' || c === 'UR' || c === 'FC') return null;
  if (c === '2S') return round5(clamp(baseFare * 0.1, 10, 15));
  if (c === 'SL') return round5(clamp(baseFare * 0.3, 100, 200));
  if (c === 'CC') return round5(clamp(baseFare * 0.3, 100, 200));
  if (c === '3A' || c === '3E') return round5(clamp(baseFare * 0.3, 300, 400));
  if (c === '2A' || c === 'EC') return round5(clamp(baseFare * 0.3, 400, 500));
  return null;
}

/**
 * Compute Flexi-Fare slab multiplier (1.0x at 60d -> up to 1.4x near departure)
 * Applies ONLY to Rajdhani, Shatabdi, Duronto in 2A, 3A, CC, SL (NOT 1A or EC).
 */
function computeFlexiMultiplier(daysAhead: number, demandScore: number): number {
  // Demand score 0..1 shifts how quickly 10% berth slabs fill up
  if (daysAhead >= 50) return 1.0;
  if (daysAhead >= 38) return demandScore >= 0.7 ? 1.1 : 1.0;
  if (daysAhead >= 25) return demandScore >= 0.65 ? 1.2 : 1.1;
  if (daysAhead >= 14) return demandScore >= 0.6 ? 1.3 : 1.2;
  if (daysAhead >= 5) return demandScore >= 0.5 ? 1.4 : 1.3;
  return 1.4;
}

/**
 * Synthesize realistic IRCA base+ancillary fare rows for trains lacking precomputed fares
 * (e.g. Unreserved Suburban/Passenger/MEMU/DEMU or newly added trains with known distance)
 */
function buildFallbackFareRows(train: any, km: number | null): Array<{
  class_code: string;
  passenger_class: string;
  base_fare: number;
  fixed_ancillary: number;
  total_fare: number;
  fare_basis: string;
}> {
  const dist = Math.max(10, km || 45);
  const isUnreserved =
    train.service_type === 'LOCAL_SUBURBAN' || UNRESERVED_TRAIN_TYPES.has(train.train_type);

  if (isUnreserved) {
    // Official Indian Railways Ordinary / Suburban UTS telescopic slab
    const base =
      dist <= 15
        ? 5
        : dist <= 45
        ? 10
        : dist <= 75
        ? 15
        : dist <= 115
        ? 25
        : dist <= 165
        ? 35
        : round5(10 + dist * 0.22);
    const rows = [
      {
        class_code: 'GN',
        passenger_class: 'Unreserved General (UTS)',
        base_fare: base,
        fixed_ancillary: 0,
        total_fare: base,
        fare_basis: 'IRCA_UTS_UNRESERVED_SLAB'
      }
    ];
    if (train.train_type === 'Suburban') {
      const fcBase = round5(Math.max(25, base * 4.2));
      rows.push({
        class_code: 'FC',
        passenger_class: 'Suburban First Class (Unreserved)',
        base_fare: fcBase,
        fixed_ancillary: 0,
        total_fare: fcBase,
        fare_basis: 'IRCA_SUBURBAN_FC_SLAB'
      });
    }
    return rows;
  }

  const classes: string[] =
    Array.isArray(train.classes) && train.classes.length > 0
      ? train.classes.filter((c: string) => c && CLASS_NAMES[c])
      : ['SL', '3A', '2A'];
  const effectiveClasses = classes.length > 0 ? classes : ['SL', '3A', '2A'];

  const isSuperfast = /superfast|rajdhani|shatabdi|duronto|vande|tejas|humsafar/i.test(
    `${train.train_type} ${train.train_name}`
  );
  const isVB = /vande bharat/i.test(`${train.train_type} ${train.train_name}`);

  const ratePerKm: Record<string, number> = {
    GN: 0.28,
    '2S': 0.36,
    SL: 0.62,
    CC: isVB ? 2.15 : 1.55,
    '3E': 1.48,
    '3A': 1.65,
    '2A': 2.38,
    '1A': 3.95,
    EC: isVB ? 3.85 : 3.1
  };
  const resFee: Record<string, number> = {
    GN: 0,
    '2S': 15,
    SL: 20,
    CC: 40,
    '3E': 40,
    '3A': 40,
    '2A': 50,
    '1A': 60,
    EC: 60
  };
  const sfFee: Record<string, number> = {
    GN: 0,
    '2S': 15,
    SL: 30,
    CC: 45,
    '3E': 45,
    '3A': 45,
    '2A': 45,
    '1A': 75,
    EC: 75
  };

  return effectiveClasses.map((cc) => {
    const base = round5(Math.max(cc === 'GN' ? 15 : 60, dist * (ratePerKm[cc] ?? 0.65)));
    const rFee = resFee[cc] ?? 20;
    const sFee = isSuperfast ? sfFee[cc] ?? 30 : 0;
    const isAc = ['1A', '2A', '3A', '3E', 'CC', 'EC'].includes(cc);
    const gst = isAc ? Math.round((base + rFee + sFee) * 0.05) : 0;
    const anc = rFee + sFee + gst;
    return {
      class_code: cc,
      passenger_class: CLASS_NAMES[cc] || cc,
      base_fare: base,
      fixed_ancillary: anc,
      total_fare: round5(base + anc),
      fare_basis: 'IRCA_DISTANCE_TARIFF_MODEL'
    };
  });
}

function classifyStatus(
  pct: number,
  quota: ForecastQuota,
  isUnreserved: boolean
): ClassFareForecast['expected_status'] {
  if (isUnreserved) return 'Walk-in Unreserved';
  if (quota === 'TQ' || quota === 'PT') {
    if (pct >= 52) return 'Likely CNF';
    if (pct >= 32) return 'Tatkal Rush Window';
    return 'Waitlist Risk';
  }
  if (pct >= 80) return 'High CNF';
  if (pct >= 58) return 'Likely CNF';
  if (pct >= 35) return 'RAC / Borderline';
  return 'Waitlist Risk';
}

function estimateConfirmationPct(params: {
  daysAhead: number;
  quota: ForecastQuota;
  classCode: string;
  demandScore: number; // 0.15 (quiet) .. 0.95 (trunk metro peak)
  weeklyDays: number;
  isWeekend: boolean;
  isSpecial: boolean;
}): number {
  const { daysAhead, quota, classCode, demandScore, weeklyDays, isWeekend, isSpecial } = params;
  const c = classCode.toUpperCase();

  if (c === 'GN' || c === 'UR') return 100;

  // Base capacity / sellout resistance by class (SL/3A/3E sell out fastest; 1A/EC retain seats longer)
  const classShift: Record<string, number> = {
    '1A': 12,
    EC: 11,
    '2A': 4,
    CC: 2,
    '2S': -2,
    '3E': -4,
    '3A': -5,
    SL: -9
  };
  const cShift = classShift[c] ?? 0;

  // Weekly / bi-weekly trains fill much faster than daily trains
  const freqPenalty = weeklyDays <= 1 ? 11 : weeklyDays <= 2 ? 7 : weeklyDays <= 4 ? 3 : 0;
  const weekendPenalty = isWeekend ? 7 : 0;
  const specialBonus = isSpecial ? 6 : 0;

  if (quota === 'TQ') {
    // Tatkal opens 1 day prior at 10 AM (AC) / 11 AM (Non-AC) — high competition
    const baseTatkal = 54 - demandScore * 28 + cShift * 0.65 - freqPenalty * 0.45 - weekendPenalty * 0.7 + specialBonus * 0.5;
    return Math.round(clamp(baseTatkal, 12, 74));
  }

  if (quota === 'PT') {
    // Premium Tatkal costs more dynamically -> meaningfully higher confirmation probability than regular Tatkal
    const basePT = 70 - demandScore * 24 + cShift * 0.6 - freqPenalty * 0.35 - weekendPenalty * 0.5;
    return Math.round(clamp(basePT, 26, 86));
  }

  if (quota === 'CURR' || daysAhead === 0) {
    // Current booking (after chart prep, <4h before departure)
    const baseCurr = 36 - demandScore * 26 + cShift * 0.9 - weekendPenalty * 0.6 + specialBonus;
    return Math.round(clamp(baseCurr, 6, 68));
  }

  // General Quota across 1..60 days (2 months ARP)
  // Smooth logarithmic curve: 60d -> high, 30d -> moderate-high, 14d -> moderate, 2-7d -> tight
  const d = clamp(daysAhead, 1, 60);
  const horizonRatio = Math.log1p(d) / Math.log1p(60); // 0.17 at 1d, 0.50 at 7d, 0.66 at 14d, 0.84 at 30d, 1.0 at 60d
  const raw =
    20 +
    horizonRatio * 74 -
    demandScore * (1 - horizonRatio * 0.48) * 38 +
    cShift -
    freqPenalty * (1.05 - horizonRatio * 0.35) -
    weekendPenalty +
    specialBonus;

  return Math.round(clamp(raw, 8, 97));
}

export function computeTrainFareForecast(params: {
  train: any;
  fares: any[];
  originStation: any | null;
  destStation: any | null;
  daysAhead?: number;
  quota?: ForecastQuota;
  isWeekend?: boolean;
}): TrainFareForecastResponse {
  const { train, fares, originStation, destStation } = params;
  const daysAhead = clamp(
    Number.isFinite(params.daysAhead) ? Math.round(params.daysAhead!) : 30,
    0,
    60
  );
  const isWeekend = Boolean(params.isWeekend);
  const requestedQuota: ForecastQuota = params.quota || (daysAhead === 1 ? 'TQ' : daysAhead === 0 ? 'CURR' : 'GN');

  const isUnreservedTrain =
    train.service_type === 'LOCAL_SUBURBAN' ||
    UNRESERVED_TRAIN_TYPES.has(train.train_type) ||
    (Array.isArray(train.classes) &&
      train.classes.length > 0 &&
      train.classes.every((c: string) => c === 'GN' || c === 'UR'));

  const isFlexiTrain = !isUnreservedTrain && FLEXI_TRAIN_TYPES.has(train.train_type);
  const premiumTatkalTrainEligible =
    !isUnreservedTrain && !NO_PREMIUM_TATKAL_TYPES.has(train.train_type);

  const applicabilityMode: BookingApplicabilityMode = isUnreservedTrain
    ? 'UNRESERVED_ONLY'
    : isFlexiTrain
    ? 'FLEXI_FARE_RESERVED'
    : 'STANDARD_RESERVED';

  // Compute corridor demand score from REAL dataset signals
  const origTraffic = originStation?.scheduled_train_count ?? 40;
  const destTraffic = destStation?.scheduled_train_count ?? 40;
  const avgHubTraffic = (origTraffic + destTraffic) / 2;
  const hubFactor = clamp(Math.log1p(avgHubTraffic) / Math.log1p(450), 0.15, 1.0);

  const tierFactor =
    train.train_type === 'Rajdhani' || train.train_type === 'Vande Bharat' || train.train_type === 'Vande Bharat Sleeper'
      ? 0.92
      : train.train_type === 'Shatabdi' || train.train_type === 'Duronto' || train.train_type === 'Tejas'
      ? 0.85
      : train.train_type === 'Superfast' || train.train_type === 'Amrit Bharat' || train.train_type === 'Humsafar'
      ? 0.72
      : train.train_type === 'Express' || train.train_type === 'Mail' || train.train_type === 'Garib Rath'
      ? 0.62
      : train.train_type === 'Special'
      ? 0.52
      : 0.35;

  const distFactor = clamp(((train.total_distance_km || 350) / 1400) * 0.25, 0.04, 0.25);
  const demandScore = clamp(hubFactor * 0.45 + tierFactor * 0.4 + distFactor, 0.18, 0.95);
  const corridorDemandTier =
    demandScore >= 0.76
      ? 'VERY_HIGH'
      : demandScore >= 0.58
      ? 'HIGH'
      : demandScore >= 0.38
      ? 'MODERATE'
      : 'LOW';

  const weeklyDays = Array.isArray(train.operating_days) && train.operating_days.length > 0
    ? train.operating_days.length
    : 7;
  const isSpecial = train.service_type === 'SPECIAL' || train.train_type === 'Special';

  // Effective quota normalization
  let effectiveQuota: ForecastQuota = requestedQuota;
  if (isUnreservedTrain) effectiveQuota = 'GN';
  else if (requestedQuota === 'PT' && !premiumTatkalTrainEligible) effectiveQuota = 'TQ';

  // Prepare base fare rows from persisted records (filtering out UNAVAILABLE audit markers) or fallback IRCA model
  const validPersisted = (fares || []).filter((f) => f && f.fare_type !== 'UNAVAILABLE' && f.total_fare > 0);
  const baseRows =
    validPersisted.length > 0
      ? validPersisted.map((f) => ({
          class_code: String(f.class_code || 'SL').toUpperCase(),
          passenger_class: f.passenger_class || CLASS_NAMES[f.class_code] || f.class_code,
          base_fare: Number(f.base_fare) || Math.round(Number(f.total_fare) * 0.82),
          fixed_ancillary: Math.max(0, Number(f.total_fare) - (Number(f.base_fare) || 0)),
          total_fare: Number(f.total_fare),
          fare_basis: f.fare_type === 'APPROXIMATE_FARE' ? 'PUBLISHED_2026_BENCHMARK' : 'IRCA_DISTANCE_TARIFF_MODEL'
        }))
      : buildFallbackFareRows(train, train.total_distance_km);

  const flexiMult = computeFlexiMultiplier(daysAhead, demandScore);

  const classForecasts: ClassFareForecast[] = baseRows.map((row) => {
    const cc = row.class_code;
    const isUnresClass = isUnreservedTrain || cc === 'GN' || cc === 'UR' || cc === 'FC';
    const flexiApplicable =
      !isUnresClass && isFlexiTrain && ['2A', '3A', 'CC', 'SL'].includes(cc);

    const tatkalSurcharge = isUnresClass ? null : computeOfficialTatkalCharge(cc, row.base_fare);
    const tatkalApplicable = tatkalSurcharge !== null;
    const ptApplicable = tatkalApplicable && premiumTatkalTrainEligible;

    const isAc = ['1A', '2A', '3A', '3E', 'CC', 'EC'].includes(cc);
    const gstFactor = isAc ? 1.05 : 1.0;

    // Early 60-day fare (baseline General Quota at ARP opening)
    const early60dFare = row.total_fare;

    // Tatkal & Premium Tatkal totals
    const tatkalFare =
      tatkalApplicable && tatkalSurcharge !== null
        ? round5(row.total_fare + tatkalSurcharge * gstFactor)
        : null;

    // Premium Tatkal dynamic surge rises with corridor demand (45% to 95% above Tatkal surcharge + dynamic base lift)
    const ptDynamicLift = round5(row.base_fare * (0.28 + demandScore * 0.42));
    const premiumTatkalFare =
      ptApplicable && tatkalFare !== null
        ? round5(tatkalFare + ptDynamicLift * gstFactor)
        : null;

    // Current booking (10% discount on basic fare if vacant berths remain after chart prep)
    const currentBookingFare = isUnresClass
      ? row.total_fare
      : round5(Math.max(row.total_fare - row.base_fare * 0.1, row.total_fare * 0.85));

    // Selected horizon + quota calculation
    let dynamicSurcharge = 0;
    let estimatedTotal = row.total_fare;
    let activeQuota: ForecastQuota = effectiveQuota;
    let chancePct: number;
    let applicabilityNote: string;

    if (isUnresClass) {
      activeQuota = 'GN';
      estimatedTotal = row.total_fare;
      chancePct = 100;
      applicabilityNote = 'Unreserved UTS walk-in ticket — advance booking & Tatkal not applicable.';
    } else if (effectiveQuota === 'TQ') {
      if (!tatkalApplicable || tatkalFare === null) {
        activeQuota = 'GN';
        estimatedTotal = row.total_fare;
        chancePct = estimateConfirmationPct({
          daysAhead: Math.max(1, daysAhead),
          quota: 'GN',
          classCode: cc,
          demandScore,
          weeklyDays,
          isWeekend,
          isSpecial
        });
        applicabilityNote =
          cc === '1A'
            ? 'Tatkal quota is NOT applicable in First AC (1A) on Indian Railways; General Quota shown.'
            : 'Tatkal quota not applicable for this class; General Quota shown.';
      } else {
        dynamicSurcharge = tatkalFare - row.total_fare;
        estimatedTotal = tatkalFare;
        chancePct = estimateConfirmationPct({
          daysAhead: 1,
          quota: 'TQ',
          classCode: cc,
          demandScore,
          weeklyDays,
          isWeekend,
          isSpecial
        });
        applicabilityNote = isAc
          ? 'Tatkal opens 10:00 AM IST one day before journey (30% slab cap applied).'
          : 'Tatkal opens 11:00 AM IST one day before journey (official IR slab cap applied).';
      }
    } else if (effectiveQuota === 'PT') {
      if (!ptApplicable || premiumTatkalFare === null) {
        activeQuota = tatkalApplicable ? 'TQ' : 'GN';
        estimatedTotal = tatkalFare ?? row.total_fare;
        dynamicSurcharge = estimatedTotal - row.total_fare;
        chancePct = estimateConfirmationPct({
          daysAhead: 1,
          quota: activeQuota,
          classCode: cc,
          demandScore,
          weeklyDays,
          isWeekend,
          isSpecial
        });
        applicabilityNote =
          'Premium Tatkal not offered on this train/class; showing best available near-departure quota.';
      } else {
        dynamicSurcharge = premiumTatkalFare - row.total_fare;
        estimatedTotal = premiumTatkalFare;
        chancePct = estimateConfirmationPct({
          daysAhead: 1,
          quota: 'PT',
          classCode: cc,
          demandScore,
          weeklyDays,
          isWeekend,
          isSpecial
        });
        applicabilityNote =
          'Dynamic Premium Tatkal surge (+demand multiplier) — higher confirmation odds than standard Tatkal.';
      }
    } else if (effectiveQuota === 'CURR' || daysAhead === 0) {
      activeQuota = 'CURR';
      estimatedTotal = currentBookingFare;
      dynamicSurcharge = currentBookingFare - row.total_fare;
      chancePct = estimateConfirmationPct({
        daysAhead: 0,
        quota: 'CURR',
        classCode: cc,
        demandScore,
        weeklyDays,
        isWeekend,
        isSpecial
      });
      applicabilityNote =
        'Current Booking (<4 hrs pre-departure): 10% base rebate ONLY if vacant seats remain after chart prep.';
    } else {
      // General Quota (1..60 days)
      activeQuota = 'GN';
      if (flexiApplicable && flexiMult > 1.0) {
        const extraBase = Math.round(row.base_fare * (flexiMult - 1));
        dynamicSurcharge = round5(extraBase * gstFactor);
        estimatedTotal = round5(row.total_fare + dynamicSurcharge);
        applicabilityNote = `Flexi-Fare active (${Math.round(flexiMult * 100)}% base slab at ${daysAhead}d out; 1.0x at 60d ARP).`;
      } else if (isFlexiTrain && (cc === '1A' || cc === 'EC')) {
        applicabilityNote = `Exempt from Flexi-Fare (${cc} fixed General tariff across 60-day ARP).`;
      } else {
        applicabilityNote = `Fixed General Quota tariff across 60-day ARP; seat availability tightens as departure nears.`;
      }
      chancePct = estimateConfirmationPct({
        daysAhead,
        quota: 'GN',
        classCode: cc,
        demandScore,
        weeklyDays,
        isWeekend,
        isSpecial
      });
    }

    const early60dChance = isUnresClass
      ? 100
      : estimateConfirmationPct({
          daysAhead: 60,
          quota: 'GN',
          classCode: cc,
          demandScore,
          weeklyDays,
          isWeekend,
          isSpecial
        });

    const tatkalChance =
      tatkalApplicable && !isUnresClass
        ? estimateConfirmationPct({
            daysAhead: 1,
            quota: 'TQ',
            classCode: cc,
            demandScore,
            weeklyDays,
            isWeekend,
            isSpecial
          })
        : null;

    return {
      class_code: cc,
      passenger_class: row.passenger_class,
      base_fare: row.base_fare,
      fixed_ancillary_charges: row.fixed_ancillary,
      standard_general_total: row.total_fare,
      selected_quota: activeQuota,
      dynamic_surcharge: dynamicSurcharge,
      estimated_total_fare: estimatedTotal,
      tatkal_fare: tatkalFare,
      premium_tatkal_fare: premiumTatkalFare,
      current_booking_fare: currentBookingFare,
      early_60d_fare: early60dFare,
      fare_delta_vs_60d: estimatedTotal - early60dFare,
      flexi_applicable: flexiApplicable,
      tatkal_applicable: tatkalApplicable,
      premium_tatkal_applicable: ptApplicable,
      confirmation_chance_pct: chancePct,
      early_60d_chance_pct: early60dChance,
      tatkal_chance_pct: tatkalChance,
      expected_status: classifyStatus(chancePct, activeQuota, isUnresClass),
      applicability_note: applicabilityNote,
      fare_basis: row.fare_basis
    };
  });

  // Pick a representative class (prefer 3A -> CC -> SL -> 2A -> first) for the 60d-vs-Tatkal horizon curve
  const repClass =
    classForecasts.find((c) => c.class_code === '3A') ||
    classForecasts.find((c) => c.class_code === 'CC') ||
    classForecasts.find((c) => c.class_code === 'SL') ||
    classForecasts.find((c) => c.class_code === '2A') ||
    classForecasts[0];

  const horizonComparison: HorizonComparisonPoint[] = [];
  if (repClass) {
    const repRow = baseRows.find((r) => r.class_code === repClass.class_code) || baseRows[0];
    const isAc = ['1A', '2A', '3A', '3E', 'CC', 'EC'].includes(repClass.class_code);
    const gstFactor = isAc ? 1.05 : 1.0;

    if (isUnreservedTrain) {
      horizonComparison.push({
        days_ahead: 0,
        label: 'Walk-in UTS Ticket (Any Day)',
        quota: 'GN',
        applicable: true,
        representative_class: repClass.class_code,
        estimated_fare: repClass.standard_general_total,
        confirmation_chance_pct: 100,
        expected_status: 'Walk-in Unreserved'
      });
    } else {
      const gnHorizons = [
        { d: 60, label: '60d (2 Months Ahead)' },
        { d: 30, label: '30d (1 Month Ahead)' },
        { d: 14, label: '14d (2 Weeks Ahead)' },
        { d: 7, label: '7d (1 Week Ahead)' }
      ];
      for (const h of gnHorizons) {
        const fm = repClass.flexi_applicable ? computeFlexiMultiplier(h.d, demandScore) : 1.0;
        const extra = fm > 1.0 ? round5(repRow.base_fare * (fm - 1) * gstFactor) : 0;
        const pct = estimateConfirmationPct({
          daysAhead: h.d,
          quota: 'GN',
          classCode: repClass.class_code,
          demandScore,
          weeklyDays,
          isWeekend,
          isSpecial
        });
        horizonComparison.push({
          days_ahead: h.d,
          label: h.label,
          quota: 'GN',
          applicable: true,
          representative_class: repClass.class_code,
          estimated_fare: round5(repRow.total_fare + extra),
          confirmation_chance_pct: pct,
          expected_status: classifyStatus(pct, 'GN', false)
        });
      }

      // 1-day Tatkal
      horizonComparison.push({
        days_ahead: 1,
        label: '1d (Tatkal Quota)',
        quota: 'TQ',
        applicable: repClass.tatkal_applicable,
        representative_class: repClass.class_code,
        estimated_fare: repClass.tatkal_fare,
        confirmation_chance_pct: repClass.tatkal_chance_pct,
        expected_status: repClass.tatkal_applicable
          ? classifyStatus(repClass.tatkal_chance_pct || 30, 'TQ', false)
          : 'Quota Not Applicable'
      });

      // 1-day Premium Tatkal (only if applicable)
      if (repClass.premium_tatkal_applicable && repClass.premium_tatkal_fare !== null) {
        const ptPct = estimateConfirmationPct({
          daysAhead: 1,
          quota: 'PT',
          classCode: repClass.class_code,
          demandScore,
          weeklyDays,
          isWeekend,
          isSpecial
        });
        horizonComparison.push({
          days_ahead: 1,
          label: '1d (Premium Tatkal Surge)',
          quota: 'PT',
          applicable: true,
          representative_class: repClass.class_code,
          estimated_fare: repClass.premium_tatkal_fare,
          confirmation_chance_pct: ptPct,
          expected_status: classifyStatus(ptPct, 'PT', false)
        });
      }

      // Same-day Current Booking
      const currPct = estimateConfirmationPct({
        daysAhead: 0,
        quota: 'CURR',
        classCode: repClass.class_code,
        demandScore,
        weeklyDays,
        isWeekend,
        isSpecial
      });
      horizonComparison.push({
        days_ahead: 0,
        label: 'Same Day (Current Booking)',
        quota: 'CURR',
        applicable: true,
        representative_class: repClass.class_code,
        estimated_fare: repClass.current_booking_fare,
        confirmation_chance_pct: currPct,
        expected_status: classifyStatus(currPct, 'CURR', false)
      });
    }
  }

  const applicabilityHeadline =
    applicabilityMode === 'UNRESERVED_ONLY'
      ? 'Unreserved UTS Service — Advance Booking & Tatkal Not Applicable'
      : applicabilityMode === 'FLEXI_FARE_RESERVED'
      ? 'Flexi-Fare + Tatkal Eligible (60-Day ARP · 1A/EC Fixed Base · No Premium Tatkal)'
      : premiumTatkalTrainEligible
      ? 'Reserved Service — 60-Day ARP · Fixed General Fare · Tatkal & Premium Tatkal Eligible'
      : 'Reserved Service — 60-Day ARP · Fixed General Fare · Tatkal Eligible (No Premium Tatkal)';

  const applicabilityDetail =
    applicabilityMode === 'UNRESERVED_ONLY'
      ? `${train.train_type} services operate on flat unreserved walk-in tickets (UTS/station counter). Dynamic Flexi-Fare, 60-day advance reservation, and Tatkal quotas do not apply to this train.`
      : applicabilityMode === 'FLEXI_FARE_RESERVED'
      ? `Booking 60 days (2 months) ahead locks 1.0x base fare and highest confirmation odds. As berths fill closer to departure, Flexi-Fare rises up to 1.4x in 2A/3A/CC/SL (1A & EC excluded), and Tatkal adds official IR surcharges 1 day prior (except 1A).`
      : `General Quota fares remain fixed from 60 days to 2 days ahead while confirmation odds fall as departure nears. One day before departure, Tatkal adds official IR surcharges (10%–30% capped by class; 1A excluded)${
          premiumTatkalTrainEligible ? ', and Premium Tatkal applies dynamic surge pricing for higher confirmation odds.' : '.'
        }`;

  return {
    train_number: train.train_number,
    train_name: train.train_name,
    train_type: train.train_type,
    service_type: train.service_type,
    origin_code: train.origin_code,
    destination_code: train.destination_code,
    journey_distance_km: train.total_distance_km ?? null,
    days_ahead: daysAhead,
    requested_quota: requestedQuota,
    effective_quota: effectiveQuota,
    is_weekend_travel: isWeekend,
    arp_max_days: isUnreservedTrain ? 0 : 60,
    applicability_mode: applicabilityMode,
    applicability_headline: applicabilityHeadline,
    applicability_detail: applicabilityDetail,
    corridor_demand_tier: corridorDemandTier,
    demand_signals: {
      origin_daily_trains: origTraffic,
      dest_daily_trains: destTraffic,
      weekly_frequency_days: weeklyDays,
      train_tier_weight: train.train_type
    },
    classes: classForecasts,
    horizon_comparison: horizonComparison,
    methodology_disclosure:
      'Booking-window fares and seat confirmation percentages are modeled from official Indian Railways 2026 rules (60-day ARP, Flexi-Fare slabs, IR Tatkal caps) and dataset demand signals (corridor hub density, train tier, weekly frequency). Not live IRCTC berth inventory.'
  };
}
