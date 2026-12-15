# RailGrid India Roadmap

This roadmap tracks verified engineering priorities. Items are completed only when independently verifiable data or tests exist.

## Completed (v2.1.x / Dataset `2026.12.15`)
- [x] Full empirical repository audit (`docs/audit/REPOSITORY_AUDIT.md`)
- [x] Standalone `datasets/` distribution with SHA-256 `manifest.json` (14 artifacts) and `data-sources.json`
- [x] Automated 19-check data & GeoJSON validation suite (`npm run validate:data`) + SHA-256 manifest verifier (`npm run verify:manifest`)
- [x] Station state & district enrichment via exact GeoJSON Point-in-Polygon (`9,801` state-mapped, `9,735` district-mapped) + Wikidata CC0 coordinate audit
- [x] Live December 15, 2026 61-hub schedule sync (`17,551` trains / `15,318` active) + independent verification audit (`GET /api/v1/verification`)
- [x] Versioned, rate-limited `/api/v1/*` REST API + OpenAPI 3.1.0 spec
- [x] Publish-ready `@railgrid-india/sdk` package + JS/TS/Python/cURL examples
- [x] Portable SQLite release artifact builder + GitHub Actions CI & Release workflows
- [x] Searchable 16-section in-app Developer Documentation + Schema.org Dataset SEO

## Short Term (Next Milestones)
- [ ] **Station Zone & Division Backfill:** Reduce missing `railway_zone_code` (706) and `railway_division_name` (1,309) counts via verified Indian Railways divisional gazetteers.
- [ ] **Missing Station Coordinates Backfill:** Resolve coordinates for the remaining 173 minor halt stations without verified WGS84 points using Wikidata/OSM cross-matching.
- [ ] **Public npm Publication:** Publish `@railgrid-india/sdk` from `packages/sdk/` once maintainer configures npm automation token.
- [ ] **GitHub Release Tag (`v2.1.1`):** Attach generated `railgrid-india.sqlite` and `checksums.txt` via `.github/workflows/release-datasets.yml`.

## Medium Term
- [ ] **Surveyed OpenStreetMap Railway Track Geometry Layer:** Ingest verified OSM `railway=rail` polylines as a distinct layer (explicitly separated from timetable-reconstructed network links, with ODbL attribution).
- [ ] **Scheduled Data Freshness Audits:** Monthly automated verification workflow opening a summary PR when upstream timetables or station codes change.
- [ ] **GTFS Evaluation:** Only publish GTFS if verified `calendar_dates` exceptions, agency `feed_info`, and reliable route shapes can be sourced without fabrication.
