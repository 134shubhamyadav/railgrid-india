# Data Freshness & Update Cadence

RailGrid India is a **static snapshot dataset** hydrated at runtime—**not** a live IRCTC or NTES real-time database.

---

## Current Dataset Snapshot

| Layer | Snapshot Date | Freshness Classification | Verification Notes |
| --- | --- | --- | --- |
| **Active 2026 Trains & Timetables** (`15,318` active) | **2026-12-15** | Periodic snapshot (manual / scheduled sync) | Live 61-hub sync + 118-route audit on 2026-12-15; includes late-2026 Vande Bharat Sleeper, Amrit Bharat & December specials |
| **Historical Archived Trains** (`2,233` legacy) | **2016–2017** | Static archival baseline | Preserved for historical completeness; clearly flagged non-active |
| **Stations Master & WGS84 Coordinates** (`9,915`) | **2026-12-15** | Periodic enrichment | 9,742 geocoded (98.26%), 9,801 state-mapped (98.85%), 9,735 district-mapped via Wikidata CC0 & GeoJSON PIP; 173 remain unmapped |
| **Zones (18 + KRCL) & Divisions (68)** | **2026-12-15** | Verified official reference | Ministry of Railways organizational baseline |
| **India Administrative Boundaries** (36 States / 737 Districts) | **2026-12-15** | Static indicative WGS84 GeoJSON | Structurally & bounds validated; visual administrative context + PIP derivation |
| **Train Fares & Booking-Window Forecasts** | **2026-12-15** | Algorithmic estimate (NOT live IRCTC) | 0 official live IRCTC prices; modeled from IRCA telescopic rules, 60-day ARP, Flexi-Fare & Tatkal caps |
| **Live Train Tracker** | **Real-time IST clock** | Schedule interpolation + optional browser GPS | Does not reflect live NTES delays unless user configures an optional external API key in `.env` |

---

## How Freshness Is Maintained

1. **Incremental Sync:** Run `npm run sync:latest` (`scripts/refresh_december_2026_live.mjs`) to check major hubs for newly launched services and update `data/processed/`.
2. **Automated Validation Gate:** Run `npm run validate:data` (`scripts/data-validation/validate_datasets.mjs`) — releases are blocked if any hard integrity check fails.
3. **Manifest & Checksum Regeneration:** Run `npm run build:datasets` to regenerate `datasets/` CSV/JSON/GeoJSON exports and SHA-256 checksums in `datasets/manifest.json`.
4. **Always Verify Before Travel:** Confirm live train running status on [NTES](https://enquiry.indianrail.gov.in/) and exact berth availability/ticket fares on [IRCTC](https://www.irctc.co.in/).
