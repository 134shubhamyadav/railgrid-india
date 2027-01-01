import fs from 'fs';
import path from 'path';

export interface StationCodeAliasEntry {
  old_code: string;
  canonical_code: string;
  effective_date: string | null;
  source: string | null;
  reason?: string;
  old_names?: string[];
  new_names?: string[];
}

export interface StationNameAliasEntry {
  codes: string[];
  names: string[];
  source?: string;
  reason?: string;
}

export interface StationAliasRegistryFile {
  schema_version?: string;
  effective_date?: string;
  policy?: string;
  aliases?: StationCodeAliasEntry[];
  name_aliases?: StationNameAliasEntry[];
  non_merge_decisions?: Array<{ codes: string[]; decision: string; reason: string }>;
}

export interface StationAliasIndex {
  byCode: Map<string, any>;
  codeAliasesMap: Map<string, string[]>;
  alternateNamesByCode: Map<string, string[]>;
  normalizedNamesByCode: Map<string, Array<{ raw: string; norm: string; compact: string }>>;
  partnerCodesByCode: Map<string, string[]>;
}

/** Lowercase, remove punctuation, collapse whitespace for forgiving station search matching. */
export function normalizeStationQuery(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function compactNormalized(norm: string): string {
  return norm.replace(/\s+/g, '');
}

let cachedIndex: StationAliasIndex | null = null;
let cachedMtimeMs = -1;

export function loadStationAliasIndex(rootDir = process.cwd()): StationAliasIndex {
  const abs = path.resolve(rootDir, 'datasets/registries/station_alias_registry.json');
  let mtimeMs: number;
  try {
    mtimeMs = fs.statSync(abs).mtimeMs;
  } catch {
    mtimeMs = -1;
  }

  if (cachedIndex && cachedMtimeMs === mtimeMs) {
    return cachedIndex;
  }

  let reg: StationAliasRegistryFile = {};
  if (mtimeMs >= 0) {
    try {
      reg = JSON.parse(fs.readFileSync(abs, 'utf8'));
    } catch {
      reg = {};
    }
  }

  const byCode = new Map<string, any>();
  const codeAliasesMap = new Map<string, string[]>();
  const alternateNamesByCode = new Map<string, Set<string>>();
  const partnerCodesByCode = new Map<string, Set<string>>();

  const addCodeLink = (a: string, b: string) => {
    if (!a || !b || a === b) return;
    if (!partnerCodesByCode.has(a)) partnerCodesByCode.set(a, new Set());
    partnerCodesByCode.get(a)!.add(b);
    const listA = codeAliasesMap.get(a) || [a];
    if (!listA.includes(b)) listA.push(b);
    codeAliasesMap.set(a, listA);
  };

  const addNames = (code: string, names: string[] | undefined) => {
    if (!code || !Array.isArray(names)) return;
    if (!alternateNamesByCode.has(code)) alternateNamesByCode.set(code, new Set());
    const set = alternateNamesByCode.get(code)!;
    for (const n of names) {
      const clean = String(n || '').trim();
      if (clean) set.add(clean);
    }
  };

  // 1. Official legacy <-> canonical station code pairs (non-destructive)
  for (const entry of reg.aliases || []) {
    const oldCode = String(entry.old_code || '').trim().toUpperCase();
    const canCode = String(entry.canonical_code || '').trim().toUpperCase();
    if (!oldCode || !canCode) continue;

    // Preserve symmetric code links for timetable lookup & search
    addCodeLink(oldCode, canCode);
    addCodeLink(canCode, oldCode);

    // Attach BOTH old and new names to BOTH codes so search reads both directions
    const combinedNames = [...(entry.old_names || []), ...(entry.new_names || [])];
    addNames(oldCode, combinedNames);
    addNames(canCode, combinedNames);

    byCode.set(oldCode, { role: 'LEGACY_ALIAS', ...entry });
    const existing = byCode.get(canCode);
    if (existing && Array.isArray(existing.legacy_codes)) {
      if (!existing.legacy_codes.includes(oldCode)) existing.legacy_codes.push(oldCode);
      if (Array.isArray(entry.old_names)) {
        existing.old_names = Array.from(new Set([...(existing.old_names || []), ...entry.old_names]));
      }
      if (Array.isArray(entry.new_names)) {
        existing.new_names = Array.from(new Set([...(existing.new_names || []), ...entry.new_names]));
      }
    } else {
      byCode.set(canCode, {
        role: 'CANONICAL_CODE',
        canonical_code: canCode,
        legacy_codes: [oldCode],
        old_names: [...(entry.old_names || [])],
        new_names: [...(entry.new_names || [])],
        effective_date: entry.effective_date ?? null,
        source: entry.source ?? null,
        reason: entry.reason ?? null
      });
    }
  }

  // Ensure physically identical renamed station code pairs (verified <0.2 km apart) stay linked
  // for route/station timetable lookup without deleting or merging any station record.
  // NOTE: BYPL and SMVB (~1.02 km apart) are intentionally kept strictly separate.
  const colocatedCodeGroups: string[][] = [
    ['EPR', 'PBHD'],
    ['MUV', 'BSBS', 'BNRS'],
    ['HBD', 'NDPM'],
    ['GR', 'KLBG'],
    ['KCVL', 'TVCN']
  ];
  for (const group of colocatedCodeGroups) {
    for (let i = 0; i < group.length; i++) {
      for (let j = 0; j < group.length; j++) {
        if (i !== j) addCodeLink(group[i], group[j]);
      }
    }
  }

  // 2. Old/new station & city name aliases (including stations whose codes did not change)
  for (const entry of reg.name_aliases || []) {
    if (!Array.isArray(entry.codes) || !Array.isArray(entry.names)) continue;
    for (const rawCode of entry.codes) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) continue;
      addNames(code, entry.names);
      if (!byCode.has(code)) {
        byCode.set(code, {
          role: 'NAME_ALIAS',
          station_code: code,
          alternate_names: [...entry.names],
          source: entry.source ?? null,
          reason: entry.reason ?? null
        });
      } else {
        const cur = byCode.get(code);
        cur.alternate_names = Array.from(new Set([...(cur.alternate_names || []), ...entry.names]));
      }
    }
  }

  const alternateNamesList = new Map<string, string[]>();
  const normalizedNamesByCode = new Map<string, Array<{ raw: string; norm: string; compact: string }>>();

  for (const [code, set] of alternateNamesByCode.entries()) {
    const arr = Array.from(set);
    alternateNamesList.set(code, arr);
    normalizedNamesByCode.set(
      code,
      arr.map((raw) => {
        const norm = normalizeStationQuery(raw);
        return { raw, norm, compact: compactNormalized(norm) };
      })
    );
  }

  const partnerCodesList = new Map<string, string[]>();
  for (const [code, set] of partnerCodesByCode.entries()) {
    partnerCodesList.set(code, Array.from(set));
  }

  cachedIndex = {
    byCode,
    codeAliasesMap,
    alternateNamesByCode: alternateNamesList,
    normalizedNamesByCode,
    partnerCodesByCode: partnerCodesList
  };
  cachedMtimeMs = mtimeMs;
  return cachedIndex;
}

export interface SearchStationsOptions {
  includeAddress?: boolean;
  sortBy?: 'trains' | 'name' | 'code';
  page?: number;
  limit?: number;
  rootDir?: string;
}

export interface StationSearchMatch {
  station: any;
  score: number;
  matched_alias: string | null;
}

export function scoreAndFilterStations(
  stations: any[],
  query: string,
  options: SearchStationsOptions = {}
): StationSearchMatch[] {
  const index = loadStationAliasIndex(options.rootDir);
  const qRaw = String(query || '').trim();
  const qLower = qRaw.toLowerCase();
  const qNorm = normalizeStationQuery(qRaw);
  const qCompact = compactNormalized(qNorm);
  const includeAddress = Boolean(options.includeAddress);

  if (!qRaw) {
    return stations.map((station) => ({ station, score: 0, matched_alias: null }));
  }
  // Prevent punctuation-only queries (e.g. "!@#$%") from matching every station via "".includes("").
  if (!qNorm) {
    return [];
  }

  const results: StationSearchMatch[] = [];

  for (const st of stations) {
    const code = String(st.station_code || '').toUpperCase();
    const codeLower = code.toLowerCase();
    const nameStr = String(st.station_name || '');
    const nameLower = nameStr.toLowerCase();
    const nameNorm = normalizeStationQuery(nameStr);
    const nameCompact = compactNormalized(nameNorm);
    const stateLower = st.state ? String(st.state).toLowerCase() : '';
    const addressLower = includeAddress && st.address ? String(st.address).toLowerCase() : '';

    let score = 0;
    let matchedAlias: string | null = null;

    if (codeLower === qLower) {
      score = 100;
    } else if (
      (index.partnerCodesByCode.get(code) || []).some((pc) => pc.toLowerCase() === qLower)
    ) {
      const partner = (index.partnerCodesByCode.get(code) || []).find(
        (pc) => pc.toLowerCase() === qLower
      );
      score = 92;
      matchedAlias = partner ? `formerly/alias ${partner}` : null;
    } else if (codeLower.startsWith(qLower)) {
      score = 80;
    } else {
      let nativeScore = 0;
      if (
        qNorm &&
        (nameNorm === qNorm || (qCompact.length >= 4 && nameCompact === qCompact))
      ) {
        nativeScore = 72;
      } else if (
        qNorm &&
        (nameNorm.startsWith(qNorm) ||
          nameLower.includes(qLower) ||
          (qCompact.length >= 5 && nameCompact.includes(qCompact)))
      ) {
        nativeScore = nameNorm.startsWith(qNorm) ? 62 : 52;
      }

      // Always check registry old/new names (reads both directions, space/punctuation-insensitive)
      // so exact alias hits (e.g. "Bangalore" on SBC, "Mughalsarai" on DDU/MGS) aren't masked by
      // partial native prefix/substring matches.
      const aliasList = index.normalizedNamesByCode.get(code) || [];
      let bestAliasScore = 0;
      let bestAliasRaw: string | null = null;

      for (const item of aliasList) {
        if (!item.norm) continue;
        if (item.norm === qNorm || (qCompact.length >= 4 && item.compact === qCompact)) {
          if (bestAliasScore < 70) {
            bestAliasScore = 70;
            bestAliasRaw = item.raw;
          }
        } else if (
          item.norm.startsWith(qNorm) ||
          (qCompact.length >= 5 && item.compact.startsWith(qCompact))
        ) {
          if (bestAliasScore < 58) {
            bestAliasScore = 58;
            bestAliasRaw = item.raw;
          }
        } else if (
          item.norm.includes(qNorm) ||
          (qCompact.length >= 5 && item.compact.includes(qCompact))
        ) {
          if (bestAliasScore < 48) {
            bestAliasScore = 48;
            bestAliasRaw = item.raw;
          }
        }
      }

      if (bestAliasScore > nativeScore) {
        score = bestAliasScore;
        if (nativeScore === 0) matchedAlias = bestAliasRaw;
      } else if (nativeScore > 0) {
        score = nativeScore;
      } else if (codeLower.includes(qLower)) {
        score = 35;
      } else if (stateLower && stateLower.includes(qLower)) {
        score = 20;
      } else if (addressLower && addressLower.includes(qLower)) {
        score = 15;
      }
    }

    if (score > 0) {
      results.push({ station: st, score, matched_alias: matchedAlias });
    }
  }

  const sortBy = options.sortBy || 'trains';
  results.sort((a, b) => {
    // Keep exact code & exact alias-code pins first
    if (a.score >= 80 || b.score >= 80) {
      if (a.score !== b.score) return b.score - a.score;
    }
    if (sortBy === 'name') return String(a.station.station_name).localeCompare(String(b.station.station_name));
    if (sortBy === 'code') return String(a.station.station_code).localeCompare(String(b.station.station_code));
    // Group exact name/alias matches above partial substring hits, then rank major hubs by
    // scheduled_train_count so main stations always beat 0-train cabins and partial substrings (e.g. Ooty vs Gooty).
    const aTier = a.score >= 70 ? 3 : a.score >= 48 ? 2 : a.score >= 30 ? 1 : 0;
    const bTier = b.score >= 70 ? 3 : b.score >= 48 ? 2 : b.score >= 30 ? 1 : 0;
    if (aTier !== bTier) return bTier - aTier;
    const trainDiff = (b.station.scheduled_train_count || 0) - (a.station.scheduled_train_count || 0);
    if (trainDiff !== 0) return trainDiff;
    return b.score - a.score;
  });

  return results;
}
