export const RAILWAY_SCHEMA_SQL = `-- ============================================================================
-- INDIAN RAILWAYS VERIFIED & DYNAMIC RAILWAY DATA ENGINE
-- Phase 2: Normalized Relational & Geospatial Schema (PostgreSQL 16 + PostGIS 3)
-- Verification Reference Date: 2026-11-22
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ----------------------------------------------------------------------------
-- ENUM & DOMAIN DEFINITIONS
-- ----------------------------------------------------------------------------
CREATE TYPE verification_level AS ENUM (
  'VERIFIED_OFFICIAL',
  'VERIFIED_MULTIPLE_SOURCES',
  'VERIFIED_SECONDARY',
  'PARTIALLY_VERIFIED',
  'INFERRED',
  'UNVERIFIED',
  'CONFLICTED',
  'HISTORICAL'
);

CREATE TYPE station_operational_status AS ENUM (
  'ACTIVE',
  'UNDER_CONSTRUCTION',
  'CLOSED',
  'DISCONTINUED',
  'FREIGHT_ONLY',
  'UNKNOWN'
);

CREATE TYPE train_operational_status AS ENUM (
  'ACTIVE',
  'SCHEDULED',
  'ANNOUNCED',
  'SUSPENDED',
  'CANCELLED',
  'DIVERTED',
  'SHORT_TERMINATED',
  'EXTENDED',
  'COMPLETED',
  'HISTORICAL',
  'UNKNOWN'
);

CREATE TYPE train_service_type AS ENUM (
  'REGULAR',
  'SPECIAL',
  'LOCAL_SUBURBAN'
);

CREATE TYPE route_stop_type AS ENUM (
  'ORIGIN',
  'SCHEDULED_HALT',
  'PASSING_THROUGH',
  'TECHNICAL_STOP',
  'OPERATIONAL_STOP',
  'DESTINATION',
  'UNKNOWN'
);

-- ----------------------------------------------------------------------------
-- 1. DATA SOURCES & PROVENANCE (Table 18)
-- ----------------------------------------------------------------------------
CREATE TABLE data_sources (
  source_id                VARCHAR(64) PRIMARY KEY,
  source_name              VARCHAR(255) NOT NULL,
  source_tier              SMALLINT NOT NULL CHECK (source_tier IN (1, 2, 3)),
  source_type              VARCHAR(64) NOT NULL,
  source_url               TEXT NOT NULL,
  source_record_identifier VARCHAR(255),
  date_accessed            TIMESTAMPTZ NOT NULL,
  date_published           DATE,
  data_retrieval_method    VARCHAR(64) NOT NULL,
  source_reliability       VARCHAR(32) NOT NULL,
  accessibility_status     VARCHAR(64) NOT NULL,
  verification_status      verification_level NOT NULL DEFAULT 'UNVERIFIED',
  license_terms            TEXT,
  limitations              TEXT,
  conflict_notes           TEXT
);

-- ----------------------------------------------------------------------------
-- 2. RAILWAY ZONES (Table 2)
-- ----------------------------------------------------------------------------
CREATE TABLE railway_zones (
  zone_id             VARCHAR(16) PRIMARY KEY,
  zone_name           VARCHAR(128) NOT NULL UNIQUE,
  zone_code           VARCHAR(16) NOT NULL UNIQUE,
  entity_type         VARCHAR(32) NOT NULL DEFAULT 'ZONAL_RAILWAY',
  headquarters        VARCHAR(128) NOT NULL,
  official_website    TEXT,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  verified_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  remarks             TEXT
);

-- ----------------------------------------------------------------------------
-- 3. RAILWAY DIVISIONS (Table 3)
-- ----------------------------------------------------------------------------
CREATE TABLE railway_divisions (
  division_id         VARCHAR(24) PRIMARY KEY,
  division_name       VARCHAR(128) NOT NULL,
  division_code       VARCHAR(16) NOT NULL UNIQUE,
  zone_id             VARCHAR(16) NOT NULL REFERENCES railway_zones(zone_id),
  headquarters        VARCHAR(128) NOT NULL,
  official_website    TEXT,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  verified_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  remarks             TEXT,
  UNIQUE (zone_id, division_name)
);

CREATE INDEX idx_divisions_zone_id ON railway_divisions(zone_id);

-- ----------------------------------------------------------------------------
-- 4. STATIONS MASTER (Table 1)
-- ----------------------------------------------------------------------------
CREATE TABLE stations (
  station_id               VARCHAR(32) PRIMARY KEY,
  station_code             VARCHAR(16) NOT NULL UNIQUE,
  station_code_status      VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  station_name             VARCHAR(255) NOT NULL,
  station_name_english     VARCHAR(255) NOT NULL,
  station_name_local       VARCHAR(255),
  station_type             VARCHAR(64),
  station_category         VARCHAR(32),
  station_status           station_operational_status NOT NULL DEFAULT 'ACTIVE',
  latitude                 NUMERIC(9, 6),
  longitude                NUMERIC(9, 6),
  geom                     GEOGRAPHY(Point, 4326),
  coordinate_precision     VARCHAR(32) DEFAULT 'UNKNOWN',
  coordinate_source_id     VARCHAR(64) REFERENCES data_sources(source_id),
  elevation_meters         NUMERIC(8, 2),
  state                    VARCHAR(128),
  district                 VARCHAR(128),
  city                     VARCHAR(128),
  locality                 VARCHAR(128),
  postal_code              VARCHAR(16),
  railway_zone_id          VARCHAR(16) REFERENCES railway_zones(zone_id),
  railway_zone_code        VARCHAR(16),
  railway_division_id      VARCHAR(24) REFERENCES railway_divisions(division_id),
  railway_division_code    VARCHAR(16),
  station_timezone         VARCHAR(32) NOT NULL DEFAULT 'Asia/Kolkata',
  station_address          TEXT,
  junction_status          BOOLEAN,
  number_of_platforms      SMALLINT CHECK (number_of_platforms >= 0),
  electrification_status   VARCHAR(64),
  broad_gauge_status       BOOLEAN,
  station_facilities       JSONB,
  accessibility_facilities JSONB,
  station_official_source  TEXT,
  other_sources            JSONB,
  data_verified_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verification_status      verification_level NOT NULL,
  remarks                  TEXT,
  CONSTRAINT chk_india_lat CHECK (latitude IS NULL OR (latitude BETWEEN 6.0 AND 38.0)),
  CONSTRAINT chk_india_lng CHECK (longitude IS NULL OR (longitude BETWEEN 68.0 AND 98.0))
);

CREATE INDEX idx_stations_code ON stations(station_code);
CREATE INDEX idx_stations_zone ON stations(railway_zone_code);
CREATE INDEX idx_stations_state ON stations(state);
CREATE INDEX idx_stations_geom ON stations USING GIST(geom);
CREATE INDEX idx_stations_name_trgm ON stations USING GIN(station_name gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- 5. STATION DIVISION MAPPING (Table 4)
-- ----------------------------------------------------------------------------
CREATE TABLE station_division_mapping (
  mapping_id          BIGSERIAL PRIMARY KEY,
  station_id          VARCHAR(32) NOT NULL REFERENCES stations(station_id),
  division_id         VARCHAR(24) NOT NULL REFERENCES railway_divisions(division_id),
  zone_id             VARCHAR(16) NOT NULL REFERENCES railway_zones(zone_id),
  mapping_valid_from  DATE NOT NULL,
  mapping_valid_to    DATE,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  UNIQUE (station_id, division_id, mapping_valid_from)
);

-- ----------------------------------------------------------------------------
-- 6. RAILWAY LINES & SECTIONS (Tables 5 & 6)
-- ----------------------------------------------------------------------------
CREATE TABLE railway_lines (
  line_id             VARCHAR(64) PRIMARY KEY,
  line_name           VARCHAR(255) NOT NULL,
  gauge               VARCHAR(32) NOT NULL DEFAULT 'BG_1676MM',
  electrification     VARCHAR(64),
  geom                GEOGRAPHY(MultiLineString, 4326),
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  remarks             TEXT
);

CREATE INDEX idx_railway_lines_geom ON railway_lines USING GIST(geom);

CREATE TABLE railway_sections (
  section_id          VARCHAR(64) PRIMARY KEY,
  line_id             VARCHAR(64) REFERENCES railway_lines(line_id),
  from_station_id     VARCHAR(32) NOT NULL REFERENCES stations(station_id),
  to_station_id       VARCHAR(32) NOT NULL REFERENCES stations(station_id),
  railway_section     VARCHAR(255) NOT NULL,
  distance_km         NUMERIC(8, 2) CHECK (distance_km >= 0),
  track_type          VARCHAR(64),
  electrification     VARCHAR(64),
  speed_limit_kmph    SMALLINT,
  operational_status  VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  UNIQUE (from_station_id, to_station_id, railway_section)
);

CREATE INDEX idx_sections_from ON railway_sections(from_station_id);
CREATE INDEX idx_sections_to ON railway_sections(to_station_id);

-- ----------------------------------------------------------------------------
-- 7. TRAIN MASTER (Table 7 — trains / train_master)
--    Explicitly separates long-distance REGULAR / SPECIAL trains from
--    metropolitan & regional LOCAL_SUBURBAN services via service_type enum.
-- ----------------------------------------------------------------------------
CREATE TABLE trains (
  train_id                    VARCHAR(32) PRIMARY KEY,
  train_number                VARCHAR(16) NOT NULL UNIQUE,
  train_name                  VARCHAR(255) NOT NULL,
  train_name_english          VARCHAR(255) NOT NULL,
  train_name_local            VARCHAR(255),
  source_classification       VARCHAR(64),
  train_type                  VARCHAR(64) NOT NULL,
  train_category              VARCHAR(64) NOT NULL,
  service_type                train_service_type NOT NULL DEFAULT 'REGULAR',
  suburban_network            VARCHAR(128),
  is_suburban_commuter        BOOLEAN GENERATED ALWAYS AS (service_type = 'LOCAL_SUBURBAN') STORED,
  train_status                train_operational_status NOT NULL DEFAULT 'UNKNOWN',
  service_start_station_code  VARCHAR(16) NOT NULL,
  service_start_station_name  VARCHAR(255) NOT NULL,
  service_end_station_code    VARCHAR(16) NOT NULL,
  service_end_station_name    VARCHAR(255) NOT NULL,
  start_station_id            VARCHAR(32) REFERENCES stations(station_id),
  end_station_id              VARCHAR(32) REFERENCES stations(station_id),
  total_route_distance_km     NUMERIC(8, 2) CHECK (total_route_distance_km >= 0),
  total_scheduled_travel_mins INTEGER CHECK (total_scheduled_travel_mins >= 0),
  train_originating_zone      VARCHAR(16) REFERENCES railway_zones(zone_id),
  train_originating_division  VARCHAR(24) REFERENCES railway_divisions(division_id),
  train_destination_zone      VARCHAR(16) REFERENCES railway_zones(zone_id),
  train_destination_division  VARCHAR(24) REFERENCES railway_divisions(division_id),
  rake_type                   VARCHAR(64),
  gauge                       VARCHAR(32) DEFAULT 'BG_1676MM',
  electrification_status      VARCHAR(64),
  coach_composition           JSONB,
  classes_available           JSONB,
  catering_status             VARCHAR(64),
  reservation_status          VARCHAR(64),
  first_service_date          DATE,
  last_service_date           DATE,
  effective_from              DATE,
  effective_to                DATE,
  source_id                   VARCHAR(64) REFERENCES data_sources(source_id),
  source_url                  TEXT,
  verified_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verification_status         verification_level NOT NULL,
  remarks                     TEXT
);

-- Canonical train_master alias view & separated service views
CREATE OR REPLACE VIEW train_master AS SELECT * FROM trains;
CREATE OR REPLACE VIEW long_distance_trains AS
  SELECT * FROM trains WHERE service_type IN ('REGULAR', 'SPECIAL');
CREATE OR REPLACE VIEW local_suburban_trains AS
  SELECT * FROM trains WHERE service_type = 'LOCAL_SUBURBAN';

CREATE INDEX idx_trains_number ON trains(train_number);
CREATE INDEX idx_trains_type ON trains(train_type);
CREATE INDEX idx_trains_service_type ON trains(service_type);
CREATE INDEX idx_trains_suburban_network ON trains(suburban_network) WHERE service_type = 'LOCAL_SUBURBAN';
CREATE INDEX idx_trains_long_distance ON trains(train_type, train_status) WHERE service_type <> 'LOCAL_SUBURBAN';
CREATE INDEX idx_trains_status ON trains(train_status);
CREATE INDEX idx_trains_origin_dest ON trains(service_start_station_code, service_end_station_code);

-- ----------------------------------------------------------------------------
-- 8. TRAIN ROUTE VERSIONS & STOPS (Tables 8 & 9)
-- ----------------------------------------------------------------------------
CREATE TABLE train_route_versions (
  route_id            VARCHAR(64) PRIMARY KEY,
  train_number        VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  version_number      INTEGER NOT NULL DEFAULT 1,
  effective_from      DATE NOT NULL,
  effective_to        DATE,
  is_current          BOOLEAN NOT NULL DEFAULT TRUE,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  UNIQUE (train_number, version_number)
);

CREATE TABLE train_route_stops (
  route_stop_id                  BIGSERIAL PRIMARY KEY,
  train_number                   VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  route_id                       VARCHAR(64) NOT NULL REFERENCES train_route_versions(route_id),
  route_sequence                 INTEGER NOT NULL CHECK (route_sequence >= 1),
  station_id                     VARCHAR(32) REFERENCES stations(station_id),
  station_code                   VARCHAR(16) NOT NULL,
  station_name                   VARCHAR(255) NOT NULL,
  station_sequence               INTEGER NOT NULL CHECK (station_sequence >= 1),
  stop_type                      route_stop_type NOT NULL,
  scheduled_arrival              TIME,
  scheduled_departure            TIME,
  scheduled_arrival_day_offset   SMALLINT NOT NULL DEFAULT 0 CHECK (scheduled_arrival_day_offset >= 0),
  scheduled_departure_day_offset SMALLINT NOT NULL DEFAULT 0 CHECK (scheduled_departure_day_offset >= 0),
  halt_duration_minutes          INTEGER CHECK (halt_duration_minutes >= 0),
  distance_from_origin_km        NUMERIC(8, 2) CHECK (distance_from_origin_km >= 0),
  distance_from_previous_km      NUMERIC(8, 2) CHECK (distance_from_previous_km >= 0),
  distance_to_next_km            NUMERIC(8, 2) CHECK (distance_to_next_km >= 0),
  stop_status                    VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  route_effective_from           DATE,
  route_effective_to             DATE,
  source_id                      VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status            verification_level NOT NULL,
  remarks                        TEXT,
  UNIQUE (route_id, route_sequence)
);

CREATE INDEX idx_route_stops_train_seq ON train_route_stops(train_number, route_sequence);
CREATE INDEX idx_route_stops_station ON train_route_stops(station_code, train_number);

-- ----------------------------------------------------------------------------
-- 9. OPERATING DAYS & CALENDAR EXCEPTIONS (Tables 10 & 11)
-- ----------------------------------------------------------------------------
CREATE TABLE train_operating_days (
  train_number        VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  day_of_week         VARCHAR(12) NOT NULL CHECK (day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
  operates            BOOLEAN NOT NULL DEFAULT TRUE,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  PRIMARY KEY (train_number, day_of_week)
);

CREATE TABLE train_calendar (
  calendar_id         BIGSERIAL PRIMARY KEY,
  train_number        VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  calendar_date       DATE NOT NULL,
  service_status      VARCHAR(32) NOT NULL,
  exception_type      VARCHAR(64) NOT NULL,
  exception_reason    TEXT,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  effective_from      DATE,
  effective_to        DATE,
  verified_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (train_number, calendar_date)
);

-- ----------------------------------------------------------------------------
-- 10. SKIPPED STATIONS ALONG VERIFIED CORRIDORS (Table 12)
-- ----------------------------------------------------------------------------
CREATE TABLE train_skipped_stations (
  skipped_id                    BIGSERIAL PRIMARY KEY,
  train_number                  VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  route_id                      VARCHAR(64) NOT NULL REFERENCES train_route_versions(route_id),
  station_id                    VARCHAR(32) REFERENCES stations(station_id),
  station_code                  VARCHAR(16) NOT NULL,
  station_name                  VARCHAR(255) NOT NULL,
  railway_section               VARCHAR(255),
  sequence_on_corridor          INTEGER NOT NULL,
  nearest_previous_halt_station VARCHAR(16) NOT NULL,
  nearest_next_halt_station     VARCHAR(16) NOT NULL,
  distance_from_prev_halt_km    NUMERIC(8, 2),
  distance_to_next_halt_km      NUMERIC(8, 2),
  passage_status                VARCHAR(64) NOT NULL DEFAULT 'UNVERIFIED_ROUTE_INFERENCE',
  inference_method              VARCHAR(128) NOT NULL,
  confidence_level              VARCHAR(32) NOT NULL,
  source_id                     VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status           verification_level NOT NULL,
  remarks                       TEXT
);

CREATE INDEX idx_skipped_train ON train_skipped_stations(train_number, sequence_on_corridor);
CREATE INDEX idx_skipped_station ON train_skipped_stations(station_code);

-- ----------------------------------------------------------------------------
-- 11. SPECIAL TRAINS & OPERATIONAL CHANGES (Tables 13 & 14)
-- ----------------------------------------------------------------------------
CREATE TABLE train_special_services (
  special_service_id       VARCHAR(64) PRIMARY KEY,
  train_number             VARCHAR(16) NOT NULL,
  train_name               VARCHAR(255) NOT NULL,
  special_train_category   VARCHAR(64) NOT NULL,
  train_type               VARCHAR(64) NOT NULL,
  origin_station_code      VARCHAR(16) NOT NULL,
  destination_station_code VARCHAR(16) NOT NULL,
  total_distance_km        NUMERIC(8, 2),
  departure_time           TIME,
  arrival_time             TIME,
  operating_days           JSONB,
  first_operating_date     DATE,
  last_operating_date      DATE,
  operating_dates          JSONB,
  announcement_date        DATE,
  originating_zone         VARCHAR(16) REFERENCES railway_zones(zone_id),
  originating_division     VARCHAR(24) REFERENCES railway_divisions(division_id),
  special_reason           TEXT,
  event_name               VARCHAR(128),
  service_status           train_operational_status NOT NULL,
  status_as_of             DATE NOT NULL,
  source_id                VARCHAR(64) REFERENCES data_sources(source_id),
  source_url               TEXT,
  verified_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  remarks                  TEXT
);

CREATE TABLE train_operational_changes (
  change_id              BIGSERIAL PRIMARY KEY,
  train_number           VARCHAR(16) NOT NULL,
  train_name             VARCHAR(255),
  change_type            VARCHAR(64) NOT NULL,
  affected_date          DATE,
  effective_from         DATE NOT NULL,
  effective_to           DATE,
  affected_station       VARCHAR(16),
  affected_route_section VARCHAR(255),
  old_schedule           JSONB,
  new_schedule           JSONB,
  reason                 TEXT,
  official_notice        TEXT,
  source_url             TEXT,
  verified_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status                 VARCHAR(32) NOT NULL
);

-- ----------------------------------------------------------------------------
-- 12. COACHES, FACILITIES & INTERCHANGE CONNECTIONS (Tables 15, 16, 17)
-- ----------------------------------------------------------------------------
CREATE TABLE train_coaches_and_classes (
  id                  BIGSERIAL PRIMARY KEY,
  train_number        VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  class_code          VARCHAR(16) NOT NULL,
  coach_count         SMALLINT,
  rake_type           VARCHAR(64),
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  UNIQUE (train_number, class_code)
);

CREATE TABLE station_facilities (
  facility_id         BIGSERIAL PRIMARY KEY,
  station_id          VARCHAR(32) NOT NULL REFERENCES stations(station_id),
  facility_type       VARCHAR(64) NOT NULL,
  details             JSONB,
  verified_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verification_status verification_level NOT NULL
);

CREATE TABLE station_connections (
  connection_id       BIGSERIAL PRIMARY KEY,
  from_station_id     VARCHAR(32) NOT NULL REFERENCES stations(station_id),
  to_station_id       VARCHAR(32) NOT NULL REFERENCES stations(station_id),
  connection_type     VARCHAR(64) NOT NULL,
  transfer_distance_m INTEGER,
  min_transfer_mins   INTEGER,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL
);

-- ----------------------------------------------------------------------------
-- 13. VERIFICATION, AUDIT UPDATES & HISTORICAL ARCHIVES (Tables 19, 20, 21, 22)
-- ----------------------------------------------------------------------------
CREATE TABLE data_verification (
  verification_id     BIGSERIAL PRIMARY KEY,
  entity_table        VARCHAR(64) NOT NULL,
  entity_record_id    VARCHAR(64) NOT NULL,
  verification_status verification_level NOT NULL,
  checked_rule        VARCHAR(128) NOT NULL,
  is_passed           BOOLEAN NOT NULL,
  conflict_details    TEXT,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verified_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE dataset_updates (
  update_id             BIGSERIAL PRIMARY KEY,
  dataset_name          VARCHAR(64) NOT NULL,
  update_type           VARCHAR(64) NOT NULL,
  affected_record_id    VARCHAR(64),
  affected_train_number VARCHAR(16),
  affected_station_code VARCHAR(16),
  previous_value        JSONB,
  new_value             JSONB,
  change_date           DATE NOT NULL,
  effective_date        DATE NOT NULL,
  source_url            TEXT,
  verification_status   verification_level NOT NULL,
  processed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE historical_train_records (
  history_id          BIGSERIAL PRIMARY KEY,
  train_number        VARCHAR(16) NOT NULL,
  train_name          VARCHAR(255) NOT NULL,
  snapshot_payload    JSONB NOT NULL,
  valid_from          DATE,
  valid_to            DATE,
  archived_reason     VARCHAR(128) NOT NULL,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  archived_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE historical_station_records (
  history_id          BIGSERIAL PRIMARY KEY,
  station_code        VARCHAR(16) NOT NULL,
  former_station_name VARCHAR(255) NOT NULL,
  successor_code      VARCHAR(16),
  valid_from          DATE,
  valid_to            DATE,
  change_reason       VARCHAR(128) NOT NULL,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  archived_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 14. SEPARATED SCHEDULED STOPS, CORRIDOR TRAVERSAL & PASSING STATIONS
-- ----------------------------------------------------------------------------
CREATE TYPE train_station_status AS ENUM (
  'ORIGIN',
  'DESTINATION',
  'SCHEDULED_HALT',
  'PASSING_THROUGH',
  'TECHNICAL_STOP',
  'OPERATIONAL_STOP',
  'TEMPORARY_HALT',
  'UNKNOWN'
);

CREATE TABLE train_scheduled_stops (
  scheduled_stop_id              BIGSERIAL PRIMARY KEY,
  train_number                   VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  route_id                       VARCHAR(64) NOT NULL REFERENCES train_route_versions(route_id),
  stop_sequence                  INTEGER NOT NULL CHECK (stop_sequence >= 1),
  station_id                     VARCHAR(32) REFERENCES stations(station_id),
  station_code                   VARCHAR(16) NOT NULL,
  station_status                 train_station_status NOT NULL CHECK (station_status IN ('ORIGIN','SCHEDULED_HALT','DESTINATION','TEMPORARY_HALT')),
  boarding_permitted             BOOLEAN NOT NULL DEFAULT TRUE,
  alighting_permitted            BOOLEAN NOT NULL DEFAULT TRUE,
  scheduled_arrival              TIME,
  scheduled_departure            TIME,
  arrival_day_offset             SMALLINT NOT NULL DEFAULT 0,
  departure_day_offset           SMALLINT NOT NULL DEFAULT 0,
  halt_duration_minutes          INTEGER CHECK (halt_duration_minutes >= 0),
  distance_from_origin_km        NUMERIC(8, 2) CHECK (distance_from_origin_km >= 0),
  source_id                      VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status            verification_level NOT NULL,
  UNIQUE (route_id, stop_sequence)
);

CREATE INDEX idx_sched_stops_train ON train_scheduled_stops(train_number, stop_sequence);
CREATE INDEX idx_sched_stops_station ON train_scheduled_stops(station_code, train_number);

CREATE TABLE railway_section_stations (
  id                  BIGSERIAL PRIMARY KEY,
  section_id          VARCHAR(64) NOT NULL REFERENCES railway_sections(section_id),
  station_id          VARCHAR(32) NOT NULL REFERENCES stations(station_id),
  sequence_on_section INTEGER NOT NULL CHECK (sequence_on_section >= 1),
  distance_from_start NUMERIC(8, 2),
  UNIQUE (section_id, sequence_on_section)
);

CREATE TABLE train_route_sections (
  id                  BIGSERIAL PRIMARY KEY,
  route_id            VARCHAR(64) NOT NULL REFERENCES train_route_versions(route_id),
  train_number        VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  section_id          VARCHAR(64) NOT NULL REFERENCES railway_sections(section_id),
  section_sequence    INTEGER NOT NULL CHECK (section_sequence >= 1),
  UNIQUE (route_id, section_sequence)
);

CREATE TABLE train_route_traversal (
  traversal_id        BIGSERIAL PRIMARY KEY,
  train_number        VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  route_id            VARCHAR(64) NOT NULL REFERENCES train_route_versions(route_id),
  corridor_sequence   INTEGER NOT NULL CHECK (corridor_sequence >= 1),
  station_id          VARCHAR(32) REFERENCES stations(station_id),
  station_code        VARCHAR(16) NOT NULL,
  station_status      train_station_status NOT NULL,
  scheduled_arrival   TIME,
  scheduled_departure TIME,
  verified_pass_time  TIME,
  day_offset          SMALLINT,
  halt_duration_mins  INTEGER,
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  UNIQUE (route_id, corridor_sequence)
);

CREATE INDEX idx_traversal_train_seq ON train_route_traversal(train_number, corridor_sequence);
CREATE INDEX idx_traversal_station_status ON train_route_traversal(station_code, station_status);

CREATE TABLE train_passing_stations (
  passing_id          BIGSERIAL PRIMARY KEY,
  train_number        VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  route_id            VARCHAR(64) NOT NULL REFERENCES train_route_versions(route_id),
  corridor_sequence   INTEGER NOT NULL,
  station_id          VARCHAR(32) REFERENCES stations(station_id),
  station_code        VARCHAR(16) NOT NULL,
  verified_pass_time  TIME,
  prev_scheduled_halt VARCHAR(16),
  next_scheduled_halt VARCHAR(16),
  source_id           VARCHAR(64) REFERENCES data_sources(source_id),
  verification_status verification_level NOT NULL,
  UNIQUE (route_id, corridor_sequence)
);

CREATE INDEX idx_passing_train ON train_passing_stations(train_number);
CREATE INDEX idx_passing_station ON train_passing_stations(station_code);

-- ----------------------------------------------------------------------------
-- 15. COMPREHENSIVE STRUCTURED TRAIN FARE SCHEMA (Section 12)
-- ----------------------------------------------------------------------------
CREATE TYPE fare_record_type AS ENUM (
  'VERIFIED_OFFICIAL_FARE',
  'VERIFIED_SCHEDULED_FARE',
  'HISTORICAL_FARE',
  'ESTIMATED_FARE',
  'APPROXIMATE_FARE',
  'UNAVAILABLE'
);

CREATE TABLE fare_classes (
  class_code          VARCHAR(8) PRIMARY KEY,
  passenger_class     VARCHAR(64) NOT NULL UNIQUE,
  is_air_conditioned  BOOLEAN NOT NULL,
  gst_rate_pct        NUMERIC(4, 2) NOT NULL DEFAULT 0,
  reservation_charge  NUMERIC(8, 2) NOT NULL DEFAULT 0,
  superfast_charge    NUMERIC(8, 2) NOT NULL DEFAULT 0
);

CREATE TABLE fare_quotas (
  quota_code          VARCHAR(16) PRIMARY KEY,
  quota_name          VARCHAR(64) NOT NULL UNIQUE,
  description         TEXT
);

CREATE TABLE fare_sources (
  fare_source_id      VARCHAR(64) PRIMARY KEY,
  source_name         VARCHAR(255) NOT NULL,
  source_priority     SMALLINT NOT NULL CHECK (source_priority BETWEEN 1 AND 5),
  source_url          TEXT,
  is_official         BOOLEAN NOT NULL DEFAULT FALSE,
  notes               TEXT
);

CREATE TABLE fare_effective_periods (
  period_id           VARCHAR(32) PRIMARY KEY,
  effective_from      DATE NOT NULL,
  effective_to        DATE,
  circular_reference  VARCHAR(128),
  remarks             TEXT
);

CREATE TABLE train_fares (
  fare_record_id           VARCHAR(96) PRIMARY KEY,
  train_number             VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  route_id                 VARCHAR(64) REFERENCES train_route_versions(route_id),
  origin_station_code      VARCHAR(16) NOT NULL,
  destination_station_code VARCHAR(16) NOT NULL,
  origin_station_id        VARCHAR(32) REFERENCES stations(station_id),
  destination_station_id   VARCHAR(32) REFERENCES stations(station_id),
  journey_distance_km      NUMERIC(8, 2) CHECK (journey_distance_km > 0),
  class_code               VARCHAR(8) NOT NULL REFERENCES fare_classes(class_code),
  fare_category            VARCHAR(64) NOT NULL,
  base_fare                NUMERIC(10, 2) CHECK (base_fare >= 0),
  reservation_charge       NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (reservation_charge >= 0),
  superfast_charge         NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (superfast_charge >= 0),
  supplementary_charge     NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (supplementary_charge >= 0),
  catering_charge          NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (catering_charge >= 0),
  other_mandatory_charges  NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (other_mandatory_charges >= 0),
  total_fare               NUMERIC(10, 2) NOT NULL CHECK (total_fare >= 0),
  fare_currency            CHAR(3) NOT NULL DEFAULT 'INR',
  passenger_type           VARCHAR(32) NOT NULL DEFAULT 'ADULT',
  quota_code               VARCHAR(16) NOT NULL REFERENCES fare_quotas(quota_code),
  period_id                VARCHAR(32) REFERENCES fare_effective_periods(period_id),
  fare_effective_from      DATE NOT NULL,
  fare_effective_to        DATE,
  fare_date                DATE NOT NULL,
  fare_source_id           VARCHAR(64) REFERENCES fare_sources(fare_source_id),
  source_url               TEXT,
  retrieved_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verification_status      verification_level NOT NULL,
  fare_type                fare_record_type NOT NULL,
  remarks                  TEXT,
  UNIQUE (train_number, origin_station_code, destination_station_code, class_code, quota_code, fare_effective_from)
);

CREATE INDEX idx_fares_train ON train_fares(train_number);
CREATE INDEX idx_fares_od_pair ON train_fares(origin_station_code, destination_station_code);
CREATE INDEX idx_fares_class ON train_fares(class_code);
CREATE INDEX idx_fares_effective ON train_fares(fare_effective_from, fare_effective_to);

CREATE TABLE fare_components (
  component_id        BIGSERIAL PRIMARY KEY,
  fare_record_id      VARCHAR(96) NOT NULL REFERENCES train_fares(fare_record_id) ON DELETE CASCADE,
  component_name      VARCHAR(64) NOT NULL,
  amount              NUMERIC(10, 2) NOT NULL,
  is_taxable          BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE fare_verification (
  verification_id     BIGSERIAL PRIMARY KEY,
  fare_record_id      VARCHAR(96) NOT NULL REFERENCES train_fares(fare_record_id),
  checked_rule        VARCHAR(128) NOT NULL,
  is_passed           BOOLEAN NOT NULL,
  discrepancy_notes   TEXT,
  verified_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE fare_history (
  fare_history_id     BIGSERIAL PRIMARY KEY,
  fare_record_id      VARCHAR(96) NOT NULL,
  train_number        VARCHAR(16) NOT NULL,
  class_code          VARCHAR(8) NOT NULL,
  previous_total_fare NUMERIC(10, 2) NOT NULL,
  new_total_fare      NUMERIC(10, 2) NOT NULL,
  effective_from      DATE NOT NULL,
  archived_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 16. IMMUTABLE DATA CORRECTION AUDIT LOG (Section 14)
-- ----------------------------------------------------------------------------
CREATE TABLE data_correction_log (
  correction_id       VARCHAR(32) PRIMARY KEY,
  dataset_name        VARCHAR(64) NOT NULL,
  record_id           VARCHAR(64) NOT NULL,
  train_number        VARCHAR(16),
  station_code        VARCHAR(16),
  original_value      TEXT NOT NULL,
  corrected_value     TEXT NOT NULL,
  correction_reason   TEXT NOT NULL,
  correction_source   VARCHAR(128) NOT NULL,
  correction_date     DATE NOT NULL,
  verification_status verification_level NOT NULL
);

CREATE INDEX idx_correction_train ON data_correction_log(train_number);
CREATE INDEX idx_correction_station ON data_correction_log(station_code);

-- ----------------------------------------------------------------------------
-- 17. BACKGROUND OFFICIAL NOTICE VERIFICATION & DISCREPANCY FLAGS
-- ----------------------------------------------------------------------------
CREATE TABLE train_notice_discrepancies (
  discrepancy_id       VARCHAR(64) PRIMARY KEY,
  train_number         VARCHAR(16) NOT NULL REFERENCES trains(train_number),
  discrepancy_type     VARCHAR(48) NOT NULL CHECK (
    discrepancy_type IN (
      'NOTICE_CANCELLED',
      'NOTICE_DIVERTED',
      'NOTICE_RESCHEDULED',
      'NOTICE_SHORT_TERMINATED',
      'OPERATING_DAYS_CONFLICT',
      'RETURN_PAIR_MISMATCH',
      'MISSING_OPERATING_DAYS',
      'STATUS_REQUIRES_NTES_CONFIRMATION'
    )
  ),
  severity             VARCHAR(16) NOT NULL CHECK (severity IN ('HIGH', 'MEDIUM', 'INFO')),
  stored_value         TEXT,
  official_notice_ref  TEXT,
  notice_headline      TEXT,
  notice_source_name   VARCHAR(128) NOT NULL,
  notice_source_url    TEXT NOT NULL,
  notice_published_at  TIMESTAMPTZ,
  detected_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolution_status    VARCHAR(32) NOT NULL DEFAULT 'OPEN'
);

CREATE INDEX idx_discrepancy_train ON train_notice_discrepancies(train_number);
CREATE INDEX idx_discrepancy_type ON train_notice_discrepancies(discrepancy_type, severity);

-- ----------------------------------------------------------------------------
-- 18. AUTOMATED SUBURBAN / LOCAL SCHEDULE INGESTION AUDIT RUNS
-- ----------------------------------------------------------------------------
CREATE TABLE suburban_ingestion_runs (
  run_id                  VARCHAR(64) PRIMARY KEY,
  started_at              TIMESTAMPTZ NOT NULL,
  completed_at            TIMESTAMPTZ NOT NULL,
  trains_scanned          INTEGER NOT NULL,
  local_suburban_total    INTEGER NOT NULL,
  newly_classified_count  INTEGER NOT NULL,
  long_distance_separated INTEGER NOT NULL,
  special_separated       INTEGER NOT NULL,
  networks_breakdown      JSONB NOT NULL,
  status                  VARCHAR(32) NOT NULL DEFAULT 'COMPLETED'
);
`;
