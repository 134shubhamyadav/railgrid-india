import JSZip from 'jszip';
import type { Response } from 'express';
import {
  PHASE1_SOURCE_INVENTORY,
  OFFICIAL_RAILWAY_ZONES,
  OFFICIAL_RAILWAY_DIVISIONS,
  VERIFIED_STATION_RENAMINGS
} from '../../src/data/verified_reference.ts';
import { RAILWAY_SCHEMA_SQL } from '../../src/data/railway_schema_sql.ts';
import {
  buildReadmeMd,
  buildSourceReportMd,
  buildQualityReportMd,
  buildCorrectionReportMd,
  buildImplementationReportMd,
  buildDictionaryMd
} from '../../src/data/documentation_generators.ts';

export function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(','));
  }
  return lines.join('\n');
}

export interface ExportDeps {
  stations: any[];
  trains: any[];
  sections: any[];
  routesByTrain: Record<string, any[]>;
  traversalByTrain: Record<string, any[]>;
  trainFares: any[];
  correctionLog: any;
  qualityReport: any;
  forensicAuditReport: any;
  indiaStatesGeoJson: any;
  indiaDistrictsGeoJson: any;
  getSkippedStationsMap: () => Record<string, any[]>;
}

export async function handleExportArtifact(artifact: string, deps: ExportDeps, res: Response) {
  const makeStationsCsv = () =>
    toCsv(
      [
        'station_id', 'station_code', 'station_code_status', 'successor_code', 'station_name',
        'station_type', 'station_status', 'latitude', 'longitude', 'coordinate_status',
        'state', 'railway_zone_code', 'railway_division_name', 'junction_status',
        'station_timezone', 'scheduled_train_count', 'source_id', 'verification_status',
        'data_verified_at', 'remarks'
      ],
      deps.stations
    );

  const makeStationsGeoJson = () => ({
    type: 'FeatureCollection',
    name: 'indian_railways_stations_wgs84',
    crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
    features: deps.stations
      .filter((s) => s.latitude !== null && s.longitude !== null)
      .map((s) => ({
        type: 'Feature',
        properties: {
          station_id: s.station_id,
          station_code: s.station_code,
          station_name: s.station_name,
          station_type: s.station_type,
          zone: s.railway_zone_code,
          division: s.railway_division_name,
          state: s.state,
          status: s.station_status,
          coordinate_status: s.coordinate_status,
          verification_status: s.verification_status,
          source_id: s.source_id
        },
        geometry: {
          type: 'Point',
          coordinates: [s.longitude, s.latitude]
        }
      }))
  });

  const makeZonesCsv = () =>
    toCsv(
      [
        'zone_id', 'zone_code', 'zone_name', 'entity_type', 'headquarters',
        'official_website', 'division_count', 'source', 'verification_status', 'remarks'
      ],
      OFFICIAL_RAILWAY_ZONES as unknown as Array<Record<string, unknown>>
    );

  const makeDivisionsCsv = () =>
    toCsv(
      [
        'division_id', 'division_code', 'division_name', 'zone_id', 'zone_code',
        'headquarters', 'official_website', 'source', 'verification_status'
      ],
      OFFICIAL_RAILWAY_DIVISIONS as unknown as Array<Record<string, unknown>>
    );

  const makeTrainsCsv = () =>
    toCsv(
      [
        'train_id', 'train_number', 'train_name', 'source_classification', 'train_type',
        'service_type', 'suburban_network', 'train_status', 'origin_code', 'origin_name',
        'destination_code', 'destination_name', 'zone_code', 'departure_time', 'arrival_time',
        'total_distance_km', 'total_travel_mins', 'stop_count', 'return_train', 'classes',
        'operating_days', 'source_id', 'verified_at', 'verification_status', 'remarks'
      ],
      deps.trains
    );

  const makeSectionsCsv = () =>
    toCsv(['from', 'to', 'combined_trains', 'sample_trains'], deps.sections);

  const makeSkippedCsv = () => {
    const flat = Object.values(deps.getSkippedStationsMap()).flat();
    return toCsv(
      [
        'train_number', 'station_code', 'station_name', 'railway_section', 'sequence_on_corridor',
        'nearest_previous_halt_station', 'nearest_next_halt_station', 'passage_status',
        'inference_method', 'confidence_level', 'source_id', 'verification_status', 'remarks'
      ],
      flat
    );
  };

  const makeSourcesCsv = () =>
    toCsv(
      [
        'source_id', 'source_name', 'source_tier', 'source_type', 'source_url',
        'date_accessed', 'date_published', 'data_retrieval_method', 'source_reliability',
        'accessibility_status', 'verification_status', 'coverage_estimate', 'limitations', 'conflict_notes'
      ],
      PHASE1_SOURCE_INVENTORY as unknown as Array<Record<string, unknown>>
    );

  const makeHistoricalStationsCsv = () =>
    toCsv(
      [
        'old_code', 'old_name', 'new_code', 'new_name', 'state', 'zone_code', 'division_name',
        'latitude', 'longitude', 'change_reason', 'effective_year', 'source', 'verification_status'
      ],
      VERIFIED_STATION_RENAMINGS as unknown as Array<Record<string, unknown>>
    );

  const makeSampleStopsCsv = () => {
    const rows: Array<Record<string, unknown>> = [];
    const fullExport = artifact === 'train_route_stops.csv' || artifact === 'train_scheduled_stops.csv';
    const limitTrains = fullExport
      ? Object.keys(deps.routesByTrain)
      : Object.keys(deps.routesByTrain).slice(0, 300);
    for (const tNum of limitTrains) {
      const stops = deps.routesByTrain[tNum] || [];
      for (const st of stops) {
        rows.push({
          train_number: tNum,
          route_sequence: st.seq,
          corridor_sequence: st.corridor_seq ?? st.seq,
          station_code: st.code,
          station_name: st.name,
          stop_type: st.type,
          scheduled_arrival: st.arr,
          scheduled_departure: st.dep,
          scheduled_arrival_day_offset: st.day,
          scheduled_departure_day_offset: st.dep_day,
          halt_duration_minutes: st.halt,
          boarding_allowed: true
        });
      }
    }
    return toCsv(
      [
        'train_number', 'route_sequence', 'corridor_sequence', 'station_code', 'station_name',
        'stop_type', 'scheduled_arrival', 'scheduled_departure', 'scheduled_arrival_day_offset',
        'scheduled_departure_day_offset', 'halt_duration_minutes', 'boarding_allowed'
      ],
      rows
    );
  };

  const makePassingStationsCsv = (maxRows: number) => {
    const rows: Array<Record<string, unknown>> = [];
    for (const [tNum, nodes] of Object.entries(deps.traversalByTrain)) {
      for (const n of nodes) {
        if (n.status === 'PASSING_THROUGH' || n.status === 'OPERATIONAL_STOP') {
          rows.push({
            train_number: tNum,
            corridor_sequence: n.seq,
            station_code: n.code,
            station_name: n.name,
            passing_time: n.pass,
            day_offset: n.day,
            station_status: n.status,
            boarding_allowed: false
          });
          if (rows.length >= maxRows) break;
        }
      }
      if (rows.length >= maxRows) break;
    }
    return toCsv(
      [
        'train_number', 'corridor_sequence', 'station_code', 'station_name',
        'passing_time', 'day_offset', 'station_status', 'boarding_allowed'
      ],
      rows
    );
  };

  const makeFaresCsv = () =>
    toCsv(
      [
        'fare_record_id', 'train_number', 'train_name', 'origin_station_code', 'origin_station_name',
        'destination_station_code', 'destination_station_name', 'journey_distance_km',
        'passenger_class', 'class_code', 'fare_category', 'base_fare', 'reservation_charge',
        'superfast_charge', 'supplementary_charge', 'catering_charge', 'other_mandatory_charges',
        'total_fare', 'fare_currency', 'passenger_type', 'quota', 'fare_effective_from',
        'fare_effective_to', 'fare_date', 'source', 'source_url', 'retrieved_at',
        'verification_status', 'fare_type', 'remarks'
      ],
      deps.trainFares
    );

  const makeCorrectionLogCsv = () =>
    toCsv(
      [
        'correction_id', 'dataset_name', 'record_id', 'train_number', 'station_code',
        'original_value', 'corrected_value', 'correction_reason', 'correction_source',
        'correction_date', 'verification_status'
      ],
      deps.correctionLog.sample_records || []
    );

  switch (artifact) {
    case 'stations.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="stations.csv"');
      return res.send(makeStationsCsv());
    case 'stations.json':
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="stations.json"');
      return res.send(JSON.stringify(deps.stations, null, 2));
    case 'stations.geojson':
      res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="stations.geojson"');
      return res.send(JSON.stringify(makeStationsGeoJson()));
    case 'railway_zones.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_zones.csv"');
      return res.send(makeZonesCsv());
    case 'railway_divisions.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_divisions.csv"');
      return res.send(makeDivisionsCsv());
    case 'trains.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="trains.csv"');
      return res.send(makeTrainsCsv());
    case 'train_route_stops.csv':
    case 'train_scheduled_stops.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${artifact}"`);
      return res.send(makeSampleStopsCsv());
    case 'train_passing_stations.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="train_passing_stations.csv"');
      return res.send(makePassingStationsCsv(100000));
    case 'train_fares.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="train_fares.csv"');
      return res.send(makeFaresCsv());
    case 'data_correction_log.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="data_correction_log.csv"');
      return res.send(makeCorrectionLogCsv());
    case 'train_skipped_stations.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="train_skipped_stations.csv"');
      return res.send(makeSkippedCsv());
    case 'railway_sections.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_sections.csv"');
      return res.send(makeSectionsCsv());
    case 'data_sources.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="data_sources.csv"');
      return res.send(makeSourcesCsv());
    case 'historical_stations.csv':
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="historical_stations.csv"');
      return res.send(makeHistoricalStationsCsv());
    case 'railway_schema.sql':
      res.setHeader('Content-Type', 'application/sql; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_schema.sql"');
      return res.send(RAILWAY_SCHEMA_SQL);
    case 'railway_data_quality_report.md':
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_data_quality_report.md"');
      return res.send(buildQualityReportMd(deps.qualityReport, deps.forensicAuditReport));
    case 'railway_correction_report.md':
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_correction_report.md"');
      return res.send(buildCorrectionReportMd(deps.correctionLog));
    case 'railway_implementation_report.md':
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_implementation_report.md"');
      return res.send(buildImplementationReportMd(deps.qualityReport, deps.forensicAuditReport));
    case 'forensic_audit_report.json':
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="forensic_audit_report.json"');
      return res.json(deps.forensicAuditReport || {});
    case 'india_states.geojson':
      res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="india_states.geojson"');
      return res.json(deps.indiaStatesGeoJson || { type: 'FeatureCollection', features: [] });
    case 'india_districts.geojson':
      res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="india_districts.geojson"');
      return res.json(deps.indiaDistrictsGeoJson || { type: 'FeatureCollection', features: [] });
    case 'railway_source_report.md':
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_source_report.md"');
      return res.send(buildSourceReportMd(deps.forensicAuditReport));
    case 'railway_dataset_dictionary.md':
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="railway_dataset_dictionary.md"');
      return res.send(buildDictionaryMd());
    case 'README.md':
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="README.md"');
      return res.send(buildReadmeMd(deps.qualityReport));
    case 'indian_railways_dataset.zip': {
      const zip = new JSZip();
      const folder = zip.folder('railway_dataset')!;
      folder.file('stations.csv', makeStationsCsv());
      folder.file('stations.geojson', JSON.stringify(makeStationsGeoJson()));
      if (deps.indiaStatesGeoJson) {
        folder.file('india_states.geojson', JSON.stringify(deps.indiaStatesGeoJson));
      }
      if (deps.indiaDistrictsGeoJson) {
        folder.file('india_districts.geojson', JSON.stringify(deps.indiaDistrictsGeoJson));
      }
      folder.file('railway_zones.csv', makeZonesCsv());
      folder.file('railway_divisions.csv', makeDivisionsCsv());
      folder.file('trains.csv', makeTrainsCsv());
      folder.file('train_scheduled_stops_sample.csv', makeSampleStopsCsv());
      folder.file('train_passing_stations_sample.csv', makePassingStationsCsv(25000));
      folder.file('train_fares.csv', makeFaresCsv());
      folder.file('data_correction_log.csv', makeCorrectionLogCsv());
      folder.file('train_skipped_stations.csv', makeSkippedCsv());
      folder.file('railway_sections.csv', makeSectionsCsv());
      folder.file('data_sources.csv', makeSourcesCsv());
      folder.file('historical_stations.csv', makeHistoricalStationsCsv());
      folder.file('railway_schema.sql', RAILWAY_SCHEMA_SQL);
      folder.file('railway_dataset_dictionary.md', buildDictionaryMd());
      folder.file('railway_data_quality_report.md', buildQualityReportMd(deps.qualityReport, deps.forensicAuditReport));
      folder.file('railway_correction_report.md', buildCorrectionReportMd(deps.correctionLog));
      folder.file('railway_implementation_report.md', buildImplementationReportMd(deps.qualityReport, deps.forensicAuditReport));
      folder.file('railway_source_report.md', buildSourceReportMd(deps.forensicAuditReport));
      folder.file('forensic_audit_report.json', JSON.stringify(deps.forensicAuditReport || {}, null, 2));
      folder.file('README.md', buildReadmeMd(deps.qualityReport));
      const buf = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="indian_railways_dataset.zip"');
      return res.send(buf);
    }
    default:
      return res.status(404).json({ error: `Unknown export artifact: ${artifact}` });
  }
}
