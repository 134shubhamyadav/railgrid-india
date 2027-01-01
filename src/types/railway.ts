export interface DataSourceItem {
  source_id: string;
  source_name: string;
  name?: string;
  role?: string;
  description?: string;
  license?: string;
  redistribution_note?: string;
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
  originating_train_count?: number;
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

export interface ForensicAuditReport {
  audit_date?: string;
  generated_at?: string;
  summary?: string;
  findings?: Array<{ id: string; title: string; detail: string; status: string }>;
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
  status:
    | 'ORIGIN'
    | 'DESTINATION'
    | 'SCHEDULED_HALT'
    | 'PASSING_THROUGH'
    | 'TECHNICAL_STOP'
    | 'OPERATIONAL_STOP'
    | 'TEMPORARY_HALT'
    | 'UNKNOWN';
  passage_evidence_tier?:
    | 'SCHEDULED_STOP'
    | 'OFFICIALLY_VERIFIED_PASSAGE'
    | 'SOURCE_TIMETABLE_PASSAGE'
    | 'CORRIDOR_INFERRED'
    | 'UNKNOWN_PASSAGE';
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
  fare_type:
    | 'VERIFIED_OFFICIAL_FARE'
    | 'VERIFIED_SCHEDULED_FARE'
    | 'HISTORICAL_FARE'
    | 'ESTIMATED_FARE'
    | 'APPROXIMATE_FARE'
    | 'UNAVAILABLE';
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
  record_id?: string;
  dataset_name: string;
  train_number: string;
  station_code: string;
  original_value: string;
  corrected_value: string;
  correction_reason: string;
  correction_source: string;
  correction_date: string;
  verification_status: string;
}

export type BookingApplicabilityMode = 'UNRESERVED_ONLY' | 'FLEXI_FARE_RESERVED' | 'STANDARD_RESERVED';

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
  forensic_audit?: ForensicAuditReport;
  quality_report: QualityReport;
  sources: DataSourceItem[];
  zones: ZoneItem[];
  unmapped_zone_counts?: {
    stations: number;
    trains_missing_zone_code: number;
    trains_unmapped_origin: number;
  };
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

/* Journey Planner & Corridor Analysis Types */
export interface DirectJourneyResult {
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  train_status: string;
  origin_code: string;
  destination_code: string;
  boarding_station: string;
  boarding_name: string;
  departure_time: string | null;
  departure_day: number | null;
  alighting_station: string;
  alighting_name: string;
  arrival_time: string | null;
  arrival_day: number | null;
  intermediate_stops: number;
  passing_through_between?: number;
  estimated_segment_mins: number | null;
  operating_days: string[];
  operating_days_status?: string;
  frequency_hint?: string | null;
  classes: string[];
}

export interface TransferJourneyLeg {
  train_number: string;
  train_name: string;
  train_type: string;
  departure: string | null;
  arrival: string | null;
  duration_mins: number | null;
  operating_days: string[];
}

export interface TransferJourneyResult {
  transfer_station_code: string;
  transfer_station_name: string;
  transfer_wait_mins: number | null;
  total_journey_mins: number | null;
  leg1: TransferJourneyLeg;
  leg2: TransferJourneyLeg;
}

export interface PassingThroughOption {
  train_number: string;
  train_name: string;
  train_type: string;
  from_status: string;
  from_time: string | null;
  to_status: string;
  to_time: string | null;
  reason: string;
}

export interface JourneySearchResponse {
  from: StationRecord;
  to: StationRecord;
  geodesic_km: number | null;
  requested_weekday: string | null;
  service_type_filter: string;
  schedule_status_filter: string;
  direct_count: number;
  transfer_count: number;
  passing_through_non_boarding_count: number;
  direct: DirectJourneyResult[];
  transfers: TransferJourneyResult[];
  passing_through_non_boarding: PassingThroughOption[];
  average_fares?: {
    from_code: string;
    to_code: string;
    fare_records_matched: number;
    classes: AverageFareClassSummary[];
    coverage_note: string;
  };
}

export interface CorridorAnalysisNode {
  corridor_seq: number;
  code: string;
  name: string;
  status: string;
  boarding_allowed: boolean;
  arr: string | null;
  dep: string | null;
  pass: string | null;
  day: number | null;
  halt: number | null;
  passage_evidence_tier?: string;
  supporting_train_count?: number;
  confidence_level?: string;
}

export interface CorridorAnalysisResponse {
  train: TrainRecord;
  from_station: string;
  to_station: string;
  summary: {
    total_corridor_nodes: number;
    scheduled_halts: number;
    passing_through_stations: number;
    operational_or_cabin_stops: number;
  };
  nodes: CorridorAnalysisNode[];
}

export interface RailwaySectionItem {
  from_code: string;
  from_name: string;
  to_code: string;
  to_name: string;
  combined_trains: number;
  sample_trains: string[];
  section_classification?: string;
}

export interface JourneyPathStop {
  seq: number;
  code: string;
  name: string;
  lat: number | null;
  lng: number | null;
  arr: string | null;
  dep: string | null;
  halt: number | null;
  day: number | null;
  is_origin: boolean;
  is_dest: boolean;
}

export interface JourneyPathPassingNode {
  code: string;
  name: string;
  lat: number | null;
  lng: number | null;
  passing_time: string | null;
  status: string;
}

export interface JourneyPathLeg {
  leg_number: number;
  train_number: string;
  train_name: string;
  train_type: string;
  from_code: string;
  from_name: string;
  to_code: string;
  to_name: string;
  vertex_count: number;
  path_coordinates: Array<[number, number]>;
  stops: JourneyPathStop[];
  passing_stations: JourneyPathPassingNode[];
}

export interface JourneyPathResponse {
  kind?: 'DIRECT' | 'TRANSFER';
  geometry_source?: string;
  physical_track_verified?: boolean;
  geodesic_km?: number | null;
  legs?: JourneyPathLeg[];
  path_coordinates?: Array<[number, number]>;
}

/* Station Explorer & Scheduled Platform Activity Types */
export interface StationCongestionHourlyBin {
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
  hourly_bins: StationCongestionHourlyBin[];
  methodology_note: string;
}

export interface StationDossierHaltingTrain {
  train_number: string;
  train_name: string;
  train_type: string;
  origin_code: string;
  destination_code: string;
  arrival: string | null;
  departure: string | null;
  halt_duration_minutes: number | null;
  stop_type: string;
}

export interface StationDossierPassingTrain {
  train_number: string;
  train_name: string;
  train_type: string;
  origin_code: string;
  destination_code: string;
  passing_time: string | null;
  status: string;
}

export interface StationDossierConnectedStation {
  station_code: string;
  station_name: string;
  combined_trains: number;
}

export interface StationDossierResponse {
  station: StationRecord;
  renaming_history: StationRenamingItem | null;
  connected_stations: StationDossierConnectedStation[];
  halting_trains_count: number;
  passing_trains_count: number;
  halting_trains: StationDossierHaltingTrain[];
  passing_trains: StationDossierPassingTrain[];
  platform_congestion: StationPlatformCongestion;
}

/* Live Tracking Types */
export interface LiveStopState {
  seq: number;
  code: string;
  name: string;
  lat: number | null;
  lng: number | null;
  arr: string | null;
  dep: string | null;
  halt: number | null;
  day: number;
  state: 'PASSED' | 'CURRENT' | 'NEXT' | 'UPCOMING';
}

export interface LivePositionSnapshot {
  tracking_mode_label?: string;
  ist: {
    iso: string;
    date_ist: string;
    time_ist: string;
    minutes_since_midnight: number;
  };
  progress_pct: number;
  status_code: string;
  headline: string;
  subline: string;
  current_coords: [number, number] | null;
  current_station: { code: string; name: string; arr?: string | null; dep?: string | null } | null;
  next_station: { code: string; name: string; arr?: string | null; dep?: string | null } | null;
  delay_applied_mins: number;
  stop_states: LiveStopState[];
}

export interface LiveTrackingResponse {
  tracking_mode: 'SCHEDULED_ESTIMATE' | 'LIVE_API_TRACKING';
  simulated: boolean;
  start_day_offset: number;
  train: TrainRecord;
  position: LivePositionSnapshot;
  live_api: {
    provider_configured: boolean;
    provider_live: boolean;
    provider_host: string | null;
    delay_mins: number;
    current_station_code: string | null;
    current_station_name: string | null;
    status_message: string | null;
    error: string | null;
  };
  rail_path: {
    geometry_source: string;
    physical_track_verified?: boolean;
    vertex_count: number;
    path_coordinates: Array<[number, number]>;
    stops: Array<{
      seq: number;
      code: string;
      name: string;
      lat: number;
      lng: number;
      arr: string | null;
      dep: string | null;
      halt: number | null;
      day: number;
    }>;
    passing_stations: Array<{
      code: string;
      name: string;
      lat: number;
      lng: number;
      passing_time: string | null;
      status: string;
    }>;
  };
  ntes_verify_url: string;
  data_honesty_notice: string;
}

export interface GpsSnapResponse {
  snapped: {
    latitude: number;
    longitude: number;
    distance_to_corridor_km: number;
    off_corridor: boolean;
    corridor_progress_pct: number;
    nearest_station: {
      code: string;
      name: string;
      lat: number;
      lng: number;
      arr: string | null;
      dep: string | null;
    };
    next_station: {
      code: string;
      name: string;
      arr: string | null;
      dep: string | null;
    } | null;
    estimated_delay_vs_ist_mins: number | null;
    speed_kmph: number | null;
    accuracy_meters: number | null;
  };
}

/* Quick Fare Calculator Types */
export interface QuickFareClassRow {
  class_code: string;
  passenger_class: string;
  base_fare: number;
  reservation_charge: number;
  superfast_charge: number;
  gst_charge: number;
  quota_adjustment: number;
  flexi_surge_pct: number;
  per_passenger_total: number;
  group_total: number;
  tatkal_applicable: boolean;
  flexi_applicable: boolean;
  fare_basis: string;
}

export interface QuickFareEstimateResponse {
  from_station: { code: string; name: string; zone: string | null } | null;
  to_station: { code: string; name: string; zone: string | null } | null;
  resolved_distance_km: number;
  distance_source: 'DIRECT_TRAIN_TIMETABLE' | 'GEODESIC_RAIL_ESTIMATE' | 'MANUAL_INPUT';
  representative_train: { train_number: string; train_name: string; train_type: string } | null;
  train_category: string;
  train_category_label: string;
  quota: ForecastQuota;
  passengers: number;
  days_ahead: number;
  gst_rate_pct: number;
  classes: QuickFareClassRow[];
  methodology_disclosure: string;
}

/* Manifest, Quality & Verification Response Types for Open Data / Docs */
export interface ManifestArtifact {
  id: string;
  category: string;
  format: string;
  record_count: number;
  api_endpoint: string;
  description: string;
  path: string;
  bytes: number;
  sha256: string;
}

export interface DatasetManifestResponse {
  name: string;
  dataset_version: string;
  generated_at: string;
  repository: string;
  live_api_base: string;
  gtfs_status: string;
  artifact_count: number;
  artifacts: ManifestArtifact[];
}

export interface DatasetQualityCheck {
  id: string;
  label: string;
  passed: boolean;
  value: number | string;
}

export interface DatasetQualityReportResponse {
  schema_version: string;
  validation_scope: string;
  independent_ntes_verification: boolean;
  validated_at: string;
  overall_status: string;
  checks_passed: number;
  checks_total: number;
  checks: DatasetQualityCheck[];
}

export interface IndependentVerificationResponse {
  completed_at?: string;
  audited_at?: string;
  verification_honesty_statement?: string;
  station_coordinate_verification_wikidata_cc0?: {
    within_1km_pct: number;
    within_1km_count: number;
    matched_in_wikidata: number;
    median_offset_meters: number;
  };
  station_admin_enrichment_pip?: {
    states_enriched_pip: number;
    districts_enriched_pip: number;
    existing_state_pip_agreement_pct: number;
  };
  live_hub_roster_verification?: {
    distinct_live_trains_observed: number;
    operating_days_pre_repair_match_pct: number;
    new_2026_trains_hydrated_and_added: number;
  };
  live_route_stop_verification?: {
    zones_covered: number;
    endpoints_match_pct: number;
    exact_stop_sequence_pre_repair_match_pct: number;
    drifted_routes_repaired_from_live: number;
  };
}

export function formatMinutes(mins: number | null | undefined): string {
  if (mins === null || mins === undefined || Number.isNaN(mins)) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
