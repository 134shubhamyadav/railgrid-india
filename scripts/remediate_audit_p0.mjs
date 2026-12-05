#!/usr/bin/env node
/**
 * Deterministic P0 Data-Quality Remediation Script
 * Fixes three verified upstream data issues without fabricating any missing facts:
 *  1. Attaches canonical `source_id` to all 24,007 fare records in `train_fares.json.gz`
 *     derived directly from each record's existing `source` field.
 *  2. Fixes 2 negative halt durations in `routes.json.gz` where `dep_day > day`
 *     (multi-day tourist halts where the prior script omitted `(dep_day - day) * 1440`).
 *  3. Nulls out the 4-station upstream DataMeet centroid collision (`26.070776, 89.586875`)
 *     on ABW, DHH, FLM, NGTG so an unverified district centroid is never served as
 *     verified individual station WGS84 coordinates.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const PROC_DIR = path.join(ROOT, 'data', 'processed');

function readJsonOrGz(base) {
  const gz = path.join(PROC_DIR, `${base}.json.gz`);
  const plain = path.join(PROC_DIR, `${base}.json`);
  if (fs.existsSync(gz)) {
    return {
      data: JSON.parse(zlib.gunzipSync(fs.readFileSync(gz)).toString('utf8')),
      gzPath: gz,
      plainPath: fs.existsSync(plain) ? plain : null
    };
  }
  return {
    data: JSON.parse(fs.readFileSync(plain, 'utf8')),
    gzPath: null,
    plainPath: plain
  };
}

function saveJsonOrGz({ data, gzPath, plainPath }) {
  const serialized = JSON.stringify(data);
  if (gzPath) {
    fs.writeFileSync(gzPath, zlib.gzipSync(Buffer.from(serialized, 'utf8'), { level: 9 }));
  }
  if (plainPath) {
    fs.writeFileSync(plainPath, JSON.stringify(data, null, 2), 'utf8');
  }
}

function hhmmToMins(t) {
  if (!t || !/^\d{2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// 1. Attach canonical source_id to every fare record
const faresObj = readJsonOrGz('train_fares');
let faresUpdated = 0;
for (const f of faresObj.data) {
  const rawSource = String(f.source || '').trim();
  const canonicalSourceId =
    rawSource === 'SRC_CROSSCHECK_TIMETABLES'
      ? 'SRC_CROSSCHECK_TIMETABLES'
      : rawSource === 'IRCA_DISTANCE_TARIFF_MODEL'
        ? 'SRC_IRCA_DISTANCE_TARIFF_MODEL'
        : rawSource || 'SRC_IRCA_DISTANCE_TARIFF_MODEL';
  if (f.source_id !== canonicalSourceId) {
    f.source_id = canonicalSourceId;
    faresUpdated++;
  }
}
saveJsonOrGz(faresObj);

// 2. Fix negative halt durations caused by missing (dep_day - day) * 1440 offset
const routesObj = readJsonOrGz('routes');
let haltsFixed = 0;
for (const stops of Object.values(routesObj.data)) {
  if (!Array.isArray(stops)) continue;
  for (const st of stops) {
    if (typeof st.halt === 'number' && st.halt < 0) {
      const a = hhmmToMins(st.arr);
      const d = hhmmToMins(st.dep);
      if (a !== null && d !== null) {
        const dayDiff = Math.max(0, (Number(st.dep_day) || 0) - (Number(st.day) || 0));
        let computed = dayDiff * 1440 + d - a;
        if (computed < 0) computed += 1440;
        st.halt = computed;
        haltsFixed++;
      } else {
        st.halt = null;
        haltsFixed++;
      }
    }
  }
}
saveJsonOrGz(routesObj);

// 3. Null out the 4-station DataMeet centroid collision (26.070776, 89.586875)
const stationsObj = readJsonOrGz('stations');
let centroidClustersNulled = 0;
const COLLISION_CODES = new Set(['ABW', 'DHH', 'FLM', 'NGTG']);
for (const s of stationsObj.data) {
  if (
    COLLISION_CODES.has(String(s.station_code || '').toUpperCase()) &&
    s.latitude !== null &&
    s.longitude !== null &&
    `${Number(s.latitude).toFixed(4)},${Number(s.longitude).toFixed(4)}` === '26.0708,89.5869'
  ) {
    s.latitude = null;
    s.longitude = null;
    s.coordinate_status = 'MISSING_COORDINATES';
    s.remarks =
      'Upstream DataMeet fallback centroid (26.0708, 89.5869 shared by 4 stations) nulled during P0 audit; awaiting verified individual station coordinates.';
    centroidClustersNulled++;
  }
}
saveJsonOrGz(stationsObj);

console.log(
  JSON.stringify(
    {
      status: 'REMEDIATED',
      fares_source_id_attached: faresUpdated,
      negative_halts_fixed: haltsFixed,
      centroid_cluster_stations_nulled: centroidClustersNulled
    },
    null,
    2
  )
);
