export interface DataSourceItem {
  source_id: string;
  source_name: string;
  source_tier: 1 | 2 | 3;
  source_type: string;
  source_url: string;
  date_accessed: string;
  date_published: string | null;
  data_retrieval_method: string;
  source_reliability: string;
  accessibility_status: string;
  verification_status: string;
  coverage_estimate: string;
  recommended_collection_method: string;
  limitations: string;
  conflict_notes: string;
}

export interface ZoneItem {
  zone_id: string;
  zone_code: string;
  zone_name: string;
  entity_type: string;
  headquarters: string;
  official_website: string;
  division_count: number;
  station_count: number;
  train_count: number;
  source: string;
  verification_status: string;
  remarks: string;
}

export interface DivisionItem {
  division_id: string;
  division_code: string;
  division_name: string;
  zone_id: string;
  zone_code: string;
  headquarters: string;
  official_website: string;
  source: string;
  verification_status: string;
}

export interface StationRenamingItem {
  old_code: string;
  old_name: string;
  new_code: string;
  new_name: string;
  state: string;
  zone_code: string;
  division_name: string;
  latitude: number | null;
  longitude: number | null;
  change_reason: string;
  effective_year: string;
  source: string;
  verification_status: string;
}

export interface QualityReport {
  generated_at: string;
  stations: {
    raw_count: number;
    normalized_count: number;
    valid_coordinates: number;
    missing_coordinates: number;
    out_of_india_coordinates: number;
    duplicate_station_codes: number;
    duplicate_coordinate_groups: number;
    duplicate_coordinate_stations: number;
    missing_zone: number;
    missing_state: number;
    missing_division?: number;
    question_mark_zones_cleaned?: number;
    operational_cabin_codes: number;
    renamed_legacy_codes_flagged: number;
    modern_verified_additions: number;
    sample_anomalies: Array<{ code: string; issue: string; detail: string }>;
  };
  trains: {
    raw_count: number;
    normalized_count: number;
    duplicate_train_numbers: number;
    leading_zero_train_numbers: number;
    missing_distance: number;
    missing_route_in_schedules: number;
    special_number_pattern_trains: number;
    missing_operating_days_in_baseline: number;
    verified_operating_days_count?: number;
    web_verified_operating_days_added?: number;
    frequency_hint_only_count?: number;
    question_mark_zones_cleaned?: number;
    active_full_timed_count?: number;
    active_endpoint_only_timed_count?: number;
    modern_verified_overlay: number;
    type_distribution: Record<string, number>;
    service_type_distribution?: {
      REGULAR: number;
      LOCAL_SUBURBAN: number;
      SPECIAL: number;
    };
  };
  suburban_ingestion?: {
    last_run_id: string;
    last_run_at: string;
    local_suburban_total: number;
    long_distance_regular_total: number;
    special_services_total: number;
    network_count: number;
  };
  schedules: {
    raw_row_count: number;
    normalized_stop_count: number;
    distinct_trains_in_schedules: number;
    orphan_station_codes: number;
    missing_day_rows: number;
    midnight_halt_transitions: number;
    invalid_time_rows: number;
    duplicate_consecutive_stops: number;
    duplicate_consecutive_stops_removed_in_forensic_audit?: number;
    non_monotonic_day_regressions_nulled?: number;
    untimed_intermediate_halts_count?: number;
  };
  graph: {
    verified_directed_edges: number;
    verified_undirected_sections: number;
    physical_infrastructure_verified_sections?: number;
    timetable_reconstructed_sections?: number;
    section_classification_breakdown?: Record<string, number>;
    connected_stations: number;
    skipped_station_corridors_analyzed: number;
    total_corridor_inferred_passing_nodes?: number;
  };
  halt_audit?: {
    audit_date: string;
    total_raw_rows_audited: number;
    origin_nodes: number;
    destination_nodes: number;
    verified_scheduled_halts: number;
    reclassified_to_passing_through_zero_halt: number;
    reclassified_to_passing_through_untimed: number;
    corridor_inferred_passing_nodes_retained?: number;
    reclassified_to_operational_or_cabin: number;
    reclassified_to_unknown_ambiguous: number;
    duplicate_consecutive_removed: number;
    total_corrections_applied: number;
    forensic_reconciliation_note?: string;
  };
  fares?: {
    total_records: number;
    verified_official_fare_records?: number;
    approximate_cross_verified_records: number;
    estimated_irca_formula_records: number;
    unavailable_or_excluded_records?: number;
    trains_with_unavailable_fares: number;
    negative_fare_errors: number;
    duplicate_fare_errors: number;
    class_mismatch_errors: number;
    component_consistency_passed: number;
    published_range_midpoint_component_variances?: number;
    suburban_mainline_formula_exclusions?: number;
  };
}

export interface TraversalNode {
  seq: number;
  code: string;
  name: string;
  arr: string | null;
  dep: string | null;
  pass: string | null;
  day: number | null;
  dep_day: number | null;
  halt: number | null;
  status: 'ORIGIN' | 'DESTINATION' | 'SCHEDULED_HALT' | 'PASSING_THROUGH' | 'TECHNICAL_STOP' | 'OPERATIONAL_STOP' | 'TEMPORARY_HALT' | 'UNKNOWN';
  passage_evidence_tier?: 'SCHEDULED_STOP' | 'OFFICIALLY_VERIFIED_PASSAGE' | 'SOURCE_TIMETABLE_PASSAGE' | 'CORRIDOR_INFERRED' | 'UNKNOWN_PASSAGE';
  supporting_train_count?: number;
  reference_train_number?: string;
  confidence_level?: string;
  boarding_allowed: boolean;
  latitude?: number | null;
  longitude?: number | null;
  zone?: string | null;
}

export interface TrainFareRecord {
  fare_record_id: string;
  train_number: string;
  train_name: string;
  origin_station_code: string;
  origin_station_name: string;
  destination_station_code: string;
  destination_station_name: string;
  journey_distance_km: number | null;
  passenger_class: string;
  class_code: string;
  fare_category: string;
  base_fare: number;
  reservation_charge: number;
  superfast_charge: number;
  supplementary_charge: number;
  catering_charge: number;
  other_mandatory_charges: number;
  total_fare: number;
  fare_currency: string;
  passenger_type: string;
  quota: string;
  fare_effective_from: string;
  fare_effective_to: string | null;
  fare_date: string;
  source: string;
  source_url: string;
  retrieved_at: string;
  verification_status: string;
  fare_type: 'VERIFIED_OFFICIAL_FARE' | 'VERIFIED_SCHEDULED_FARE' | 'HISTORICAL_FARE' | 'ESTIMATED_FARE' | 'APPROXIMATE_FARE' | 'UNAVAILABLE';
  remarks: string;
}

export interface AverageFareClassSummary {
  class_code: string;
  passenger_class: string;
  average_fare: number | null;
  min_fare: number | null;
  max_fare: number | null;
  fare_records_used: number;
  trains_included: number;
  fare_type: string;
  fare_methodology: string;
  verification_status: string;
  last_verified_date: string;
}

export interface CorrectionLogRecord {
  correction_id: string;
  dataset_name: string;
  record_id: string;
  train_number: string;
  station_code: string;
  original_value: string;
  corrected_value: string;
  correction_reason: string;
  correction_source: string;
  correction_date: string;
  verification_status: string;
}

export type BookingApplicabilityMode =
  | 'UNRESERVED_ONLY'
  | 'FLEXI_FARE_RESERVED'
  | 'STANDARD_RESERVED';

export type ForecastQuota = 'GN' | 'TQ' | 'PT' | 'CURR';

export interface ClassFareForecast {
  class_code: string;
  passenger_class: string;
  base_fare: number;
  fixed_ancillary_charges: number;
  standard_general_total: number;
  selected_quota: ForecastQuota;
  dynamic_surcharge: number;
  estimated_total_fare: number;
  tatkal_fare: number | null;
  premium_tatkal_fare: number | null;
  current_booking_fare: number | null;
  early_60d_fare: number;
  fare_delta_vs_60d: number;
  flexi_applicable: boolean;
  tatkal_applicable: boolean;
  premium_tatkal_applicable: boolean;
  confirmation_chance_pct: number;
  early_60d_chance_pct: number;
  tatkal_chance_pct: number | null;
  expected_status: string;
  applicability_note: string;
  fare_basis: string;
}

export interface HorizonComparisonPoint {
  days_ahead: number;
  label: string;
  quota: ForecastQuota;
  applicable: boolean;
  representative_class: string;
  estimated_fare: number | null;
  confirmation_chance_pct: number | null;
  expected_status: string;
}

export interface TrainFareForecastResponse {
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  origin_code: string;
  destination_code: string;
  journey_distance_km: number | null;
  days_ahead: number;
  requested_quota: ForecastQuota;
  effective_quota: ForecastQuota;
  is_weekend_travel: boolean;
  arp_max_days: number;
  applicability_mode: BookingApplicabilityMode;
  applicability_headline: string;
  applicability_detail: string;
  corridor_demand_tier: 'VERY_HIGH' | 'HIGH' | 'MODERATE' | 'LOW';
  demand_signals: {
    origin_daily_trains: number;
    dest_daily_trains: number;
    weekly_frequency_days: number;
    train_tier_weight: string;
  };
  classes: ClassFareForecast[];
  horizon_comparison: HorizonComparisonPoint[];
  methodology_disclosure: string;
}

export interface OverviewResponse {
  verification_reference_date: string;
  runtime_architecture?: {
    storage_engine: string;
    sqlite_active?: boolean;
    sqlite_tables_count?: number;
    sqlite_indexed_rows?: number;
    sqlite_indexes_count?: number;
    sqlite_load_time_ms?: number;
    postgresql_connected: boolean;
    postgis_connected: boolean;
    ddl_blueprint_only: boolean;
    live_rail_api_configured: boolean;
    onboard_gps_snap_enabled?: boolean;
    dynamic_fare_forecast_enabled?: boolean;
    active_2026_trains_count?: number;
    active_2026_operating_days_verified?: number;
    india_boundaries_loaded: boolean;
    india_admin_entities_count: number;
    india_districts_count?: number;
  };
  forensic_audit?: any;
  quality_report: QualityReport;
  sources: DataSourceItem[];
  zones: ZoneItem[];
  divisions: DivisionItem[];
  station_renamings: StationRenamingItem[];
  states: string[];
  train_types: string[];
}

export interface StationRecord {
  station_id: string;
  station_code: string;
  station_code_status: string;
  successor_code: string | null;
  station_name: string;
  station_type: string;
  station_status: string;
  latitude: number | null;
  longitude: number | null;
  coordinate_status: string;
  state: string | null;
  address: string | null;
  railway_zone_code: string | null;
  railway_division_name: string | null;
  junction_status: boolean;
  station_timezone: string;
  source_id: string;
  verification_status: string;
  data_verified_at: string;
  remarks: string | null;
  scheduled_train_count: number;
  passing_train_count?: number;
  geodesic_distance_km?: number;
}

// Compact tuple: [code, name, zone, state, lat, lng, coordStatus, trainCount, verificationStatus]
export type GeoPointTuple = [string, string, string, string, number, number, string, number, string];

export interface TrainRecord {
  train_id: string;
  train_number: string;
  train_name: string;
  source_classification: string | null;
  train_type: string;
  service_type: string;
  suburban_network?: string | null;
  train_status: string;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  zone_code: string | null;
  departure_time: string | null;
  arrival_time: string | null;
  total_distance_km: number | null;
  total_travel_mins: number | null;
  stop_count: number;
  traversal_node_count?: number;
  passing_station_count?: number;
  return_train: string | null;
  classes: string[];
  operating_days: string[];
  operating_days_status?: string;
  operating_days_source?: string;
  frequency_hint?: string | null;
  schedule_completeness?: string;
  schedule_verification_note?: string;
  verification_period?: string;
  passage_evidence_summary?: string;
  source_id: string;
  verified_at: string;
  verification_status: string;
  remarks: string | null;
}

export interface RouteStopEnriched {
  seq: number;
  corridor_seq?: number;
  code: string;
  name: string;
  station_name_verified: string;
  arr: string | null;
  dep: string | null;
  day: number | null;
  dep_day: number | null;
  day_status?: string;
  halt: number | null;
  type: string;
  latitude: number | null;
  longitude: number | null;
  zone: string | null;
  state: string | null;
}

export interface SkippedStationRecord {
  train_number: string;
  station_code: string;
  station_name: string;
  railway_section: string;
  sequence_on_corridor: number;
  nearest_previous_halt_station: string;
  nearest_next_halt_station: string;
  passage_status: string;
  inference_method: string;
  confidence_level: string;
  source_id: string;
  verification_status: string;
  remarks: string;
}

export interface VerificationDiscrepancyFlag {
  discrepancy_id: string;
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  discrepancy_type: string;
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  stored_value: string;
  detected_issue: string;
  notice_headline: string | null;
  source_name: string;
  source_url: string;
  detected_at: string;
}

export interface OfficialNoticeFeedStatus {
  feed_id: string;
  source_name: string;
  url: string;
  status: 'REACHABLE' | 'UNREACHABLE_TIMEOUT' | 'HTTP_ERROR';
  http_status: number | null;
  items_scanned: number;
  railway_notices_extracted: number;
  checked_at: string;
  error: string | null;
}

export interface ParsedOfficialNotice {
  notice_id: string;
  source_name: string;
  source_url: string;
  headline: string;
  published_at: string | null;
  notice_category: string;
  referenced_train_numbers: string[];
  matched_in_database: string[];
}

export interface NoticeVerificationStatusResponse {
  run_id: string;
  status: string;
  is_scanning?: boolean;
  background_interval_minutes: number;
  started_at: string;
  completed_at: string;
  next_scheduled_run_at: string;
  feeds_checked: OfficialNoticeFeedStatus[];
  official_notices: ParsedOfficialNotice[];
  summary: {
    trains_audited: number;
    active_verified_trains_audited: number;
    live_notice_train_matches: number;
    high_severity_flags: number;
    medium_severity_flags: number;
    info_severity_flags: number;
    missing_operating_days_count: number;
    return_pair_mismatches_count: number;
    historical_unconfirmed_count: number;
    active_trains_clear_in_live_notices: number;
    feed_coverage_status?: string;
    zonal_feeds_reachable?: number;
    zonal_feeds_total?: number;
    coverage_caveat?: string;
  };
  filtered_discrepancy_count: number;
  discrepancies: VerificationDiscrepancyFlag[];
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
  operational_verification_coverage?: {
    active_verified_count: number;
    historical_unverified_count: number;
    active_verified_percent: number;
    coverage_caveat: string;
  };
  separation_rule_summary: string;
  networks: Array<{
    network: string;
    zone_codes: string[];
    train_count: number;
    active_verified_count: number;
    historical_unverified_count?: number;
    operational_verified_percent?: number;
    sample_trains: string[];
  }>;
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

export function formatMinutes(mins: number | null | undefined): string {
  if (mins === null || mins === undefined || Number.isNaN(mins)) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
