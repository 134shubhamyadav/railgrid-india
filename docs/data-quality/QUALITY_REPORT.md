# RailGrid India — Automated Data Quality Report

**Validation Timestamp:** `2026-12-05T05:11:05.149Z`  
**Overall Hard-Check Status:** **PASSED** (12/12 automated integrity checks passed)  
**Machine-Readable Report:** [`datasets/quality-reports/dataset-quality.json`](../../datasets/quality-reports/dataset-quality.json)

> Every figure below is computed directly from the actual dataset files in `data/processed/`. Completeness gaps are reported transparently without fabricating missing attributes.

---

## 1. Automated Integrity Checks

| Check ID | Validation Rule | Status | Observed Value |
| --- | --- | --- | ---: |
| `stations_unique_codes` | Unique station codes (0 duplicates) | PASS | `0` |
| `stations_non_empty_codes` | All stations have non-empty code | PASS | `0` |
| `stations_india_bounds` | All geocoded stations within India WGS84 bounds | PASS | `0` |
| `trains_unique_numbers` | Unique train numbers (0 duplicates) | PASS | `0` |
| `trains_non_empty_names` | All trains have non-empty names | PASS | `0` |
| `trains_valid_days` | All operating-day values valid (Mon–Sun) | PASS | `0` |
| `trains_active_days_coverage` | 100% of active 2026 trains have operating days | PASS | `15270/15270` |
| `timetables_zero_blank_routes` | Zero trains with blank or <2-stop routes | PASS | `0` |
| `timetables_monotonic_sequence` | Strictly increasing stop sequences | PASS | `0` |
| `timetables_valid_hhmm` | All arrival/departure timestamps valid 24h HH:MM | PASS | `0` |
| `fares_non_negative` | Zero negative fare records | PASS | `0` |
| `fares_no_duplicates` | Zero duplicate fare records | PASS | `0` |

---

## 2. Stations Master Audit

- **Total Records / Unique Station Codes:** 9,915 / 9,915 (0 duplicates, 0 missing)
- **Valid WGS84 Coordinates (Within India Bounds 6°–38°N, 68°–98°E):** 9,742 (98.26%)
- **Missing Coordinates:** 173 (left `null`, never fabricated)
- **Invalid / Out-of-Bounds Coordinates:** 0
- **Suspicious Coordinate Clusters (≥4 stations sharing 4-decimal coordinate):** 1
- **Missing Administrative Fields:** Zone: 706 · Division: 1,309 · State: 5,473
- **Shared Station Name Groups (informational):** 103

---

## 3. Trains Master Audit

- **Total Records / Unique Train Numbers:** 17,503 / 17,503 (0 duplicates)
- **Active 2026 Services:** 15,270 (**100%** have verified weekly operating days)
- **Historical / Archived Services:** 2,233
- **Invalid Train Numbers / Invalid Weekday Values:** 69 / 0
- **Circular Routes (Origin == Destination):** 5
- **Origin/Destination Codes Absent from Station Master:** 0

---

## 4. Timetables & Scheduled Stops Audit

- **Trains with Complete Routes (≥2 stops):** 17,503 (0 missing)
- **Total Scheduled Passenger Stops:** 337,927
- **Overnight / Midnight-Crossing Trains Verified:** 1,196
- **Non-Monotonic Sequence Errors:** 0
- **Invalid 24-Hour Time Format Errors:** 0
- **Consecutive Duplicate Stops:** 0
- **Invalid Halt Durations (<0 or >480 mins):** 31
- **Distance Inversions (Non-Null km):** 0
- **Stop Station Codes Absent from Station Master:** 0

---

## 5. Fares Audit

- **Total Fare Records:** 24,007
- **Negative Fares / Duplicate Fare Keys / Missing Classes:** 0 / 0 / 0
- **Official Live IRCTC Fares:** **0** (not claimed as official ticket prices)
- **Fare Type Distribution:** `APPROXIMATE_FARE`: 10 · `ESTIMATED_FARE`: 23,996 · `UNAVAILABLE`: 1

---

## 6. Source Priority Policy

1. Official Government of India / Ministry of Railways / PIB / IRCTC PRS identifiers
2. Wikidata CC0 (P5696/P625) verified WGS84 station coordinates
3. Publicly indexed 2026 national rail timetable catalog (eRail 2026)
4. Community-maintained open baseline (DataMeet Railways 2016–2017 archive)

---

## 7. Known Limitations

- 173 of 9915 stations (1.74%) do not yet have verified WGS84 coordinates and are left null rather than fabricated.
- 5473 stations (55.2%) lack a state value in upstream baseline sources; state values are not fabricated.
- 706 stations lack railway zone assignment and 1309 lack division assignment.
- 2233 historical 2016–2017 train records are preserved for archival completeness; 845 discontinued/reassigned legacy trains intentionally have empty 2026 operating days.
- 0 of 24007 fare records are official live IRCTC prices (10 are cross-verified approximate benchmarks and 23,996 are IRCA telescopic distance model estimates).
- 0 route stop references and 0 train origin/destination references point to minor operational or legacy codes absent from the primary station master.
