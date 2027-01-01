# Data Freshness & Update Cadence

RailGrid India is a **static snapshot dataset** hydrated at runtime—**not** a live IRCTC or NTES real-time database.

---

## Current Dataset Snapshot

| Layer | Snapshot Date | Freshness Classification | Verification Notes |
| --- | --- | --- | --- |
| **Active Trains & Timetables** (`15,927` active) | **2027-01-01** | Periodic snapshot (manual / scheduled sync) | `18,160` total trains (`15,927` active + `2,233` historical), `339,472` scheduled stops; effective-dated validity fields (`valid_until: null` unless officially discontinued) |
| **Historical Archived Trains** (`2,233` legacy) | **2016–2017** | Static archival baseline | Preserved for historical completeness; clearly flagged `HISTORICAL` |
| **Stations Master & WGS84 Coordinates** (`9,915`) | **2027-01-01** | Periodic enrichment + forensic repair | `9,912` India (`IN`) + `3` cross-border (`2` `BD`, `1` `NP`); `9,776` geocoded (98.6%), `139` null, `KTNA` flagged `OUTLIER_FLAGGED_WIKIDATA_9KM`; `9,806` state-mapped, `9,768` district-mapped |
| **Zones (18 incl. SCoR + KRCL) & Divisions (70)** | **2027-01-01** | Effective-dated ownership registry | `datasets/registries/station_ownership_registry.json` (`WAT` historical code normalized; `SCoR` & `JAT` included) |
| **OSM Track Segments** (`44,807` features) | **2027-01-01** | 4-quadrant bbox Overpass extract (ODbL-1.0) | `45,354` raw → `547` zero-length removed → `44,807` kept; **not polygon-clipped**; parallel tracks sharing `osm_id` preserved |
| **India Administrative Boundaries** (36 States / 737 Districts) | **Static post-2019** | Static indicative WGS84 GeoJSON | Structurally & bounds validated; visual administrative context + PIP derivation |
| **Train Fares & Booking-Window Forecasts** (`24,007`) | **2027-01-01** | Algorithmic estimate (NOT live IRCTC) | `0` official live IRCTC prices; modeled from IRCA telescopic rules, 60-day ARP, Flexi-Fare & Tatkal caps |
| **Live Train Tracker** | **Real-time IST clock** | Schedule interpolation + optional browser GPS | Does not reflect live NTES delays unless user configures an optional external API key in `.env` |

---

## How Freshness Is Maintained

1. **Incremental Sync:** Run `npm run sync:latest` (`scripts/refresh_december_2026_live.mjs`) to check major hubs for newly launched services and update `data/processed/`.
2. **Automated Validation Gate:** Run `npm run validate:data` (`scripts/data-validation/validate_datasets.mjs`) — releases are blocked if any hard integrity check fails.
3. **Manifest & Checksum Regeneration:** Run `npm run build:datasets` to regenerate `datasets/` CSV/JSON/GeoJSON exports and SHA-256 checksums in `datasets/manifest.json`.
4. **Always Verify Before Travel:** Confirm live train running status on [NTES](https://enquiry.indianrail.gov.in/) and exact berth availability/ticket fares on [IRCTC](https://www.irctc.co.in/).
