# RailGrid India Roadmap

This roadmap tracks verified engineering priorities. Items are completed only when independently verifiable data or tests exist.

## Completed (v2.1.0 / Dataset `2026.12.04`)
- [x] Full empirical repository audit (`docs/audit/REPOSITORY_AUDIT.md`)
- [x] Standalone `datasets/` distribution with SHA-256 `manifest.json` and `data-sources.json`
- [x] Independent 12-check automated data validation suite (`npm run validate:data`)
- [x] Versioned, rate-limited `/api/v1/*` REST API + OpenAPI 3.1.0 spec
- [x] Publish-ready `@railgrid-india/sdk` package + JS/TS/Python/cURL examples
- [x] Portable SQLite release artifact builder + GitHub Actions CI & Release workflows
- [x] Searchable 16-section in-app Developer Documentation + Schema.org Dataset SEO

## Short Term (Next Milestones)
- [ ] **Station State & Division Backfill:** Reduce missing `state` (5,473) and `railway_division_name` (1,309) counts via point-in-polygon spatial join against `india_states.geojson` and verified Indian Railways division gazetteers, flagged with explicit derivation provenance.
- [ ] **Missing Station Coordinates Backfill:** Resolve coordinates for the remaining 173 stations without verified WGS84 points using Wikidata/OSM cross-matching.
- [ ] **Public npm Publication:** Publish `@railgrid-india/sdk` from `packages/sdk/` once maintainer configures npm automation token.
- [ ] **GitHub Release Tag (`v2.1.0`):** Attach generated `railgrid-india.sqlite` and `checksums.txt` via `.github/workflows/release-datasets.yml`.

## Medium Term
- [ ] **Surveyed OpenStreetMap Railway Track Geometry Layer:** Ingest verified OSM `railway=rail` polylines as a distinct layer (explicitly separated from timetable-reconstructed network links, with ODbL attribution).
- [ ] **Scheduled Data Freshness Audits:** Monthly automated verification workflow opening a summary PR when upstream timetables or station codes change.
- [ ] **GTFS Evaluation:** Only publish GTFS if verified `calendar_dates` exceptions, agency `feed_info`, and reliable route shapes can be sourced without fabrication.
