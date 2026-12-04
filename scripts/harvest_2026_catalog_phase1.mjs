#!/usr/bin/env node
/**
 * Phase 1: Live 2026 Indian Railways Nationwide Train Catalog Harvest (eRail.in)
 * Queries major national junctions, divisional hubs, suburban terminals, and discovered
 * origin/destination endpoints to capture the complete 13,000+ unique live 2026 train roster.
 * Strictly factual — zero synthetic trains. Saves raw catalog to data/raw/erail_2026_catalog.json.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const STATIONS_PATH = path.join(ROOT, 'data', 'processed', 'stations.json');
const OUT_PATH = path.join(ROOT, 'data', 'raw', 'erail_2026_catalog.json');

const SEED_HUBS = [
  // Metro & Suburban mega-hubs
  'NDLS','DLI','NZM','ANVT','DEE','DSJ','GZB','PWL','SNP','SSB','FDB','GGN',
  'CSMT','CCG','MMCT','BCT','DR','LTT','BDTS','TNA','KYN','PNVL','BVI','ADH','VR','KJT','KSRA','BEL','VSH','NRL','DDR',
  'HWH','SDAH','KOAA','SHM','SRC','BWN','KGP','DDJ','NH','BP','BLH','BGP','BNJ','SPR','BT','CGR','BDC','BWN','KMAE','RPH',
  'MAS','MSB','MS','TBM','CGL','AJJ','PER','AVD','TRT','TRL','VLCY','GDR','EN',
  'SC','HYB','KCG','LPI','FM','CHZ','MLY','BMT','MED','VKB',
  'SBC','YPR','SMVB','KJM','BNC','BYPL','WFD','YNK','MYS','BWT',
  'PUNE','SVJR','LNL','CCH','DD','MRJ','KOP','SLI','STR',
  // Major Zonal & Divisional Junctions across all 19 zones
  'ADI','SBIB','BRC','ST','RTM','GIMB','BHUJ','RJT','BVC','OKHA','VRL','PNU','ABR','VAPI','BL','UDN','ANND',
  'CNB','LKO','LJN','ASH','GTNR','PRYJ','PRG','SFG','BSB','BSBS','MUV','BCY','DDU','MGS','GKP','AYC','AY','GD','BST','MUR',
  'PNBE','RJPB','PPTA','DNR','GAYA','BJU','MFP','SPJ','DBG','JYG','SMI','RXL','NKE','KIR','SHC','BGP','JMP','ARA','BXR','CPR','SV','SEE',
  'BPL','RKMP','ET','JBP','KTE','STA','GWL','VGLJ','JHS','AGC','AF','MTJ','KOTA','SWM','INDB','UJN','NAD','BINA','SGO','DMO','MKP','REWA',
  'NGP','WR','AK','BD','BSL','MMR','NK','JL','BPQ','G','SEGM','AMI','SUR','KLBG','WADI','GR','NED','PAU','AWB','NZB',
  'VSKP','BZA','GNT','RJY','TPTY','RU','NLR','OGL','GTL','KRNT','DHNE','DMM','ATP','WL','KZJ','SC','NDD','VZM','CHE','DVD',
  'TVC','TVCN','KCVL','ERS','ERN','CBE','MDU','TPJ','TEN','NCJ','CAPE','RMM','SA','ED','JTJ','KPD','VM','PGT','SRR','CLT','CAN','KGQ','QLN','KYJ','KTYM','TCR','ALLP','MAQ','MAJN','UD','KAWR','MAO','VSG','UBL','DVG','ASK',
  'GHY','KYQ','NJP','SGUJ','APDJ','NBQ','RNY','LMG','DMV','MXN','NTSK','DBRG','SCL','AGTL','NHLN','MLDT','BHP','ASN','DGR','DHN','TATA','RNC','BKSC','CKP','ADRA','PRR','RKL','SBP','BBS','PURI','CTC','KUR','BAM','RGDA','TIG','BSP','R','DURG','KRBA','JSG',
  'JAT','SVDK','SINA','PTK','PTKC','ASR','JUC','LDH','FZR','BTI','UMB','CDG','KLK','SML','SRE','DDN','HW','RK','MB','BE','SPN','HPU','MTC','ROK','JIND','HSR','RE','BHW','SGNR','HMH',
  'JP','AII','JU','BKN','UDZ','COR','BHL','MJ','FL','SIKR','CUR','SWM','BTE','AWR','KSG','TDL','ETW','FBD','KSJ','RBL','SLN','PBH','JNU','AMH','MAU','BUI','GCT','LKU','KGM','RMR','IZN','STP','HLZ','VSKP'
];

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function decodeBits(b) {
  const s = String(b || '').trim();
  if (!/^[01]{7}$/.test(s)) return [];
  const out = [];
  for (let i = 0; i < 7; i++) if (s[i] === '1') out.push(DAYS[i]);
  return out;
}

function parseClasses(coachStr, classBits) {
  const found = new Set();
  const cs = String(coachStr || '');
  const tokens = cs.split(/[,:]+/);
  for (const t of tokens) {
    const u = t.trim().toUpperCase();
    if (['1A','2A','3A','3E','EC','CC','EA','FC','SL','2S','GN'].includes(u)) {
      found.add(u);
    } else if (u === 'UR' || u === 'GS' || u === 'GEN') {
      found.add('GN');
    }
  }
  // Order cleanly
  const order = ['1A','EA','EC','2A','3A','3E','FC','CC','SL','2S','GN'];
  const ordered = order.filter((c) => found.has(c));
  if (ordered.length > 0) return ordered;
  // Fallback from classBits if coachStr empty (eRail standard 15-bit order: 1A,2A,3A,CC,FC,SL,2S,GN,3E,EA,EC...)
  if (String(classBits || '').includes('1')) {
    const map = ['1A','2A','3A','CC','FC','SL','2S','GN','GN','3E','EC'];
    for (let i = 0; i < Math.min(map.length, classBits.length); i++) {
      if (classBits[i] === '1') found.add(map[i]);
    }
    return order.filter((c) => found.has(c));
  }
  return ['GN'];
}

function normTime(t) {
  const s = String(t || '').trim().replace('.', ':');
  return /^\d{2}:\d{2}$/.test(s) ? s : null;
}

async function fetchStationTrains(code) {
  const url = `https://erail.in/rail/getTrains.aspx?Station_From=${encodeURIComponent(code)}&Station_To=${encodeURIComponent(code)}&DataSource=0&Language=0&Cache=true`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7500);
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
          Referer: 'https://erail.in/'
        }
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const txt = await res.text();
      if (!txt || !txt.includes('^')) return [];
      const rows = txt.split('^').slice(1);
      const parsed = [];
      for (const row of rows) {
        const c = row.split('~');
        if (c.length < 55) continue;
        const no = String(c[0] || '').trim();
        if (!/^\d{5}$/.test(no)) continue;
        parsed.push({
          train_number: no,
          short_name: String(c[1] || '').trim(),
          full_name: String(c[71] || c[1] || '').trim(),
          origin_name: String(c[2] || '').trim(),
          origin_code: String(c[3] || '').trim().toUpperCase(),
          destination_name: String(c[4] || '').trim(),
          destination_code: String(c[5] || '').trim().toUpperCase(),
          departure_time: normTime(c[26]),
          arrival_time: normTime(c[27]),
          stop_count: Number(c[28]) || 0,
          days_bits: String(c[29] || '').trim(),
          operating_days: decodeBits(c[29]),
          fare_cat: String(c[32] || '').trim(),
          erail_train_id: String(c[33] || '').trim(),
          data_source: String(c[36] || '').trim(),
          effective_date: String(c[37] || '').trim(),
          erail_type: String(c[50] || '').trim(),
          zone_code: String(c[53] || '').trim().toUpperCase(),
          gauge: String(c[55] || 'BG').trim(),
          classes: parseClasses(c[59], c[21]),
          coach_raw: String(c[59] || '').trim()
        });
      }
      return parsed;
    } catch {
      if (attempt === 2) return [];
    }
  }
  return [];
}

async function queryPool(codes, catalog, concurrency = 32) {
  let idx = 0;
  let ok = 0;
  const total = codes.length;

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= total) break;
      const st = codes[i];
      const list = await fetchStationTrains(st);
      if (list.length > 0) ok++;
      for (const tr of list) {
        const prev = catalog.get(tr.train_number);
        // Prefer record with fuller name, valid tid, and stop_count
        if (!prev || (!prev.erail_train_id && tr.erail_train_id) || (tr.full_name.length > prev.full_name.length)) {
          catalog.set(tr.train_number, tr);
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return ok;
}

async function main() {
  const t0 = Date.now();
  const stations = JSON.parse(fs.readFileSync(STATIONS_PATH, 'utf8'));

  // Build Wave 1: Seed hubs + top 350 stations by scheduled_train_count
  const wave1Set = new Set(SEED_HUBS);
  const byFreq = [...stations]
    .filter((s) => s.station_code && /^[A-Z0-9]{1,6}$/.test(s.station_code) && !s.station_code.startsWith('XX-'))
    .sort((a, b) => (b.scheduled_train_count || 0) - (a.scheduled_train_count || 0));
  for (const s of byFreq.slice(0, 420)) wave1Set.add(s.station_code);

  const queried = new Set();
  const catalog = new Map();

  const wave1 = [...wave1Set];
  for (const c of wave1) queried.add(c);
  console.log(`Wave 1: Querying ${wave1.length} major junctions & suburban hubs...`);
  const ok1 = await queryPool(wave1, catalog, 32);
  console.log(`Wave 1 done in ${((Date.now() - t0) / 1000).toFixed(1)}s | hubs_ok=${ok1} | unique_trains=${catalog.size}`);

  // Wave 2: Query ALL discovered origin/destination terminals not yet queried
  const wave2Set = new Set();
  for (const tr of catalog.values()) {
    if (tr.origin_code && !queried.has(tr.origin_code)) wave2Set.add(tr.origin_code);
    if (tr.destination_code && !queried.has(tr.destination_code)) wave2Set.add(tr.destination_code);
  }
  const wave2 = [...wave2Set];
  for (const c of wave2) queried.add(c);
  console.log(`Wave 2: Querying ${wave2.length} newly discovered origin/destination terminals...`);
  const ok2 = await queryPool(wave2, catalog, 36);
  console.log(`Wave 2 done in ${((Date.now() - t0) / 1000).toFixed(1)}s | hubs_ok=${ok2} | unique_trains=${catalog.size}`);

  // Wave 3: If still finding many new terminals, do one more targeted expansion for branch-line termini
  const wave3Set = new Set();
  for (const tr of catalog.values()) {
    if (tr.origin_code && !queried.has(tr.origin_code)) wave3Set.add(tr.origin_code);
    if (tr.destination_code && !queried.has(tr.destination_code)) wave3Set.add(tr.destination_code);
  }
  if (wave3Set.size > 0) {
    const wave3 = [...wave3Set].slice(0, 400);
    for (const c of wave3) queried.add(c);
    console.log(`Wave 3: Querying ${wave3.length} branch-line terminals...`);
    const ok3 = await queryPool(wave3, catalog, 36);
    console.log(`Wave 3 done in ${((Date.now() - t0) / 1000).toFixed(1)}s | hubs_ok=${ok3} | unique_trains=${catalog.size}`);
  }

  const all = [...catalog.values()].sort((a, b) => a.train_number.localeCompare(b.train_number));

  // Stats summary
  const byPrefix = {};
  let vb = 0, ab = 0, nb = 0, sub = 0, spl = 0;
  for (const t of all) {
    const p = t.train_number[0];
    byPrefix[p] = (byPrefix[p] || 0) + 1;
    const nm = `${t.short_name} ${t.full_name}`.toLowerCase();
    if (nm.includes('vande')) vb++;
    if (nm.includes('amrit bharat')) ab++;
    if (nm.includes('namo bharat')) nb++;
    if (t.erail_type === 'EMU' || t.erail_type === 'Suburban' || p === '9' || p === '4' || p === '3') sub++;
    if (p === '0') spl++;
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(
    OUT_PATH,
    JSON.stringify({
      harvested_at: new Date().toISOString(),
      source: 'LIVE_ERAIL_2026_STATION_NETWORK',
      stations_queried: queried.size,
      total_unique_trains: all.length,
      summary: { vande_bharat: vb, amrit_bharat: ab, namo_bharat: nb, suburban_emu: sub, special_0xxxx: spl, by_prefix: byPrefix },
      trains: all
    })
  );

  console.log('\n=== HARVEST COMPLETE ===');
  console.log(JSON.stringify({
    elapsed_sec: Number(((Date.now() - t0) / 1000).toFixed(1)),
    stations_queried: queried.size,
    total_unique_live_2026_trains: all.length,
    vande_bharat: vb,
    amrit_bharat: ab,
    namo_bharat: nb,
    suburban_emu: sub,
    special_0xxxx: spl,
    by_prefix: byPrefix
  }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
