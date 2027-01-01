# Data Provenance Policy

RailGrid India records explicit source provenance on every entity (`source_id`, `verification_status`, and timestamp) and distinguishes official government identifiers from community archives, public web indices, calculated graph edges, and estimated fare models.

Machine-readable registry: [`datasets/data-sources.json`](../datasets/data-sources.json)

---

## Source Classification Taxonomy

| Classification | Meaning in RailGrid India | Examples |
| --- | --- | --- |
| **Official source** | Published directly by Ministry of Railways, Indian Railways zones, PIB, or IRCTC PRS notices | 18 Zones (incl. `SCoR`) + `KRCL` roster, 70 Operational Divisions, effective-dated ownership & alias registries, renamed station codes |
| **Community-maintained source** | Open datasets maintained by civic/open-data communities | DataMeet Indian Railways archive (`github.com/datameet/railways`), Wikidata `P5696`/`P625` CC0 coordinates |
| **OpenStreetMap-derived source** | Geospatial boundaries and rail ways derived from open cartographic datasets (ODbL-1.0) | India 36 States/UTs & 737 Districts (static post-2019 snapshot), `44,807` non-zero-length bbox OSM track segments (not polygon-clipped) |
| **Third-party API** | Optional runtime BYO live running-status provider configured via `.env` | Not bundled in repository; user-supplied credentials only |
| **Scraped data** | Publicly indexed web timetable records collected without bypassing login or anti-bot gates | Public 2026 timetable catalog (`SRC_ERAIL_LIVE_2026`) — flagged clearly for redistribution review |
| **Calculated data** | Deterministic outputs derived programmatically from upstream timetables | `18,558` undirected sections (`18,471` GeoJSON links), `708,100` corridor-inferred passing nodes |
| **Estimated data** | Algorithmic forecasts / tariff formulas — **never presented as official live prices** | `24,007` fare records (`0` live IRCTC), IRCA telescopic formulas, 60-day ARP / Flexi-Fare / Tatkal forecast |

---

## Source Priority & Conflict Resolution Policy

When multiple sources contain conflicting fields for the same station or train, RailGrid India resolves conflicts using explicit source authority rather than majority voting:

1. **Official Government / Ministry of Railways / PIB / IRCTC PRS identifiers** (highest authority for zone rosters, division hierarchy, official station code renamings, and inaugural service announcements).
2. **Wikidata CC0 (`P5696` → `P625`) & India WGS84 Bounding-Box Cross-Checks** (for verifying missing station coordinates within `6°–38°N, 68°–98°E`).
3. **2026 Live Public Timetable Index (`SRC_ERAIL_LIVE_2026`)** (for active 2026 train operating days, stops, and reassigned train numbers — explicitly separating discontinued 2016–17 services into historical status).
4. **Community Baseline Archive (`SRC_DATAMEET_RAILWAYS`)** (preserved for historical 2016–17 coverage and foundational station master coordinates).

No missing attribute (such as `139` null station coordinates, `704` unmapped zone codes, `1,051` unmapped divisions, `109` missing states, or `0` official live IRCTC fares) is fabricated. Original raw values are preserved in `raw_state`, `raw_station_name`, `raw_division_name`, `raw_station_type`, `raw_train_name`, and `previous_zone_code`.
