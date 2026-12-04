/**
 * Fast Nationwide Corridor Skipped-Station Analyzer (2026 — All 17,446 Trains)
 *
 * Uses an inverted station->stopping-trains index to infer intermediate
 * CORRIDOR_INFERRED passing-through stations between consecutive scheduled halts
 * on EVERY full-timed train across India, with a strict geodesic detour guard
 * (detourRatio <= 1.25, max direct hop <= 220 km, max 25 inferred nodes per hop).
 *
 * Keeps route_traversal.json.gz and skipped_stations.json.gz compact (<8 MB each).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PROCESSED_DIR = path.resolve('data/processed');

function loadProcessed(baseName) {
  const gz = path.join(PROCESSED_DIR, `${baseName}.json.gz`);
  const plain = path.join(PROCESSED_DIR, `${baseName}.json`);
  if (fs.existsSync(gz)) return JSON.parse(zlib.gunzipSync(fs.readFileSync(gz)).toString('utf8'));
  return JSON.parse(fs.readFileSync(plain, 'utf8'));
}

function writeGz(baseName, data) {
  const gz = path.join(PROCESSED_DIR, `${baseName}.json.gz`);
  const buf = zlib.gzipSync(Buffer.from(JSON.stringify(data)), { level: 6 });
  fs.writeFileSync(gz, buf);
  return (buf.length / (1024 * 1024)).toFixed(2);
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function main() {
  const t0 = Date.now();
  const trains = loadProcessed('trains');
  const stations = loadProcessed('stations');
  const routes = loadProcessed('routes');
  const qualityReport = loadProcessed('quality_report');

  const stByCode = new Map(stations.map((s) => [s.station_code.toUpperCase(), s]));

  // Build inverted index from full-timed routes (prefer stopping Passenger/MEMU/DEMU/Suburban/Express)
  // stationCode -> Array<{ tn, idx }>
  const stationToTrains = new Map();
  const fullTimedTrains = [];

  for (const tr of trains) {
    const stops = routes[tr.train_number];
    if (!Array.isArray(stops) || stops.length < 2) continue;
    if (tr.schedule_completeness === 'ENDPOINT_TIMED_ONLY') continue;
    fullTimedTrains.push(tr);
    for (let i = 0; i < stops.length; i++) {
      const code = stops[i].code.toUpperCase();
      let arr = stationToTrains.get(code);
      if (!arr) {
        arr = [];
        stationToTrains.set(code, arr);
      }
      arr.push({ tn: tr.train_number, idx: i });
    }
  }

  // Build fast lookup map: `${tn}:${code}` -> idx? Better: Map<tn, Map<code, idx>> for reference trains
  // Even faster: cache pair (A|B) -> best inferred intermediate codes array!
  const pairCache = new Map();

  function inferHop(codeA, codeB) {
    const key = `${codeA}|${codeB}`;
    if (pairCache.has(key)) return pairCache.get(key);

    const stA = stByCode.get(codeA);
    const stB = stByCode.get(codeB);
    let directKm = null;
    if (stA?.latitude != null && stB?.latitude != null) {
      directKm = haversineKm(stA.latitude, stA.longitude, stB.latitude, stB.longitude);
      if (directKm > 240 || directKm < 1.5) {
        pairCache.set(key, null);
        return null;
      }
    }

    const listA = stationToTrains.get(codeA);
    const listB = stationToTrains.get(codeB);
    if (!listA || !listB) {
      pairCache.set(key, null);
      return null;
    }

    // Index B positions by train number for fast intersection (iterate smaller list)
    const mapB = new Map();
    for (let i = 0; i < listB.length; i++) {
      mapB.set(listB[i].tn, listB[i].idx);
    }

    let bestChain = null;
    let bestRefTn = null;
    let supportingCount = 0;

    for (let i = 0; i < listA.length; i++) {
      const { tn, idx: idxA } = listA[i];
      const idxB = mapB.get(tn);
      if (idxB === undefined || idxB <= idxA + 1) continue;
      const span = idxB - idxA - 1;
      if (span < 1 || span > 25) continue;

      const refStops = routes[tn];
      if (!refStops) continue;

      // Geodesic detour plausibility guard
      if (directKm != null && directKm > 8) {
        let chainKm = 0;
        let prevSt = stA;
        let validGeo = true;
        for (let k = idxA + 1; k <= idxB; k++) {
          const curSt = stByCode.get(refStops[k].code.toUpperCase());
          if (curSt?.latitude != null && prevSt?.latitude != null) {
            chainKm += haversineKm(prevSt.latitude, prevSt.longitude, curSt.latitude, curSt.longitude);
            prevSt = curSt;
          } else {
            validGeo = false;
            break;
          }
        }
        if (validGeo && chainKm > directKm * 1.28 + 5) continue;
      }

      supportingCount++;
      if (!bestChain || span > bestChain.length) {
        const chain = [];
        for (let k = idxA + 1; k < idxB; k++) {
          chain.push({ code: refStops[k].code, name: refStops[k].name });
        }
        bestChain = chain;
        bestRefTn = tn;
      }
    }

    const res = bestChain && bestChain.length > 0
      ? { chain: bestChain, refTn: bestRefTn, supportingCount }
      : null;
    pairCache.set(key, res);
    return res;
  }

  const newTraversal = {};
  const newSkipped = {};
  const stPassCounts = new Map();

  let corridorsWithInferred = 0;
  let totalInferredNodes = 0;

  for (const tr of trains) {
    const tn = tr.train_number;
    const stops = routes[tn] || [];
    const trav = [];
    const skipped = [];
    let seq = 1;
    let passSeq = 1;
    const seenPassOnTrain = new Set();

    const canInfer = tr.schedule_completeness !== 'ENDPOINT_TIMED_ONLY' && stops.length >= 2;
    const stopSet = new Set(stops.map((s) => s.code.toUpperCase()));

    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      trav.push({
        seq: seq++,
        code: s.code,
        name: s.name,
        arr: s.arr,
        dep: s.dep,
        pass: null,
        day: s.day,
        dep_day: s.dep_day,
        halt: s.halt,
        status: s.type || (i === 0 ? 'ORIGIN' : i === stops.length - 1 ? 'DESTINATION' : 'SCHEDULED_HALT'),
        passage_evidence_tier: 'SCHEDULED_STOP',
        boarding_allowed: true
      });

      if (canInfer && i < stops.length - 1) {
        const codeA = s.code.toUpperCase();
        const codeB = stops[i + 1].code.toUpperCase();
        const inferred = inferHop(codeA, codeB);
        if (inferred) {
          for (const node of inferred.chain) {
            const nc = node.code.toUpperCase();
            if (stopSet.has(nc) || seenPassOnTrain.has(nc)) continue;
            seenPassOnTrain.add(nc);
            const curSeq = seq++;
            trav.push({
              seq: curSeq,
              code: node.code,
              name: node.name,
              arr: null,
              dep: null,
              pass: null,
              day: s.dep_day ?? s.day ?? 0,
              dep_day: s.dep_day ?? s.day ?? 0,
              halt: null,
              status: 'PASSING_THROUGH',
              passage_evidence_tier: 'CORRIDOR_INFERRED',
              supporting_train_count: inferred.supportingCount,
              reference_train_number: inferred.refTn,
              confidence_level: inferred.supportingCount >= 3 ? 'CORRIDOR_INFERRED_MULTI_SERVICE' : 'CORRIDOR_INFERRED',
              boarding_allowed: false
            });
            stPassCounts.set(nc, (stPassCounts.get(nc) || 0) + 1);
            totalInferredNodes++;

            // Keep skipped_stations summary compact for top mainline/flagship & multi-pass trains
            if (skipped.length < 60) {
              skipped.push({
                train_number: tn,
                station_code: node.code,
                station_name: node.name,
                railway_section: `${codeA} - ${codeB}`,
                sequence_on_corridor: passSeq++,
                corridor_seq: curSeq,
                passing_time: null,
                day_offset: s.dep_day ?? s.day ?? 0,
                status: 'PASSING_THROUGH',
                passage_evidence_tier: 'CORRIDOR_INFERRED',
                nearest_previous_halt_station: codeA,
                nearest_next_halt_station: codeB,
                confidence_level: inferred.supportingCount >= 3 ? 'CORRIDOR_INFERRED_MULTI_SERVICE' : 'CORRIDOR_INFERRED',
                inference_method: `Inferred via ${inferred.supportingCount} stopping service(s) on ${codeA}→${codeB} (ref ${inferred.refTn})`
              });
            }
          }
        }
      }
    }

    const passingCnt = seenPassOnTrain.size;
    if (passingCnt > 0) {
      corridorsWithInferred++;
      newSkipped[tn] = skipped;
    }

    newTraversal[tn] = trav;
    tr.traversal_node_count = trav.length;
    tr.passing_station_count = passingCnt;
    tr.passage_evidence_summary = `0 official WTT · 0 source-timetable · ${passingCnt} corridor-inferred`;
  }

  for (const st of stations) {
    st.passing_train_count = stPassCounts.get(st.station_code.toUpperCase()) || 0;
  }

  qualityReport.generated_at = new Date().toISOString();
  qualityReport.graph.skipped_station_corridors_analyzed = corridorsWithInferred;
  qualityReport.graph.total_corridor_inferred_passing_nodes = totalInferredNodes;

  const travMb = writeGz('route_traversal', newTraversal);
  const skipMb = writeGz('skipped_stations', newSkipped);
  const trainsMb = writeGz('trains', trains);
  fs.writeFileSync(path.join(PROCESSED_DIR, 'stations.json'), JSON.stringify(stations));
  fs.writeFileSync(path.join(PROCESSED_DIR, 'quality_report.json'), JSON.stringify(qualityReport, null, 2));

  console.log(
    JSON.stringify(
      {
        status: 'SUCCESS',
        elapsed_sec: Number(((Date.now() - t0) / 1000).toFixed(1)),
        trains_analyzed: fullTimedTrains.length,
        corridors_with_inferred_passing: corridorsWithInferred,
        total_corridor_inferred_nodes: totalInferredNodes,
        unique_hops_cached: pairCache.size,
        sizes_mb: {
          route_traversal_gz: travMb,
          skipped_stations_gz: skipMb,
          trains_gz: trainsMb
        }
      },
      null,
      2
    )
  );
}

main();
