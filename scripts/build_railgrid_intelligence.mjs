#!/usr/bin/env node
/**
 * RailGrid 2.0 Data Intelligence Builder
 *
 * Deterministically generates three source-backed, non-destructive intelligence reports
 * directly from the verified processed datasets and audit logs on disk:
 *   1. datasets/quality-reports/changelog-feed.json         (Change Intelligence feed)
 *   2. datasets/quality-reports/station-reconciliation.json (Proposal-only reconciliation queue)
 *   3. datasets/quality-reports/network-topology.json       (Physical OSM vs timetable graph analysis)
 *
 * STRICT HONESTY RULE: This script NEVER modifies stations.json, trains.json.gz,
 * routes.json.gz, or any fare record. All reconciliation entries are proposals requiring
 * independent verification before acceptance.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const QR = path.join(ROOT, 'datasets', 'quality-reports');

function readJson(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) return null;
  return JSON.parse(fs.readFileSync(abs, 'utf8'));
}

function readJsonGz(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) return null;
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(abs)).toString('utf8'));
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function majorityVote(map) {
  let bestKey = null;
  let bestCount = 0;
  let total = 0;
  for (const [k, v] of map.entries()) {
    total += v;
    if (v > bestCount) {
      bestKey = k;
      bestCount = v;
    }
  }
  return { bestKey, bestCount, total, share: total > 0 ? Number((bestCount / total).toFixed(3)) : 0 };
}

function main() {
  const manifest = readJson('datasets/manifest.json') || {};
  const datasetVersion = manifest.dataset_version || '2027.01.01';
  const generatedAt = new Date().toISOString();

  const stations = readJson('data/processed/stations.json') || [];
  const trains = readJsonGz('data/processed/trains.json.gz') || [];
  const routesByTrain = readJsonGz('data/processed/routes.json.gz') || {};
  const sections = readJsonGz('data/processed/sections.json.gz') || [];
  const osmTracks = readJsonGz('data/processed/osm_corridor_tracks.geojson.gz') || { features: [] };
  const corrLog = readJson('data/processed/correction_log.json') || { summary: {}, sample_records: [] };
  const aliasReg = readJson('datasets/registries/station_alias_registry.json') || { aliases: [] };
  const forensicLog = readJson('datasets/quality-reports/forensic-repair-log-2026-12-31.json');
  const suburbanLog = readJson('datasets/quality-reports/suburban-sync-log-2027-01-01.json');
  const wikidataAudit = readJson('datasets/quality-reports/wikidata-and-pip-audit.json');

  const stationByCode = new Map(stations.map((s) => [String(s.station_code).toUpperCase(), s]));
  const trainByNumber = new Map(trains.map((t) => [String(t.train_number), t]));

  const adj = new Map();
  for (const sec of sections) {
    const a = String(sec.from).toUpperCase();
    const b = String(sec.to).toUpperCase();
    const w = Number(sec.combined_trains || 0);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ code: b, combined_trains: w, km: sec.straight_line_km ?? null });
    adj.get(b).push({ code: a, combined_trains: w, km: sec.straight_line_km ?? null });
  }

  const trainsByStation = new Map();
  for (const [tNum, stops] of Object.entries(routesByTrain)) {
    if (!Array.isArray(stops)) continue;
    for (const st of stops) {
      const code = String(st.code || '').toUpperCase();
      if (!code) continue;
      if (!trainsByStation.has(code)) trainsByStation.set(code, []);
      trainsByStation.get(code).push(tNum);
    }
  }

  const changes = [];
  let seq = 1;
  const pushChange = (entry) => {
    changes.push({
      change_id: `CHG_${String(seq++).padStart(5, '0')}`,
      detected_at: entry.detected_at,
      category: entry.category,
      entity_type: entry.entity_type,
      entity_id: String(entry.entity_id),
      field: entry.field,
      previous_value: entry.previous_value ?? null,
      new_value: entry.new_value ?? null,
      source: entry.source,
      verification_status: entry.verification_status,
      rationale: entry.rationale
    });
  };

  if (suburbanLog && Array.isArray(suburbanLog.added_train_numbers)) {
    const syncDate = suburbanLog.sync_date || '2027-01-01';
    for (const tNum of suburbanLog.added_train_numbers) {
      const tr = trainByNumber.get(String(tNum));
      pushChange({
        detected_at: syncDate,
        category: 'TRAIN_ADDED',
        entity_type: 'train',
        entity_id: tNum,
        field: 'train_catalog',
        previous_value: null,
        new_value: tr ? `${tr.train_name} (${tr.origin_code}→${tr.destination_code}, ${tr.stop_count} stops)` : `${tNum}`,
        source: suburbanLog.run_id || 'SUBURBAN_SYNC_2027_01_01',
        verification_status: 'LIVE_SYNC_VERIFIED',
        rationale: `Added during nationwide suburban/local scan (${suburbanLog.hubs_succeeded}/${suburbanLog.hubs_targeted} hubs scanned).`
      });
    }
  }

  if (forensicLog) {
    const repDate = String(forensicLog.repaired_at || '2026-12-31').slice(0, 10);
    const batchItems = [
      {
        category: 'ZONE_REPAIRED',
        entity_type: 'station',
        entity_id: 'NETWORK',
        field: 'railway_zone_code',
        previous_value: 'Missing or legacy zone tag',
        new_value: `${forensicLog.stations_zone_fixed_override} overrides + ${forensicLog.stations_zone_fixed_division} division-inferred + ${forensicLog.stations_zone_transferred_scor} transferred to SCoR`,
        rationale: 'Reconciled station railway zones using division rosters and South Coast Railway (SCoR) jurisdiction.'
      },
      {
        category: 'METADATA_NORMALIZED',
        entity_type: 'station',
        entity_id: 'NETWORK',
        field: 'railway_division_name',
        previous_value: 'Unnormalized division strings',
        new_value: `${forensicLog.stations_division_normalized} normalized records`,
        rationale: 'Standardized station division names against the 70-division Ministry of Railways roster.'
      },
      {
        category: 'METADATA_NORMALIZED',
        entity_type: 'station',
        entity_id: 'NETWORK',
        field: 'country_code',
        previous_value: 'Untagged',
        new_value: JSON.stringify(forensicLog.stations_country_code_tagged),
        rationale: 'Explicitly separated cross-border stations (BD, NP) from domestic Indian Railways stations (IN).'
      },
      {
        category: 'OSM_TRACK_CLEANED',
        entity_type: 'osm_track',
        entity_id: 'OSM_LAYER',
        field: 'feature_count',
        previous_value: String(forensicLog.osm_raw_features),
        new_value: String(forensicLog.osm_kept_features),
        rationale: `Removed ${forensicLog.osm_zero_length_removed} zero-length degenerate OSM track features (ODbL 1.0).`
      },
      {
        category: 'METADATA_NORMALIZED',
        entity_type: 'train',
        entity_id: 'NETWORK',
        field: 'validity_status',
        previous_value: 'Absent',
        new_value: `${forensicLog.trains_validity_fields_added} trains tagged with valid_from/valid_until/validity_status`,
        rationale: 'Separated active 2026–2027 trains from historical catalog records without deleting history.'
      }
    ];
    for (const item of batchItems) {
      pushChange({
        detected_at: repDate,
        source: 'FORENSIC_REPAIR_2026_12_31',
        verification_status: 'VERIFIED_INTERNAL_AUDIT',
        ...item
      });
    }
  }

  for (const al of aliasReg.aliases || []) {
    pushChange({
      detected_at: al.effective_date || '2018-01-01',
      category: 'STATION_RENAMED',
      entity_type: 'station',
      entity_id: al.canonical_code,
      field: 'station_code',
      previous_value: al.old_code,
      new_value: al.canonical_code,
      source: al.source || 'STATION_ALIAS_REGISTRY',
      verification_status: 'VERIFIED_OFFICIAL',
      rationale: al.reason || `Station code transitioned from ${al.old_code} to ${al.canonical_code}.`
    });
  }

  const corrSamples = Array.isArray(corrLog.sample_records) ? corrLog.sample_records : [];
  for (const rec of corrSamples.slice(0, 150)) {
    const isRouteBatch = rec.station_code === 'NETWORK';
    pushChange({
      detected_at: rec.correction_date || '2026-11-22',
      category: isRouteBatch ? 'SCHEDULE_BATCH_REPAIR' : 'STOP_RECLASSIFIED',
      entity_type: 'route',
      entity_id: rec.train_number && rec.train_number !== 'ALL' ? `${rec.train_number}:${rec.station_code}` : (rec.correction_id || 'NETWORK'),
      field: rec.dataset_name || 'stop_type',
      previous_value: rec.original_value ?? null,
      new_value: rec.corrected_value ?? null,
      source: rec.correction_source || 'CORRECTION_LOG',
      verification_status: rec.verification_status || 'AUDITED',
      rationale: rec.correction_reason || 'Recorded in immutable data_correction_log.'
    });
  }

  changes.sort((a, b) => String(b.detected_at).localeCompare(String(a.detected_at)));

  const changesByCategory = {};
  const changesByDate = {};
  for (const c of changes) {
    changesByCategory[c.category] = (changesByCategory[c.category] || 0) + 1;
    changesByDate[c.detected_at] = (changesByDate[c.detected_at] || 0) + 1;
  }

  const changelogFeed = {
    schema_version: '1.0.0',
    dataset_version: datasetVersion,
    generated_at: generatedAt,
    snapshot_window: {
      earliest_change_date: changes.length ? changes[changes.length - 1].detected_at : null,
      latest_change_date: changes.length ? changes[0].detected_at : null
    },
    summary: {
      total_events: changes.length,
      by_category: changesByCategory,
      by_date: changesByDate,
      underlying_corrections_total: corrLog.summary?.total_corrections_applied || 0,
      suburban_sync_added_trains: suburbanLog?.added_trains_count || 0,
      suburban_sync_skipped_trains: suburbanLog?.skipped_reasons
        ? Object.values(suburbanLog.skipped_reasons).reduce((a, b) => a + Number(b || 0), 0)
        : 0
    },
    events: changes
  };

  const proposals = [];
  let pSeq = 1;

  for (const st of stations) {
    const code = String(st.station_code).toUpperCase();
    const neighbors = adj.get(code) || [];
    const haltingTrainNums = trainsByStation.get(code) || [];
    const isCrossBorder = st.country_code && st.country_code !== 'IN';

    if (st.latitude === null || st.longitude === null || !Number.isFinite(st.latitude) || !Number.isFinite(st.longitude)) {
      const geoNeighbors = neighbors
        .map((n) => stationByCode.get(n.code))
        .filter((ns) => ns && ns.latitude !== null && ns.longitude !== null);

      let corridorEstimate = null;
      let confidence = 'NEEDS_EXTERNAL_SURVEY';
      if (geoNeighbors.length >= 2) {
        const avgLat = geoNeighbors.reduce((s, n) => s + n.latitude, 0) / geoNeighbors.length;
        const avgLng = geoNeighbors.reduce((s, n) => s + n.longitude, 0) / geoNeighbors.length;
        const maxSpreadKm = Math.max(...geoNeighbors.map((n) => haversineKm(avgLat, avgLng, n.latitude, n.longitude)));
        corridorEstimate = {
          centroid_lat: Number(avgLat.toFixed(5)),
          centroid_lng: Number(avgLng.toFixed(5)),
          neighbor_spread_km: Number(maxSpreadKm.toFixed(2)),
          neighbor_codes: geoNeighbors.slice(0, 6).map((n) => n.station_code),
          note: 'CORRIDOR_BOUND_ONLY — average of adjacent geocoded timetable stops, NOT verified station coordinates.'
        };
        confidence = maxSpreadKm <= 15 ? 'LOW_CORRIDOR_BOUND' : 'NEEDS_EXTERNAL_SURVEY';
      } else if (geoNeighbors.length === 1) {
        corridorEstimate = {
          anchor_code: geoNeighbors[0].station_code,
          anchor_lat: geoNeighbors[0].latitude,
          anchor_lng: geoNeighbors[0].longitude,
          note: 'Single adjacent geocoded stop only — requires Wikidata/OSM/Railway Board lookup.'
        };
      }

      proposals.push({
        proposal_id: `REC_${String(pSeq++).padStart(5, '0')}`,
        station_code: code,
        station_name: st.station_name,
        issue: 'missing_coords',
        current_value: null,
        proposed_value: corridorEstimate,
        confidence,
        action_status: 'PROPOSED_REVIEW_REQUIRED',
        evidence: {
          country_code: st.country_code || 'IN',
          zone: st.railway_zone_code || null,
          state: st.state || null,
          halting_trains: haltingTrainNums.length,
          geocoded_neighbors: geoNeighbors.length
        },
        recommended_sources: ['OpenStreetMap railway=station', 'Wikidata P625', 'Indian Railways System Map']
      });
    }

    if (!st.railway_zone_code) {
      const zoneVotes = new Map();
      for (const tNum of haltingTrainNums) {
        const z = trainByNumber.get(tNum)?.zone_code;
        if (z) zoneVotes.set(z, (zoneVotes.get(z) || 0) + 1);
      }
      for (const n of neighbors) {
        const z = stationByCode.get(n.code)?.railway_zone_code;
        if (z) zoneVotes.set(z, (zoneVotes.get(z) || 0) + Math.max(1, Math.min(3, Math.round(n.combined_trains / 10))));
      }
      const vote = majorityVote(zoneVotes);
      proposals.push({
        proposal_id: `REC_${String(pSeq++).padStart(5, '0')}`,
        station_code: code,
        station_name: st.station_name,
        issue: 'missing_zone',
        current_value: null,
        proposed_value: vote.bestKey ? { railway_zone_code: vote.bestKey, vote_share: vote.share, votes: vote.bestCount, total_votes: vote.total } : null,
        confidence: isCrossBorder
          ? 'CROSS_BORDER_EXEMPT'
          : vote.bestKey && vote.share >= 0.8 && vote.total >= 2
            ? 'HIGH'
            : vote.bestKey && vote.share >= 0.6
              ? 'MEDIUM'
              : 'NEEDS_EXTERNAL_SURVEY',
        action_status: 'PROPOSED_REVIEW_REQUIRED',
        evidence: {
          country_code: st.country_code || 'IN',
          state: st.state || null,
          division: st.railway_division_name || null,
          halting_trains: haltingTrainNums.length,
          neighbor_count: neighbors.length
        },
        recommended_sources: ['Railway Board Zonal Jurisdiction Gazetteer', 'IR Divisional Boundary PDF']
      });
    }

    if (!st.railway_division_name) {
      const divVotes = new Map();
      for (const n of neighbors) {
        const ns = stationByCode.get(n.code);
        if (!ns?.railway_division_name) continue;
        if (st.railway_zone_code && ns.railway_zone_code && ns.railway_zone_code !== st.railway_zone_code) continue;
        const key = `${ns.railway_zone_code || 'UNK'}::${ns.railway_division_name}`;
        divVotes.set(key, (divVotes.get(key) || 0) + 1);
      }
      const vote = majorityVote(divVotes);
      const proposedDiv = vote.bestKey
        ? {
            zone_code: vote.bestKey.split('::')[0],
            railway_division_name: vote.bestKey.split('::')[1],
            vote_share: vote.share,
            neighbor_votes: vote.bestCount,
            total_neighbor_votes: vote.total
          }
        : null;
      proposals.push({
        proposal_id: `REC_${String(pSeq++).padStart(5, '0')}`,
        station_code: code,
        station_name: st.station_name,
        issue: 'missing_division',
        current_value: null,
        proposed_value: proposedDiv,
        confidence: isCrossBorder
          ? 'CROSS_BORDER_EXEMPT'
          : vote.bestKey && vote.share >= 0.8 && vote.total >= 2
            ? 'HIGH'
            : vote.bestKey && vote.share >= 0.6
              ? 'MEDIUM'
              : 'NEEDS_EXTERNAL_SURVEY',
        action_status: 'PROPOSED_REVIEW_REQUIRED',
        evidence: {
          country_code: st.country_code || 'IN',
          zone: st.railway_zone_code || null,
          state: st.state || null,
          neighbor_count: neighbors.length
        },
        recommended_sources: ['Divisional Working Time Table (WTT)', 'Indian Railways Zone Division Roster']
      });
    }

    if (!st.state) {
      const stateVotes = new Map();
      for (const n of neighbors) {
        const sName = stationByCode.get(n.code)?.state;
        if (sName) stateVotes.set(sName, (stateVotes.get(sName) || 0) + 1);
      }
      const vote = majorityVote(stateVotes);
      proposals.push({
        proposal_id: `REC_${String(pSeq++).padStart(5, '0')}`,
        station_code: code,
        station_name: st.station_name,
        issue: 'missing_state',
        current_value: null,
        proposed_value: isCrossBorder
          ? { country_code: st.country_code, note: 'Non-Indian cross-border station' }
          : vote.bestKey
            ? { state: vote.bestKey, vote_share: vote.share, neighbor_votes: vote.bestCount }
            : null,
        confidence: isCrossBorder ? 'CROSS_BORDER_EXEMPT' : vote.bestKey && vote.share >= 0.85 ? 'MEDIUM' : 'NEEDS_EXTERNAL_SURVEY',
        action_status: 'PROPOSED_REVIEW_REQUIRED',
        evidence: {
          country_code: st.country_code || 'IN',
          has_coords: st.latitude !== null && st.longitude !== null,
          neighbor_count: neighbors.length
        },
        recommended_sources: ['India States GeoJSON Point-in-Polygon', 'Survey of India Administrative Boundaries']
      });
    }
  }

  for (const out of wikidataAudit?.wikidata_outliers_sample || []) {
    proposals.push({
      proposal_id: `REC_${String(pSeq++).padStart(5, '0')}`,
      station_code: String(out.station_code).toUpperCase(),
      station_name: out.station_name,
      issue: 'coord_outlier',
      current_value: { lat: out.local_coord?.[0], lng: out.local_coord?.[1] },
      proposed_value: {
        wikidata_qid: out.wikidata_qid,
        wikidata_lat: out.wikidata_coord?.[0],
        wikidata_lng: out.wikidata_coord?.[1],
        offset_km: out.delta_km
      },
      confidence: 'MANUAL_REVIEW',
      action_status: out.repaired ? 'REPAIRED' : 'PROPOSED_REVIEW_REQUIRED',
      evidence: {
        audit_source: 'wikidata-and-pip-audit.json',
        executed_at: wikidataAudit?.executed_at || null
      },
      recommended_sources: ['Wikidata CC0', 'OpenStreetMap Satellite Inspection']
    });
  }

  const issueCounts = {};
  const confidenceCounts = {};
  for (const p of proposals) {
    issueCounts[p.issue] = (issueCounts[p.issue] || 0) + 1;
    confidenceCounts[p.confidence] = (confidenceCounts[p.confidence] || 0) + 1;
  }

  const reconciliationReport = {
    schema_version: '1.0.0',
    dataset_version: datasetVersion,
    generated_at: generatedAt,
    policy: 'PROPOSAL_ONLY — Zero records were auto-overwritten. High-confidence proposals still require independent source confirmation before merging into station master.',
    summary: {
      stations_audited: stations.length,
      total_proposals: proposals.length,
      by_issue: issueCounts,
      by_confidence: confidenceCounts,
      auto_applied_count: 0
    },
    proposals
  };

  const osmFeatures = Array.isArray(osmTracks.features) ? osmTracks.features : [];
  const gaugeCounts = {};
  const electrifiedCounts = {};
  const usageCounts = {};
  let totalOsmVertices = 0;
  let totalOsmLengthKm = 0;
  let namedFeatures = 0;

  for (const f of osmFeatures) {
    const p = f.properties || {};
    const g = p.gauge ? String(p.gauge) : 'UNSPECIFIED';
    const e = p.electrified ? String(p.electrified) : 'UNSPECIFIED';
    const u = p.usage ? String(p.usage) : 'UNSPECIFIED';
    gaugeCounts[g] = (gaugeCounts[g] || 0) + 1;
    electrifiedCounts[e] = (electrifiedCounts[e] || 0) + 1;
    usageCounts[u] = (usageCounts[u] || 0) + 1;
    if (p.name) namedFeatures++;

    const geom = f.geometry;
    if (geom && geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
      totalOsmVertices += geom.coordinates.length;
      for (let i = 1; i < geom.coordinates.length; i++) {
        const [lng1, lat1] = geom.coordinates[i - 1];
        const [lng2, lat2] = geom.coordinates[i];
        if (Number.isFinite(lat1) && Number.isFinite(lng1) && Number.isFinite(lat2) && Number.isFinite(lng2)) {
          totalOsmLengthKm += haversineKm(lat1, lng1, lat2, lng2);
        }
      }
    }
  }

  const degreeBuckets = { '0_isolated': 0, '1_terminal_or_spur': 0, '2_through_station': 0, '3_to_4_junction': 0, '5_plus_major_hub': 0 };
  const topHubs = [];
  const classificationCounts = {};
  let totalSectionKm = 0;
  for (const sec of sections) {
    const c = sec.section_classification || 'UNCLASSIFIED';
    classificationCounts[c] = (classificationCounts[c] || 0) + 1;
    if (Number.isFinite(sec.straight_line_km)) totalSectionKm += Number(sec.straight_line_km);
  }

  for (const st of stations) {
    const code = String(st.station_code).toUpperCase();
    const list = adj.get(code) || [];
    const deg = list.length;
    if (deg === 0) degreeBuckets['0_isolated']++;
    else if (deg === 1) degreeBuckets['1_terminal_or_spur']++;
    else if (deg === 2) degreeBuckets['2_through_station']++;
    else if (deg <= 4) degreeBuckets['3_to_4_junction']++;
    else degreeBuckets['5_plus_major_hub']++;

    if (deg >= 4) {
      const totalTrainsThroughEdges = list.reduce((s, e) => s + e.combined_trains, 0);
      topHubs.push({
        station_code: code,
        station_name: st.station_name,
        railway_zone_code: st.railway_zone_code || null,
        state: st.state || null,
        adjacent_section_count: deg,
        combined_edge_train_volume: totalTrainsThroughEdges
      });
    }
  }
  topHubs.sort((a, b) => b.adjacent_section_count - a.adjacent_section_count || b.combined_edge_train_volume - a.combined_edge_train_volume);

  const pct = (n, denom) => (denom > 0 ? Number(((n / denom) * 100).toFixed(1)) : 0);

  const topologyReport = {
    schema_version: '1.0.0',
    dataset_version: datasetVersion,
    generated_at: generatedAt,
    separation_policy:
      'RailGrid strictly separates ODbL 1.0 physical OpenStreetMap track centerlines from CC BY 4.0 timetable-reconstructed station links. These layers are NOT interchangeable.',
    physical_track_layer: {
      license: 'ODbL 1.0',
      source: 'OpenStreetMap railway=rail (4-quadrant India bounding-box query)',
      physical_track_verified: true,
      polygon_clipped_to_india_border: false,
      polygon_clipping_note:
        'Extracted via 4-quadrant bounding-box queries; border-adjacent segments may slightly exceed India administrative polygons until polygon clipping is applied.',
      segment_count: osmFeatures.length,
      total_vertices: totalOsmVertices,
      approx_cumulative_track_km: Math.round(totalOsmLengthKm),
      attribute_coverage: {
        gauge_populated_pct: pct(osmFeatures.length - (gaugeCounts.UNSPECIFIED || 0), osmFeatures.length),
        electrified_populated_pct: pct(osmFeatures.length - (electrifiedCounts.UNSPECIFIED || 0), osmFeatures.length),
        usage_populated_pct: pct(osmFeatures.length - (usageCounts.UNSPECIFIED || 0), osmFeatures.length),
        name_populated_pct: pct(namedFeatures, osmFeatures.length)
      },
      gauge_breakdown: gaugeCounts,
      electrified_breakdown: electrifiedCounts,
      usage_breakdown: usageCounts
    },
    timetable_link_layer: {
      license: 'CC BY 4.0',
      source: 'Reconstructed from consecutive scheduled passenger halts in routes.json.gz',
      physical_track_verified: false,
      undirected_section_count: sections.length,
      total_straight_line_km: Math.round(totalSectionKm),
      section_classification: classificationCounts,
      station_degree_distribution: degreeBuckets,
      top_junction_hubs: topHubs.slice(0, 30)
    },
    planned_topology_upgrades: [
      'Clip OSM bounding-box geometries cleanly to india_states.geojson polygons',
      'Snap scheduled station nodes to physical OSM track junctions with explicit distance tolerance',
      'Preserve multi-track corridor cardinality and directionality separate from timetable OD pairs'
    ]
  };

  fs.mkdirSync(QR, { recursive: true });
  fs.writeFileSync(path.join(QR, 'changelog-feed.json'), JSON.stringify(changelogFeed, null, 2));
  fs.writeFileSync(path.join(QR, 'station-reconciliation.json'), JSON.stringify(reconciliationReport, null, 2));
  fs.writeFileSync(path.join(QR, 'network-topology.json'), JSON.stringify(topologyReport, null, 2));

  console.log('[RailGrid 2.0 Intelligence] Generated:');
  console.log(`  - changelog-feed.json:         ${changes.length} events`);
  console.log(`  - station-reconciliation.json: ${proposals.length} proposals`, issueCounts);
  console.log(`  - network-topology.json:       ${osmFeatures.length} OSM segments vs ${sections.length} timetable sections`);
}

main();
