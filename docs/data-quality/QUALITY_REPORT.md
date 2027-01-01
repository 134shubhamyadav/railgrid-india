# RailGrid India — Automated Internal Consistency & Quality Report

**Validation Timestamp:** `2027-01-01T05:15:19.110Z`  
**Validation Scope:** Internal consistency, schema, provenance, and GeoJSON structural/bounds checks (*not* independent live NTES verification)  
**Overall Hard-Gate Status:** **PASSED** (26/26 automated checks passed)  
**Machine-Readable Report:** [`datasets/quality-reports/dataset-quality.json`](../../datasets/quality-reports/dataset-quality.json)

> Every figure below is computed directly from the dataset files in `data/processed/` and `datasets/`. Internal consistency validation confirms structural integrity and honest provenance; it does **not** independently prove live operational accuracy against official Indian Railways / NTES feeds.

---

## 1. Automated Hard-Gate Checks (26/26)

| Check ID | Validation Rule | Status | Observed Value |
| --- | --- | --- | ---: |
| `stations_unique_codes` | Unique station codes (0 duplicates) | PASS | `0` |
| `stations_non_empty_codes` | All stations have non-empty code | PASS | `0` |
| `stations_india_bounds` | All geocoded stations within India WGS84 bounds | PASS | `0` |
| `stations_zero_centroid_clusters` | Zero suspicious coordinate clusters (>=4 stations sharing exact 4-decimal coord) | PASS | `0` |
| `stations_valid_zone_codes` | All populated station railway zone codes match 18 IR zones + KRCL | PASS | `0` |
| `trains_unique_numbers` | Unique train numbers (0 duplicates) | PASS | `0` |
| `trains_non_empty_names` | All trains have non-empty names | PASS | `0` |
| `trains_active_5digit_numbers` | All active 2026 trains have strict 5-digit numbers | PASS | `0` |
| `trains_valid_identifier_format` | All catalog trains match 4–5 digit or historical slip-coach identifier format | PASS | `0` |
| `trains_valid_days` | All populated operating-day values valid (Monday–Sunday) | PASS | `0` |
| `trains_active_days_coverage` | 100% of active 2026 trains have populated operating-day arrays (coverage check) | PASS | `15927/15927` |
| `timetables_zero_blank_routes` | Zero trains with blank or <2-stop routes | PASS | `0` |
| `timetables_monotonic_sequence` | Strictly increasing stop sequences | PASS | `0` |
| `timetables_valid_hhmm` | All populated arrival/departure timestamps valid 24h HH:MM | PASS | `0` |
| `timetables_zero_negative_halts` | Zero negative halt durations across all stops | PASS | `0` |
| `fares_non_negative` | Zero negative fare records | PASS | `0` |
| `fares_no_duplicates` | Zero duplicate fare records | PASS | `0` |
| `fares_complete_provenance` | 100% of fare records have explicit fare_type and source_id | PASS | `0` |
| `geojson_valid_structure_and_bounds` | All GeoJSON boundary & network-link layers pass structural and WGS84 bounds validation | PASS | `0` |
| `stations_ownership_registry_parity` | All station override hubs match effective-dated ownership registry | PASS | `0` |
| `stations_state_country_standardized` | All stations have ISO country_code (IN/BD/NP) and zero legacy state names | PASS | `0` |
| `stations_alias_registry_integrity` | All 13 legacy aliases preserved non-destructively and BYPL/SMVB kept distinct | PASS | `0` |
| `trains_validity_fields_present` | 100% of trains include explicit valid_from, valid_until, and validity_status fields | PASS | `0` |
| `route_traversal_synced_with_routes` | route_traversal.json.gz & skipped_stations.json.gz match routes.json.gz 1:1 | PASS | `339472/339472 stops, 708100/708100 passing` |
| `osm_tracks_non_zero_and_attributed` | OSM track GeoJSON has zero degenerate segments and honest ODbL bbox metadata | PASS | `44807 (zeroLen=0)` |
| `media_credits_complete` | Every JPG in public/images/rail/ is accounted for in CREDITS_2026.md | PASS | `11/11` |

---

## 2. Transparent Warnings & Documented Data Anomalies

- **[`INFO`] `untimed_intermediate_stops` (28):** 28 intermediate stops across 4 trains (15595, 15596, 64011, 90005) lack upstream clock timings; times are preserved as null rather than fabricated.
- **[`INFO`] `extended_tourist_halts_gt_480m` (36):** 36 stops exceed 480 minutes — verified multi-hour/overnight sightseeing halts on tourist/charter specials (Deccan Odyssey, Maharajas' Express, Palace on Wheels, Bharat Gaurav).
- **[`INFO`] `historical_slip_coach_routes` (69):** 69 archived historical records use legacy Indian Railways slip-coach identifiers (e.g. 11039-Slip); 0 active 2026 trains use non-5-digit identifiers.
- **[`LIMITATION`] `independent_official_ntes_audit` (0):** Internal consistency validation does NOT independently compare all 15,927 active schedules against official CRIS/NTES live feeds. See datasets/quality-reports/independent-verification.json for empirical live cross-checks (Wikidata CC0 + 25 hubs + 118 stratified routes).

---

## 3. Stations Master Audit

- **Total Records / Unique Station Codes:** 9,915 / 9,915 (0 duplicates, 0 missing)
- **Valid Individual WGS84 Coordinates (India Bounds 6°–38°N, 68°–98°E):** 9,776 (98.6%)
- **Missing Coordinates:** 139 (left `null`, never fabricated)
- **Invalid / Out-of-Bounds Coordinates:** 0
- **Suspicious Coordinate Clusters (≥4 stations sharing exact 4-decimal coord):** 0
- **Missing Administrative Fields:** Zone: 704 · Division: 1,050 · State: 109

---

## 4. Trains Master Audit

- **Total Records / Unique Train Numbers:** 18,160 / 18,160 (0 duplicates)
- **Active 2026 Services:** 15,927 (**100%** have populated weekly operating days; **0** non-5-digit identifiers)
- **Historical / Archived Services:** 2,233 (includes 69 legacy slip-coach identifiers)
- **Invalid Catalog Identifiers / Invalid Weekday Values:** 0 / 0

---

## 5. Timetables & Scheduled Stops Audit

- **Trains with Complete Routes (≥2 stops):** 18,160 (0 missing)
- **Total Scheduled Passenger Stops:** 339,472
- **Overnight / Midnight-Crossing Trains:** 1,214
- **Negative Halt Durations:** 0
- **Extended Tourist/Charter Halts (>480m):** 36
- **Untimed Intermediate Stops:** 28 (across 4 trains: 15595, 15596, 64011, 90005)

---

## 6. Fares Audit

- **Total Fare Records:** 24,007
- **Missing Provenance (`fare_type` or `source_id`):** 0
- **Negative Fares / Duplicate Fare Keys / Missing Classes:** 0 / 0 / 0
- **Official Live IRCTC Fares:** **0** (not claimed as official ticket prices)
- **Fare Type Distribution:** `APPROXIMATE_FARE`: 10 · `ESTIMATED_FARE`: 23,996 · `UNAVAILABLE`: 1
- **Source ID Distribution:** `SRC_CROSSCHECK_TIMETABLES`: 10 · `SRC_IRCA_DISTANCE_TARIFF_MODEL`: 23,997

---

## 7. GeoJSON Structural & Bounds Validation

- **India States/UT Polygons:** 36 features · 0 errors (PASS)
- **India District Polygons:** 737 features · 0 errors (PASS)
- **Timetable Network Links GeoJSON:** 18,471 features · 0 errors (PASS; all flagged `physical_track_verified: false`)

---

## 8. Known Limitations

- Internal consistency checks validate schemas, keys, bounds, and formats — they do NOT constitute independent verification of every train against official NTES/CRIS records.
- 139 of 9915 stations (1.4%) do not yet have verified individual WGS84 coordinates and are left null rather than fabricated.
- 109 stations (1.1%) lack a state value (neither upstream nor GeoJSON PIP matched); state values are not fabricated.
- 704 stations lack railway zone assignment and 1050 lack division assignment.
- 2233 historical 2016–2017 train records are preserved for archival completeness; 837 discontinued/reassigned legacy trains intentionally have empty 2026 operating days.
- 0 of 24007 fare records are official live IRCTC prices (10 are cross-verified approximate benchmarks and 23,996 are IRCA telescopic distance model estimates).
- 1 route stop references and 0 train origin/destination references point to minor operational or legacy codes absent from the primary station master.
