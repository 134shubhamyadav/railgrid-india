export interface HaltingTrainEntry {
  arrival: string | null;
  departure: string | null;
  halt_duration_minutes: number | null;
  stop_type: string;
}

export interface PassingTrainEntry {
  passing_time: string | null;
}

export interface HourlyCongestionBin {
  hour: number;
  label: string;
  halting_count: number;
  passing_count: number;
  origin_dest_count: number;
  platform_dwell_mins: number;
}

export interface StationPlatformCongestion {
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

function parseHour(t: string | null): number | null {
  if (!t) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(t.trim());
  if (!m) return null;
  const h = Number(m[1]);
  return Number.isFinite(h) && h >= 0 && h < 24 ? h : null;
}

function fmtWindow(h: number): string {
  return `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00 IST`;
}

/**
 * Computes empirical 24-hour IST platform congestion & peak-hour density metrics
 * directly from all scheduled halting arrivals, departures, terminal dwells, and passing trains.
 */
export function computeStationPlatformCongestion(
  haltingTrains: HaltingTrainEntry[],
  passingTrains: PassingTrainEntry[],
  totalPassingCount?: number
): StationPlatformCongestion {
  const hourlyBins: HourlyCongestionBin[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    halting_count: 0,
    passing_count: 0,
    origin_dest_count: 0,
    platform_dwell_mins: 0
  }));

  for (const tr of haltingTrains) {
    const h = parseHour(tr.arrival) ?? parseHour(tr.departure);
    if (h === null) continue;
    const bin = hourlyBins[h];
    bin.halting_count++;
    const isTerminal = tr.stop_type === 'ORIGIN' || tr.stop_type === 'DESTINATION';
    if (isTerminal) bin.origin_dest_count++;
    const dwell =
      typeof tr.halt_duration_minutes === 'number' && tr.halt_duration_minutes > 0
        ? Math.min(45, tr.halt_duration_minutes)
        : isTerminal
          ? 15
          : 2;
    bin.platform_dwell_mins += dwell;
  }

  for (const pt of passingTrains) {
    const h = parseHour(pt.passing_time);
    if (h === null) continue;
    hourlyBins[h].passing_count++;
  }

  let peakBin = hourlyBins[0];
  let quietBin = hourlyBins[0];
  for (const bin of hourlyBins) {
    const load = bin.halting_count + bin.passing_count * 0.25;
    const peakLoad = peakBin.halting_count + peakBin.passing_count * 0.25;
    const quietLoad = quietBin.halting_count + quietBin.passing_count * 0.25;
    if (load > peakLoad) peakBin = bin;
    if (load < quietLoad) quietBin = bin;
  }

  const morningPeakTrains = hourlyBins.slice(7, 11).reduce((acc, b) => acc + b.halting_count, 0);
  const eveningPeakTrains = hourlyBins.slice(17, 21).reduce((acc, b) => acc + b.halting_count, 0);
  const nightTrains = [22, 23, 0, 1, 2, 3, 4].reduce(
    (acc, h) => acc + hourlyBins[h].halting_count,
    0
  );

  const effectivePassing = totalPassingCount ?? passingTrains.length;
  const totalDailyActivity = haltingTrains.length + effectivePassing * 0.25;
  const peakHourMovement = peakBin.halting_count + peakBin.passing_count;

  const volumeScore = Math.min(
    55,
    (Math.log10(Math.max(1, totalDailyActivity + 1)) / Math.log10(1100)) * 55
  );
  const peakScore = Math.min(45, (Math.log10(Math.max(1, peakHourMovement + 1)) / Math.log10(85)) * 45);
  const congestionIndex = Math.round(Math.min(100, Math.max(0, volumeScore + peakScore)));
  const congestionTier: 'SEVERE' | 'HIGH' | 'MODERATE' | 'LOW' =
    congestionIndex >= 75
      ? 'SEVERE'
      : congestionIndex >= 50
        ? 'HIGH'
        : congestionIndex >= 25
          ? 'MODERATE'
          : 'LOW';

  return {
    congestion_index: congestionIndex,
    congestion_tier: congestionTier,
    peak_hour: peakBin.hour,
    peak_window_label: fmtWindow(peakBin.hour),
    peak_hour_trains: peakBin.halting_count,
    peak_hour_passing: peakBin.passing_count,
    peak_hour_dwell_mins: peakBin.platform_dwell_mins,
    quietest_hour: quietBin.hour,
    quiet_window_label: fmtWindow(quietBin.hour),
    quiet_hour_trains: quietBin.halting_count,
    morning_peak_trains: morningPeakTrains,
    evening_peak_trains: eveningPeakTrains,
    night_trains: nightTrains,
    estimated_concurrent_platforms_peak:
      peakBin.halting_count === 0 ? 0 : Math.max(1, Math.ceil(peakBin.platform_dwell_mins / 60)),
    hourly_bins: hourlyBins,
    methodology_note:
      'Scheduled Station Activity Index computed strictly from scheduled halting arrivals, departures, terminal turnaround dwells, and passing movements — not actual platform occupancy or live crowd counts.'
  };
}
