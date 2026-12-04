/**
 * In-Process SQLite 3 Relational Engine (Node.js native `node:sqlite`)
 *
 * Hydrates 5 normalized, B-tree indexed SQL tables from the compact gzipped
 * Indian Railways datasets at server startup so analytical queries,
 * aggregations, and station/train lookups execute over a real relational RDBMS
 * alongside the sub-millisecond spatial/graph indexes.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export interface SqliteEngineSummary {
  active: boolean;
  engine: string;
  tables: Record<string, number>;
  indexes: number;
  total_rows: number;
  load_time_ms: number;
}

class SqliteRailStore {
  private db: any = null;
  private summary: SqliteEngineSummary = {
    active: false,
    engine: 'Unavailable',
    tables: {},
    indexes: 0,
    total_rows: 0,
    load_time_ms: 0
  };

  public init(params: {
    stations: any[];
    trains: any[];
    routesByTrain: Record<string, any[]>;
    trainFares: any[];
    sections: any[];
  }): SqliteEngineSummary {
    const t0 = Date.now();
    try {
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(':memory:');

      db.exec(`
        PRAGMA journal_mode = OFF;
        PRAGMA synchronous = OFF;
        PRAGMA temp_store = MEMORY;

        CREATE TABLE stations (
          station_code TEXT PRIMARY KEY,
          station_name TEXT NOT NULL,
          railway_zone_code TEXT,
          railway_division_name TEXT,
          state TEXT,
          latitude REAL,
          longitude REAL,
          coordinate_status TEXT,
          scheduled_train_count INTEGER DEFAULT 0,
          passing_train_count INTEGER DEFAULT 0
        );

        CREATE TABLE trains (
          train_number TEXT PRIMARY KEY,
          train_name TEXT NOT NULL,
          train_type TEXT NOT NULL,
          service_type TEXT NOT NULL,
          train_status TEXT NOT NULL,
          zone_code TEXT,
          origin_code TEXT NOT NULL,
          destination_code TEXT NOT NULL,
          departure_time TEXT,
          arrival_time TEXT,
          total_distance_km REAL,
          total_travel_mins INTEGER,
          stop_count INTEGER DEFAULT 0,
          passing_station_count INTEGER DEFAULT 0,
          schedule_completeness TEXT
        );

        CREATE TABLE route_stops (
          train_number TEXT NOT NULL,
          seq INTEGER NOT NULL,
          station_code TEXT NOT NULL,
          arr TEXT,
          dep TEXT,
          day_offset INTEGER,
          halt_mins INTEGER,
          stop_type TEXT,
          PRIMARY KEY (train_number, seq)
        );

        CREATE TABLE train_fares (
          fare_record_id TEXT PRIMARY KEY,
          train_number TEXT NOT NULL,
          class_code TEXT NOT NULL,
          passenger_class TEXT,
          base_fare REAL,
          total_fare REAL,
          fare_type TEXT,
          journey_distance_km REAL
        );

        CREATE TABLE sections (
          from_code TEXT NOT NULL,
          to_code TEXT NOT NULL,
          combined_trains INTEGER DEFAULT 0,
          straight_line_km REAL,
          section_classification TEXT,
          PRIMARY KEY (from_code, to_code)
        );
      `);

      db.exec('BEGIN TRANSACTION');

      const insStation = db.prepare(
        `INSERT OR REPLACE INTO stations VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of params.stations) {
        insStation.run(
          s.station_code,
          s.station_name,
          s.railway_zone_code ?? null,
          s.railway_division_name ?? null,
          s.state ?? null,
          s.latitude ?? null,
          s.longitude ?? null,
          s.coordinate_status ?? null,
          s.scheduled_train_count ?? 0,
          s.passing_train_count ?? 0
        );
      }

      const insTrain = db.prepare(
        `INSERT OR REPLACE INTO trains VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const t of params.trains) {
        insTrain.run(
          t.train_number,
          t.train_name,
          t.train_type,
          t.service_type,
          t.train_status,
          t.zone_code ?? null,
          t.origin_code,
          t.destination_code,
          t.departure_time ?? null,
          t.arrival_time ?? null,
          t.total_distance_km ?? null,
          t.total_travel_mins ?? null,
          t.stop_count ?? 0,
          t.passing_station_count ?? 0,
          t.schedule_completeness ?? null
        );
      }

      const insStop = db.prepare(
        `INSERT OR REPLACE INTO route_stops VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      let stopRows = 0;
      for (const [tn, stops] of Object.entries(params.routesByTrain)) {
        if (!Array.isArray(stops)) continue;
        for (let i = 0; i < stops.length; i++) {
          const st = stops[i];
          insStop.run(
            tn,
            st.seq ?? i + 1,
            st.code,
            st.arr ?? null,
            st.dep ?? null,
            st.day ?? null,
            st.halt ?? null,
            st.type ?? null
          );
          stopRows++;
        }
      }

      const insFare = db.prepare(
        `INSERT OR REPLACE INTO train_fares VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const f of params.trainFares) {
        insFare.run(
          f.fare_record_id,
          f.train_number,
          f.class_code,
          f.passenger_class ?? null,
          f.base_fare ?? 0,
          f.total_fare ?? 0,
          f.fare_type ?? null,
          f.journey_distance_km ?? null
        );
      }

      const insSec = db.prepare(
        `INSERT OR REPLACE INTO sections VALUES (?, ?, ?, ?, ?)`
      );
      for (const sec of params.sections) {
        insSec.run(
          sec.from,
          sec.to,
          sec.combined_trains ?? 0,
          sec.straight_line_km ?? null,
          sec.section_classification ?? null
        );
      }

      db.exec(`
        CREATE INDEX idx_stations_zone_state ON stations(railway_zone_code, state);
        CREATE INDEX idx_stations_geo ON stations(latitude, longitude);
        CREATE INDEX idx_trains_status_type ON trains(train_status, train_type);
        CREATE INDEX idx_trains_od ON trains(origin_code, destination_code);
        CREATE INDEX idx_stops_station ON route_stops(station_code);
        CREATE INDEX idx_fares_train ON train_fares(train_number);
      `);
      db.exec('COMMIT');

      this.db = db;

      const stationCount = Number(db.prepare('SELECT COUNT(*) AS c FROM stations').get().c);
      const trainCount = Number(db.prepare('SELECT COUNT(*) AS c FROM trains').get().c);
      const fareCount = Number(db.prepare('SELECT COUNT(*) AS c FROM train_fares').get().c);
      const sectionCount = Number(db.prepare('SELECT COUNT(*) AS c FROM sections').get().c);

      this.summary = {
        active: true,
        engine: 'SQLite 3 Relational Engine (In-Process B-Tree Indexed)',
        tables: {
          stations: stationCount,
          trains: trainCount,
          route_stops: stopRows,
          train_fares: fareCount,
          sections: sectionCount
        },
        indexes: 6,
        total_rows: stationCount + trainCount + stopRows + fareCount + sectionCount,
        load_time_ms: Date.now() - t0
      };
      console.log(
        `[SQLite] Indexed ${this.summary.total_rows.toLocaleString()} relational rows across 5 tables in ${this.summary.load_time_ms}ms.`
      );
    } catch (err: any) {
      console.warn('[SQLite] Could not initialize native node:sqlite store:', err?.message || err);
    }
    return this.summary;
  }

  public getSummary(): SqliteEngineSummary {
    return this.summary;
  }

  public getZoneDistributionSql(): Array<{ zone_code: string; active_trains: number; stations: number }> {
    if (!this.db) return [];
    return this.db
      .prepare(
        `SELECT s.railway_zone_code AS zone_code,
                COUNT(DISTINCT s.station_code) AS stations,
                (SELECT COUNT(*) FROM trains t WHERE t.zone_code = s.railway_zone_code AND t.train_status = 'ACTIVE') AS active_trains
         FROM stations s
         WHERE s.railway_zone_code IS NOT NULL AND s.railway_zone_code != ''
         GROUP BY s.railway_zone_code
         ORDER BY active_trains DESC`
      )
      .all();
  }

  public getTrainTypeSummarySql(): Array<{ train_type: string; total: number; active_2026: number; avg_stops: number }> {
    if (!this.db) return [];
    return this.db
      .prepare(
        `SELECT train_type,
                COUNT(*) AS total,
                SUM(CASE WHEN train_status = 'ACTIVE' THEN 1 ELSE 0 END) AS active_2026,
                ROUND(AVG(stop_count), 1) AS avg_stops
         FROM trains
         GROUP BY train_type
         ORDER BY total DESC`
      )
      .all();
  }
}

export const sqliteRailStore = new SqliteRailStore();
