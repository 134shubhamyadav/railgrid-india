import { computeOfficialTatkalCharge, type ForecastQuota } from './fareForecastService.ts';

export interface QuickFareStationRef {
  station_code: string;
  station_name: string;
  railway_zone_code: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface QuickFareDeps {
  stationByCode: Map<string, QuickFareStationRef>;
  trainByNumber: Map<string, { total_distance_km: number | null }>;
  trainsAtStation: Map<string, Array<{ train_number: string; stopIndex: number }>>;
  routesByTrain: Record<string, Array<{ code: string }>>;
  expandStationAliases: (code: string) => string[];
  haversineKm: (lat1: number, lon1: number, lat2: number, lon2: number) => number;
}

export interface QuickFareInput {
  fromCode: string;
  toCode: string;
  manualDist: number;
  manualOverride: boolean;
  category: string;
  quota: ForecastQuota;
  passengers: number;
  daysAhead: number;
}

interface CategorySpec {
  label: string;
  classes: string[];
  superfast: boolean;
  flexi: boolean;
  rateMultiplier: number;
  noPremiumTatkal: boolean;
}

const CATEGORY_SPECS: Record<string, CategorySpec> = {
  SUPERFAST: {
    label: 'Superfast Express',
    classes: ['1A', '2A', '3A', '3E', 'SL', '2S'],
    superfast: true,
    flexi: false,
    rateMultiplier: 1.0,
    noPremiumTatkal: false
  },
  MAIL_EXPRESS: {
    label: 'Mail / Express',
    classes: ['1A', '2A', '3A', '3E', 'SL', '2S'],
    superfast: false,
    flexi: false,
    rateMultiplier: 1.0,
    noPremiumTatkal: false
  },
  RAJDHANI: {
    label: 'Rajdhani Express',
    classes: ['1A', '2A', '3A'],
    superfast: true,
    flexi: true,
    rateMultiplier: 1.18,
    noPremiumTatkal: true
  },
  SHATABDI: {
    label: 'Shatabdi Express',
    classes: ['EC', 'CC'],
    superfast: true,
    flexi: true,
    rateMultiplier: 1.22,
    noPremiumTatkal: true
  },
  VANDE_BHARAT: {
    label: 'Vande Bharat Express',
    classes: ['EC', 'CC'],
    superfast: true,
    flexi: false,
    rateMultiplier: 1.32,
    noPremiumTatkal: true
  },
  VANDE_BHARAT_SLEEPER: {
    label: 'Vande Bharat Sleeper',
    classes: ['1A', '2A', '3A'],
    superfast: true,
    flexi: false,
    rateMultiplier: 1.28,
    noPremiumTatkal: true
  },
  DURONTO: {
    label: 'Duronto Express',
    classes: ['1A', '2A', '3A', 'SL'],
    superfast: true,
    flexi: true,
    rateMultiplier: 1.15,
    noPremiumTatkal: true
  },
  AMRIT_BHARAT: {
    label: 'Amrit Bharat Express',
    classes: ['SL', '2S'],
    superfast: false,
    flexi: false,
    rateMultiplier: 1.06,
    noPremiumTatkal: true
  }
};

const CLASS_TARIFFS: Record<
  string,
  { name: string; ratePerKm: number; minBase: number; resCharge: number; sfCharge: number; isAc: boolean }
> = {
  '1A': { name: 'First AC', ratePerKm: 2.85, minBase: 480, resCharge: 60, sfCharge: 75, isAc: true },
  '2A': { name: 'AC 2 Tier', ratePerKm: 1.62, minBase: 280, resCharge: 50, sfCharge: 45, isAc: true },
  '3A': { name: 'AC 3 Tier', ratePerKm: 1.14, minBase: 200, resCharge: 40, sfCharge: 45, isAc: true },
  '3E': { name: 'AC 3 Economy', ratePerKm: 1.03, minBase: 185, resCharge: 40, sfCharge: 45, isAc: true },
  EC: { name: 'Executive Chair Car', ratePerKm: 2.35, minBase: 410, resCharge: 60, sfCharge: 75, isAc: true },
  CC: { name: 'AC Chair Car', ratePerKm: 1.22, minBase: 215, resCharge: 40, sfCharge: 45, isAc: true },
  SL: { name: 'Sleeper', ratePerKm: 0.44, minBase: 115, resCharge: 20, sfCharge: 30, isAc: false },
  '2S': { name: 'Second Sitting', ratePerKm: 0.28, minBase: 45, resCharge: 15, sfCharge: 15, isAc: false }
};

function round5(n: number): number {
  return Math.max(5, Math.round(n / 5) * 5);
}

export function computeQuickFareEstimate(input: QuickFareInput, deps: QuickFareDeps) {
  const fromCode = input.fromCode.toUpperCase().trim();
  const toCode = input.toCode.toUpperCase().trim();
  const category = input.category.toUpperCase().trim();
  const passengers = Math.min(6, Math.max(1, Math.round(input.passengers || 1)));
  const daysAhead = Math.min(60, Math.max(0, Math.round(input.daysAhead ?? 60)));

  const fromSt = fromCode ? deps.stationByCode.get(fromCode) || null : null;
  const toSt = toCode ? deps.stationByCode.get(toCode) || null : null;

  let resolvedDistanceKm =
    Number.isFinite(input.manualDist) && input.manualDist >= 10
      ? Math.min(4500, Math.round(input.manualDist))
      : 500;
  let distanceSource: 'DIRECT_TRAIN_TIMETABLE' | 'GEODESIC_RAIL_ESTIMATE' | 'MANUAL_INPUT' =
    'MANUAL_INPUT';
  let directTrainsFound = 0;

  if (
    fromSt &&
    toSt &&
    fromSt.station_code !== toSt.station_code &&
    !(Number.isFinite(input.manualDist) && input.manualDist >= 10 && input.manualOverride)
  ) {
    const fromAliases = new Set(deps.expandStationAliases(fromSt.station_code));
    const toAliases = new Set(deps.expandStationAliases(toSt.station_code));
    const directDistances: number[] = [];

    for (const al of fromAliases) {
      for (const entry of deps.trainsAtStation.get(al) || []) {
        const stops = deps.routesByTrain[entry.train_number];
        if (!stops) continue;
        const destIdx = stops.findIndex(
          (s, idx) => idx > entry.stopIndex && toAliases.has(s.code.toUpperCase())
        );
        if (destIdx > entry.stopIndex) {
          directTrainsFound++;
          const tr = deps.trainByNumber.get(entry.train_number);
          if (tr?.total_distance_km && stops.length > 1) {
            const frac = (destIdx - entry.stopIndex) / (stops.length - 1);
            const estSeg = Math.round(tr.total_distance_km * frac);
            if (estSeg >= 10 && estSeg <= 4500) directDistances.push(estSeg);
          }
        }
      }
    }

    if (directDistances.length > 0) {
      directDistances.sort((a, b) => a - b);
      resolvedDistanceKm = directDistances[Math.floor(directDistances.length / 2)];
      distanceSource = 'DIRECT_TRAIN_TIMETABLE';
    } else if (
      fromSt.latitude !== null &&
      fromSt.longitude !== null &&
      toSt.latitude !== null &&
      toSt.longitude !== null
    ) {
      const straightKm = deps.haversineKm(fromSt.latitude, fromSt.longitude, toSt.latitude, toSt.longitude);
      resolvedDistanceKm = Math.max(15, Math.min(4500, Math.round(straightKm * 1.24)));
      distanceSource = 'GEODESIC_RAIL_ESTIMATE';
    }
  }

  const spec = CATEGORY_SPECS[category] || CATEGORY_SPECS.SUPERFAST;
  const telescopicFactor =
    resolvedDistanceKm > 1500
      ? 0.91
      : resolvedDistanceKm > 900
        ? 0.95
        : resolvedDistanceKm > 400
          ? 0.98
          : 1.0;

  const flexiMultiplier = spec.flexi
    ? daysAhead >= 45
      ? 1.0
      : daysAhead >= 25
        ? 1.1
        : daysAhead >= 12
          ? 1.2
          : daysAhead >= 4
            ? 1.3
            : 1.4
    : 1.0;

  const classes = spec.classes.map((code) => {
    const tariff = CLASS_TARIFFS[code];
    const rawBase = Math.max(
      tariff.minBase,
      resolvedDistanceKm * tariff.ratePerKm * spec.rateMultiplier * telescopicFactor
    );
    const standardBase = round5(rawBase);
    const flexiEligible = spec.flexi && code !== '1A' && code !== 'EC';
    const baseWithFlexi = flexiEligible ? round5(standardBase * flexiMultiplier) : standardBase;

    const tatkalCharge = computeOfficialTatkalCharge(code, standardBase);
    const tatkalApplicable = tatkalCharge !== null;

    let quotaAdjustment = 0;
    let note =
      flexiEligible && flexiMultiplier > 1
        ? `Includes ${Math.round((flexiMultiplier - 1) * 100)}% Flexi-Fare slab`
        : 'Standard IRCA 2026 slab';

    if (input.quota === 'TQ') {
      if (tatkalApplicable) {
        quotaAdjustment = tatkalCharge;
        note = `Includes official Tatkal surcharge (+₹${tatkalCharge})`;
      } else {
        note = 'Tatkal not applicable in 1A per IR rules (showing General fare)';
      }
    } else if (input.quota === 'PT') {
      if (!spec.noPremiumTatkal && tatkalApplicable) {
        quotaAdjustment = round5(tatkalCharge * 1.75);
        note = 'Includes dynamic Premium Tatkal surge estimate';
      } else {
        note = spec.noPremiumTatkal
          ? `Premium Tatkal not applicable on ${spec.label}`
          : 'Premium Tatkal not applicable in 1A';
      }
    } else if (input.quota === 'CURR') {
      quotaAdjustment = -round5(baseWithFlexi * 0.1);
      note = 'Includes 10% Current Booking rebate on basic fare (subject to vacant berths)';
    }

    const sfCharge = spec.superfast ? tariff.sfCharge : 0;
    const preGst = Math.max(tariff.minBase, baseWithFlexi + tariff.resCharge + sfCharge + quotaAdjustment);
    const gstCharge = tariff.isAc ? round5(preGst * 0.05) : 0;
    const perPassengerTotal = round5(preGst + gstCharge);
    const generalPreGst = standardBase + tariff.resCharge + sfCharge;
    const generalTotal = round5(generalPreGst + (tariff.isAc ? round5(generalPreGst * 0.05) : 0));

    return {
      class_code: code,
      class_name: tariff.name,
      is_ac: tariff.isAc,
      base_fare: baseWithFlexi,
      reservation_charge: tariff.resCharge,
      superfast_charge: sfCharge,
      gst_charge: gstCharge,
      quota_adjustment: quotaAdjustment,
      per_passenger_total: perPassengerTotal,
      group_total: perPassengerTotal * passengers,
      general_reference_total: generalTotal,
      tatkal_applicable: tatkalApplicable,
      flexi_applicable: flexiEligible,
      note
    };
  });

  return {
    from_station: fromSt
      ? { code: fromSt.station_code, name: fromSt.station_name, zone: fromSt.railway_zone_code }
      : null,
    to_station: toSt
      ? { code: toSt.station_code, name: toSt.station_name, zone: toSt.railway_zone_code }
      : null,
    resolved_distance_km: resolvedDistanceKm,
    distance_source: distanceSource,
    direct_trains_found: directTrainsFound,
    category,
    category_label: spec.label,
    quota: input.quota,
    passengers,
    days_ahead: daysAhead,
    classes,
    tariff_note:
      'Indicative estimate modeled on Indian Railways IRCA 2026 telescopic slabs (5% GST on AC classes, official Tatkal caps, and Flexi-Fare rules where applicable). Optional onboard catering and IRCTC convenience fees excluded.'
  };
}
