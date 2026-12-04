import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

export interface SuburbanTrainLike {
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  suburban_network?: string | null;
  train_status: string;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  zone_code: string | null;
  total_distance_km: number | null;
  stop_count: number;
  source_id: string;
  verification_status: string;
}

export interface SuburbanNetworkSummary {
  network: string;
  zone_codes: string[];
  train_count: number;
  active_verified_count: number;
  historical_unverified_count: number;
  operational_verified_percent: number;
  sample_trains: string[];
}

export interface SuburbanIngestionReport {
  run_id: string;
  executed_at: string;
  schema_service_type_flag: 'LOCAL_SUBURBAN';
  trains_scanned: number;
  local_suburban_total: number;
  newly_reclassified_count: number;
  long_distance_regular_total: number;
  special_services_total: number;
  operational_verification_coverage: {
    active_verified_count: number;
    historical_unverified_count: number;
    active_verified_percent: number;
    coverage_caveat: string;
  };
  separation_rule_summary: string;
  networks: SuburbanNetworkSummary[];
  recent_reclassifications: Array<{
    train_number: string;
    train_name: string;
    train_type: string;
    previous_service_type: string;
    new_service_type: 'LOCAL_SUBURBAN';
    suburban_network: string;
    rule_matched: string;
  }>;
}

// Long-distance mainline categories that must NEVER be mixed into LOCAL_SUBURBAN
const LONG_DISTANCE_TYPES = new Set([
  'Rajdhani',
  'Shatabdi',
  'Duronto',
  'Vande Bharat',
  'Vande Bharat Sleeper',
  'Namo Bharat Rapid Rail',
  'Amrit Bharat',
  'Tejas',
  'Superfast',
  'Express',
  'Mail',
  'Garib Rath',
  'Jan Shatabdi',
  'Sampark Kranti',
  'Double Decker',
  'Humsafar',
  'Antyodaya',
  'Gatimaan'
]);

const SUBURBAN_EXPLICIT_TYPES = new Set(['Suburban', 'EMU', 'MMTS', 'MRTS', 'Local']);

const MUMBAI_CODES = new Set([
  'CCG', 'CSMT', 'CSTM', 'MMCT', 'BCT', 'DR', 'DDR', 'BA', 'ADH', 'BVI', 'VR',
  'BYR', 'KYN', 'TNA', 'PNVL', 'VSH', 'CLA', 'LTT', 'KJT', 'KSRA', 'DRD', 'BL',
  'BEPR', 'NEU', 'TR', 'AIRL', 'GNSL', 'TUH', 'KHAG', 'MANR', 'VDLR'
]);
const KOLKATA_CODES = new Set([
  'HWH', 'SDAH', 'KOAA', 'SRC', 'SHM', 'BDC', 'BWN', 'KPA', 'NH', 'BT', 'KGP',
  'MDN', 'DDJ', 'BP', 'BLH', 'SRP', 'SHE', 'CG', 'BRP', 'DH', 'LKPR', 'BNJ'
]);
const CHENNAI_CODES = new Set([
  'MAS', 'MASS', 'MMC', 'MSB', 'MS', 'TBM', 'CGL', 'AJJ', 'TRL', 'GPD', 'AVD',
  'VLCY', 'PRGL', 'MBM', 'STM', 'KOTR', 'SPE', 'MKAK', 'PZV'
]);
const HYDERABAD_CODES = new Set([
  'HYB', 'SC', 'LPI', 'FM', 'BMT', 'KCG', 'MED', 'SNF', 'HPG', 'CDQ', 'NML', 'STPD'
]);
const PUNE_CODES = new Set(['PUNE', 'SVJR', 'LNL', 'TGN', 'CCH', 'AKRD', 'PMP', 'KAD', 'DEHR', 'BGW', 'KMS']);
const BENGALURU_CODES = new Set(['SBC', 'YPR', 'SMVB', 'BNC', 'KJM', 'WFD', 'BWT', 'BYPL', 'HSR', 'BAND', 'YNK', 'MYA', 'MYS']);
const DELHI_NCR_CODES = new Set(['NDLS', 'DLI', 'NZM', 'ANVT', 'GZB', 'FDB', 'PWL', 'SNP', 'PNP', 'GGN', 'RE', 'ROK', 'SBB', 'TKD', 'DSA']);

function cleanZone(rawZone: string | null | undefined): string {
  const z = (rawZone || '').trim().toUpperCase();
  if (!z || z === '?' || z === 'NULL' || z === 'NONE') return '';
  return z;
}

function detectSuburbanNetwork(t: SuburbanTrainLike): string {
  const z = cleanZone(t.zone_code);
  const orig = (t.origin_code || '').toUpperCase();
  const dest = (t.destination_code || '').toUpperCase();
  const name = (t.train_name || '').toUpperCase();

  if (PUNE_CODES.has(orig) && PUNE_CODES.has(dest)) return 'Pune–Lonavala Suburban (CR)';
  if (MUMBAI_CODES.has(orig) || MUMBAI_CODES.has(dest) || /^9[0-8]\d{3}$/.test(t.train_number)) {
    if (z === 'WR' || orig === 'CCG' || dest === 'CCG') return 'Mumbai Suburban — Western Line (WR)';
    if (name.includes('HARBOUR') || name.includes('PANVEL') || name.includes('VASHI') || name.includes('THANE')) {
      return 'Mumbai Suburban — Harbour / Trans-Harbour (CR)';
    }
    return 'Mumbai Suburban — Central Line (CR)';
  }
  if (KOLKATA_CODES.has(orig) || KOLKATA_CODES.has(dest) || /^3\d{4}$/.test(t.train_number)) {
    return z === 'SER' || orig === 'SRC' || dest === 'KGP'
      ? 'Kolkata Suburban — South Eastern (SER)'
      : 'Kolkata Suburban — Eastern (ER)';
  }
  if (CHENNAI_CODES.has(orig) || CHENNAI_CODES.has(dest) || (z === 'SR' && /^4[0-3]\d{3}$/.test(t.train_number))) {
    return name.includes('MRTS') || orig === 'VLCY' || dest === 'VLCY'
      ? 'Chennai MRTS Suburban (SR)'
      : 'Chennai Suburban (SR)';
  }
  if (HYDERABAD_CODES.has(orig) || HYDERABAD_CODES.has(dest) || name.includes('MMTS')) {
    return 'Hyderabad MMTS Suburban (SCR)';
  }
  if (BENGALURU_CODES.has(orig) || BENGALURU_CODES.has(dest)) {
    return 'Bengaluru Commuter MEMU/Local (SWR)';
  }
  if (DELHI_NCR_CODES.has(orig) || DELHI_NCR_CODES.has(dest)) {
    return 'Delhi NCR EMU/MEMU Commuter (NR)';
  }
  if (t.train_type === 'MEMU') return `Regional MEMU Commuter (${z || 'Unmapped Zone'})`;
  if (t.train_type === 'DEMU') return `Regional DEMU Commuter (${z || 'Unmapped Zone'})`;
  return `Regional Suburban / Local (${z || 'Unmapped Zone'})`;
}

export function classifyLocalSuburban(t: SuburbanTrainLike): { isLocalSuburban: boolean; rule: string | null } {
  // Never reclassify long-distance mainline express/superfast/premium trains
  if (LONG_DISTANCE_TYPES.has(t.train_type)) {
    return { isLocalSuburban: false, rule: null };
  }
  // Keep 0xxxx temporary/festival specials separated as SPECIAL unless explicitly Suburban
  if (/^0\d{3,4}$/.test(t.train_number) && !SUBURBAN_EXPLICIT_TYPES.has(t.train_type)) {
    return { isLocalSuburban: false, rule: null };
  }

  if (SUBURBAN_EXPLICIT_TYPES.has(t.train_type)) {
    return { isLocalSuburban: true, rule: 'EXPLICIT_SUBURBAN_TRAIN_TYPE' };
  }

  const name = (t.train_name || '').toUpperCase();
  if (/\b(EMU|MMTS|MRTS|SUBURBAN|LOCAL)\b/.test(name)) {
    return { isLocalSuburban: true, rule: 'SUBURBAN_EMU_NAMING_PATTERN' };
  }

  // Indian Railways official numbering series: 3xxxx (Kolkata EMU), 4xxxx (Chennai/Hyd EMU), 9xxxx (Mumbai/Pune EMU)
  if (/^[349]\d{4}$/.test(t.train_number)) {
    return { isLocalSuburban: true, rule: 'OFFICIAL_SUBURBAN_NUMBER_SERIES' };
  }

  // Commuter MEMU / DEMU services (6xxxx / 7xxxx or short/regional commuter distance <= 220 km)
  if (
    (t.train_type === 'MEMU' || t.train_type === 'DEMU') &&
    (t.total_distance_km === null || t.total_distance_km <= 220)
  ) {
    return { isLocalSuburban: true, rule: 'COMMUTER_MEMU_DEMU_CLASSIFICATION' };
  }

  return { isLocalSuburban: false, rule: null };
}

function writeJsonAtomic(filePath: string, payload: unknown) {
  const baseDir = path.resolve('data/processed');
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Refused to write outside data/processed directory.');
  }
  const tmpPath = `${resolved}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, resolved);
}

/**
 * Automated Suburban & Local Train Schedule Scanner and Ingestion Processor.
 * Scans the train catalog, separates genuine suburban/EMU/MMTS/MRTS/commuter MEMU/DEMU services
 * as `service_type = 'LOCAL_SUBURBAN'`, keeps Express/Superfast/Mail/Premium trains strictly
 * separated as `REGULAR` or `SPECIAL`, and persists the updated catalog & report atomically.
 */
export function runSuburbanIngestionScan(
  trains: SuburbanTrainLike[],
  qualityReport: any,
  persistToDisk = true
): SuburbanIngestionReport {
  const executedAt = new Date().toISOString();
  const runId = `SUB_SCAN_${executedAt.replace(/[-:.TZ]/g, '').slice(0, 14)}`;

  let localSuburbanTotal = 0;
  let newlyReclassifiedCount = 0;
  let longDistanceRegularTotal = 0;
  let specialServicesTotal = 0;

  const networkMap = new Map<
    string,
    { zones: Set<string>; count: number; activeCount: number; samples: string[] }
  >();
  const recentReclassifications: SuburbanIngestionReport['recent_reclassifications'] = [];

  for (const t of trains) {
    const check = classifyLocalSuburban(t);
    if (check.isLocalSuburban && check.rule) {
      const prev = t.service_type;
      const network = detectSuburbanNetwork(t);
      t.service_type = 'LOCAL_SUBURBAN';
      t.suburban_network = network;
      localSuburbanTotal++;

      if (prev !== 'LOCAL_SUBURBAN') {
        newlyReclassifiedCount++;
        if (recentReclassifications.length < 40) {
          recentReclassifications.push({
            train_number: t.train_number,
            train_name: t.train_name,
            train_type: t.train_type,
            previous_service_type: prev,
            new_service_type: 'LOCAL_SUBURBAN',
            suburban_network: network,
            rule_matched: check.rule
          });
        }
      }

      if (!networkMap.has(network)) {
        networkMap.set(network, { zones: new Set(), count: 0, activeCount: 0, samples: [] });
      }
      const bucket = networkMap.get(network)!;
      const cz = cleanZone(t.zone_code);
      if (cz) bucket.zones.add(cz);
      bucket.count++;
      if (t.train_status === 'ACTIVE') bucket.activeCount++;
      if (bucket.samples.length < 4) bucket.samples.push(t.train_number);
    } else {
      // Strictly keep long-distance Express/Superfast/Premium and Special trains separated
      t.suburban_network = null;
      if (t.service_type === 'LOCAL_SUBURBAN') {
        t.service_type = /^0\d{3,4}$/.test(t.train_number) ? 'SPECIAL' : 'REGULAR';
      }
      if (t.service_type === 'SPECIAL') specialServicesTotal++;
      else longDistanceRegularTotal++;
    }
  }

  let totalSuburbanActive = 0;
  const networks: SuburbanNetworkSummary[] = Array.from(networkMap.entries())
    .map(([network, info]) => {
      totalSuburbanActive += info.activeCount;
      const histCount = Math.max(0, info.count - info.activeCount);
      return {
        network,
        zone_codes: Array.from(info.zones).sort(),
        train_count: info.count,
        active_verified_count: info.activeCount,
        historical_unverified_count: histCount,
        operational_verified_percent: Number(((info.activeCount / Math.max(1, info.count)) * 100).toFixed(1)),
        sample_trains: info.samples
      };
    })
    .sort((a, b) => b.train_count - a.train_count);

  const totalSuburbanHistorical = Math.max(0, localSuburbanTotal - totalSuburbanActive);
  const activeVerifiedPct = Number(((totalSuburbanActive / Math.max(1, localSuburbanTotal)) * 100).toFixed(2));

  const report: SuburbanIngestionReport = {
    run_id: runId,
    executed_at: executedAt,
    schema_service_type_flag: 'LOCAL_SUBURBAN',
    trains_scanned: trains.length,
    local_suburban_total: localSuburbanTotal,
    newly_reclassified_count: newlyReclassifiedCount,
    long_distance_regular_total: longDistanceRegularTotal,
    special_services_total: specialServicesTotal,
    operational_verification_coverage: {
      active_verified_count: totalSuburbanActive,
      historical_unverified_count: totalSuburbanHistorical,
      active_verified_percent: activeVerifiedPct,
      coverage_caveat: `${totalSuburbanActive.toLocaleString()} of ${localSuburbanTotal.toLocaleString()} LOCAL_SUBURBAN trains (${activeVerifiedPct}%) are live 2026 verified active services; ${totalSuburbanHistorical.toLocaleString()} (${(100 - activeVerifiedPct).toFixed(2)}%) are preserved historical 2016–2017 snapshot records.`
    },
    separation_rule_summary:
      'Classifies verified Suburban/EMU/MMTS/MRTS services, official 3xxxx/4xxxx/9xxxx suburban series, and commuter MEMU/DEMU (<=220 km) as service_type=LOCAL_SUBURBAN while isolating all Express, Superfast, Mail, Rajdhani, Shatabdi, Vande Bharat, Amrit Bharat, and 0xxxx Special services.',
    networks,
    recent_reclassifications: recentReclassifications
  };

  if (qualityReport?.trains) {
    qualityReport.trains.service_type_distribution = {
      REGULAR: longDistanceRegularTotal,
      LOCAL_SUBURBAN: localSuburbanTotal,
      SPECIAL: specialServicesTotal
    };
    qualityReport.suburban_ingestion = {
      last_run_id: runId,
      last_run_at: executedAt,
      local_suburban_total: localSuburbanTotal,
      long_distance_regular_total: longDistanceRegularTotal,
      special_services_total: specialServicesTotal,
      network_count: networks.length
    };
  }

  const isReadOnlyRuntime = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (persistToDisk && !isReadOnlyRuntime) {
    try {
      const processedDir = path.join(process.cwd(), 'data', 'processed');
      const gzTrainsPath = path.join(processedDir, 'trains.json.gz');
      if (fs.existsSync(gzTrainsPath)) {
        const tmp = `${gzTrainsPath}.tmp`;
        fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify(trains), { level: 6 }));
        fs.renameSync(tmp, gzTrainsPath);
      } else {
        writeJsonAtomic(path.join(processedDir, 'trains.json'), trains);
      }
      if (qualityReport) {
        writeJsonAtomic(path.join(processedDir, 'quality_report.json'), qualityReport);
      }
      writeJsonAtomic(path.join(processedDir, 'suburban_ingestion_report.json'), report);
    } catch (err) {
      console.warn('[SuburbanIngest] Skipping disk persistence on read-only filesystem:', err);
    }
  }

  return report;
}

export function loadSavedSuburbanReport(): SuburbanIngestionReport | null {
  const filePath = path.resolve('data/processed/suburban_ingestion_report.json');
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}
