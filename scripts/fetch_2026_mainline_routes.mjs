#!/usr/bin/env node
/**
 * Phase 2: Fetch Live 2026 Stop-by-Stop Timetables (TRAINROUTE) for All Mainline & Flagship Trains
 * Fetches verified 2026 schedules (stops, arr/dep, halt, distance, day, zone, division, lat/lng)
 * from eRail.in for all Vande Bharat, Amrit Bharat, Namo Bharat, Rajdhani, Shatabdi, Duronto,
 * Superfast, Express, Mail (1xxxx, 2xxxx, 8xxxx, 948xx) + currently active trains needing updates.
 * Uses polite concurrency (16) + retry + checkpoint saves to data/raw/erail_2026_routes_cache.json.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, 'data', 'raw', 'erail_2026_catalog.json');
const CACHE_PATH = path.join(ROOT, 'data', 'raw', 'erail_2026_routes_cache.json');

function normTime(t) {
  const s = String(t || '').trim().replace('.', ':');
  return /^\d{2}:\d{2}$/.test(s) ? s : null;
}

function parseTrainRoute(txt) {
  if (!txt || !txt.includes('^')) return null;
  const parts = txt.split('^').slice(1);
  const stops = [];
  for (let i = 0; i < parts.length; i++) {
    const c = parts[i].split('~');
    if (c.length < 10) continue;
    const code = String(c[1] || '').trim().toUpperCase();
    const name = String(c[2] || '').trim();
    if (!code) continue;
    const arrRaw = String(c[3] || '').trim();
    const depRaw = String(c[4] || '').trim();
    const arr = arrRaw === 'First' ? null : normTime(arrRaw);
    const dep = depRaw === 'Last' ? null : normTime(depRaw);
    const halt = Number.isFinite(Number(c[5])) ? Number(c[5]) : null;
    const dist = Number.isFinite(Number(c[6])) ? Number(c[6]) : null;
    const day1 = Number(c[7]);
    const day0 = Number.isFinite(day1) && day1 >= 1 ? day1 - 1 : 0;
    const zone = String(c[10] || '').trim().toUpperCase() || null;
    const div = String(c[11] || '').trim().toUpperCase() || null;
    const lat = c[14] && Number.isFinite(Number(c[14])) && Number(c[14]) !== 0 ? Number(Number(c[14]).toFixed(6)) : null;
    const lng = c[15] && Number.isFinite(Number(c[15])) && Number(c[15]) !== 0 ? Number(Number(c[15]).toFixed(6)) : null;
    const elapsedDep = c[17] && Number.isFinite(Number(c[17])) ? Number(c[17]) : null;
    const elapsedArr = c[16] && Number.isFinite(Number(c[16])) ? Number(c[16]) : null;
    stops.push({
      seq: stops.length + 1,
      code,
      name,
      arr,
      dep,
      halt: i === 0 || i === parts.length - 1 ? null : halt,
      dist,
      day: day0,
      zone,
      div,
      lat,
      lng,
      elapsedArr,
      elapsedDep
    });
  }
  if (stops.length < 2) return null;
  // Normalize dep_day for midnight crossings
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i];
    let depDay = s.day;
    if (s.arr && s.dep && s.dep < s.arr) {
      depDay = s.day + 1;
    }
    s.dep_day = depDay;
  }
  const last = stops[stops.length - 1];
  return {
    total_distance_km: last.dist && last.dist > 0 ? Math.round(last.dist) : null,
    total_travel_mins: last.elapsedArr && last.elapsedArr > 0 ? Math.round(last.elapsedArr) : null,
    stops
  };
}

async function fetchRoute(tid) {
  const url = `https://erail.in/data.aspx?Action=TRAINROUTE&Password=2012&Data1=${encodeURIComponent(tid)}&Data2=0&Cache=true`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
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
      const parsed = parseTrainRoute(txt);
      if (parsed) return parsed;
    } catch {
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }
  return null;
}

async function main() {
  const t0 = Date.now();
  const cat = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  let cache = {};
  if (fs.existsSync(CACHE_PATH)) {
    try {
      cache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    } catch {
      cache = {};
    }
  }

  // Select ALL mainline & flagship live 2026 trains (1xxxx, 2xxxx, 8xxxx, Vande Bharat, Amrit Bharat, Namo Bharat)
  const targets = cat.trains.filter((t) => {
    if (!t.erail_train_id) return false;
    if (cache[t.train_number]?.stops?.length >= 2) return false;
    const p = t.train_number[0];
    const nm = `${t.short_name} ${t.full_name}`.toLowerCase();
    return (
      p === '1' ||
      p === '2' ||
      p === '8' ||
      nm.includes('vande') ||
      nm.includes('amrit bharat') ||
      nm.includes('namo bharat')
    );
  });

  console.log(`Fetching live 2026 TRAINROUTE for ${targets.length} mainline/flagship trains (cached: ${Object.keys(cache).length})...`);

  let idx = 0;
  let ok = 0;
  let fail = 0;
  const CONCURRENCY = 16;

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= targets.length) break;
      const tr = targets[i];
      const parsed = await fetchRoute(tr.erail_train_id);
      if (parsed) {
        cache[tr.train_number] = parsed;
        ok++;
      } else {
        fail++;
      }
      const done = ok + fail;
      if (done % 500 === 0 || done === targets.length) {
        const dt = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`  Progress: ${done}/${targets.length} | ok=${ok} | fail=${fail} | elapsed=${dt}s`);
        fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));

  console.log(
    JSON.stringify(
      {
        status: 'DONE',
        elapsed_sec: Number(((Date.now() - t0) / 1000).toFixed(1)),
        newly_fetched_ok: ok,
        failed: fail,
        total_cached_routes: Object.keys(cache).length
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
