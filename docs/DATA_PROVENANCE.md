# Data Provenance Policy

RailGrid India records explicit source provenance on every entity (`source_id`, `verification_status`, and timestamp) and distinguishes official government identifiers from community archives, public web indices, calculated graph edges, and estimated fare models.

Machine-readable registry: [`datasets/data-sources.json`](../datasets/data-sources.json)

---

## Source Classification Taxonomy

| Classification | Meaning in RailGrid India | Examples |
| --- | --- | --- |
| **Official source** | Published directly by Ministry of Railways, Indian Railways zones, PIB, or IRCTC PRS notices | 18 Zones + KRCL roster, 68 Divisions, renamed station codes (2018–2026), PIB train launch notices |
| **Community-maintained source** | Open datasets maintained by civic/open-data communities | DataMeet Indian Railways archive (`github.com/datameet/railways`), Wikidata `P5696`/`P625` CC0 coordinates |
| **OpenStreetMap-derived source** | Geospatial boundaries derived from open cartographic datasets | India 36 States & UTs and 737 Districts administrative polygons |
| **Third-party API** | Optional runtime BYO live running-status provider configured via `.env` | Not bundled in repository; user-supplied credentials only |
| **Scraped data** | Publicly indexed web timetable records collected without bypassing login or anti-bot gates | Public 2026 timetable catalog (`SRC_ERAIL_LIVE_2026`) — flagged clearly for redistribution review |
| **Calculated data** | Deterministic outputs derived programmatically from upstream timetables | 18,316 timetable connectivity links, 699,345 corridor-inferred passing stations |
| **Estimated data** | Algorithmic forecasts / tariff formulas — **never presented as official live prices** | IRCA telescopic fare estimates, 60-day ARP / Flexi-Fare / Tatkal forecast, modeled confirmation odds |

---

## Source Priority & Conflict Resolution Policy

When multiple sources contain conflicting fields for the same station or train, RailGrid India resolves conflicts using explicit source authority rather than majority voting:

1. **Official Government / Ministry of Railways / PIB / IRCTC PRS identifiers** (highest authority for zone rosters, division hierarchy, official station code renamings, and inaugural service announcements).
2. **Wikidata CC0 (`P5696` → `P625`) & India WGS84 Bounding-Box Cross-Checks** (for verifying missing station coordinates within `6°–38°N, 68°–98°E`).
3. **2026 Live Public Timetable Index (`SRC_ERAIL_LIVE_2026`)** (for active 2026 train operating days, stops, and reassigned train numbers — explicitly separating discontinued 2016–17 services into historical status).
4. **Community Baseline Archive (`SRC_DATAMEET_RAILWAYS`)** (preserved for historical 2016–17 coverage and foundational station master coordinates).

No missing attribute (such as unmapped coordinates on 173 stations, missing state on 5,473 minor halts, or missing official live fares) is fabricated.
