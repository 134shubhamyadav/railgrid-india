# RailGrid India Roadmap

This roadmap tracks verified engineering priorities. Items are marked completed only when independently verifiable data, code, or tests exist in this repository.

## Completed (Dataset `2027.01.01` / RailGrid 2.0 Intelligence)
- [x] Full empirical repository audit (`docs/audit/REPOSITORY_AUDIT.md`)
- [x] Standalone `datasets/` distribution with SHA-256 `manifest.json` (19 artifacts) and `data-sources.json`
- [x] Automated 26-check data & GeoJSON validation suite (`npm run validate:data`) + SHA-256 manifest verifier (`npm run verify:manifest`)
- [x] Nationwide suburban/local/MEMU/DEMU/Passenger sync (`18,160` trains / `15,927` active / `2,233` historical / `339,472` scheduled stops / `708,100` passing nodes)
- [x] OpenStreetMap physical rail layer (`44,807` segments, ODbL 1.0) strictly separated from timetable-reconstructed links (`18,558` sections, CC BY 4.0)
- [x] Station state & district enrichment via exact GeoJSON Point-in-Polygon (`9,806` state-mapped, `9,768` district-mapped) + Wikidata CC0 coordinate audit
- [x] Versioned, rate-limited `/api/v1/*` REST API + OpenAPI 3.1.0 spec
- [x] **Change Intelligence API (`GET /api/v1/changes`):** Incremental change feed (`changelog-feed.json`) covering `696` verifiable events across suburban syncs, forensic repairs, official renamings, and audit logs
- [x] **Station Reconciliation Engine (`GET /api/v1/reconciliation`):** Proposal-only queue (`station-reconciliation.json`) auditing all `9,915` stations (`2,003` review items; `0` auto-overwrites)
- [x] **Physical vs Timetable Topology API (`GET /api/v1/topology`):** Separate ODbL track attribute coverage (gauge, electrification, usage) vs timetable junction degree analysis (`network-topology.json`)
- [x] **Historical Train & Station Explorer (`GET /api/v1/history`):** Paginated access to `2,233` retained historical trains plus verified code renamings
- [x] **Scheduled Station Activity Index:** Renamed visible station activity card/methodology wording to distinguish scheduled timetable movement from live platform occupancy
- [x] Publish-ready `@railgrid-india/sdk` package (incl. `getChanges`, `getReconciliation`, `getTopology`, `getHistory`) + JS/TS/Python/cURL examples
- [x] Portable SQLite release artifact builder + GitHub Actions CI & Release workflows
- [x] Searchable in-app Developer Documentation + Schema.org Dataset SEO

## Short Term (Next Milestones)
- [ ] **Station Zone & Division Backfill:** Verify and accept reviewed proposals from `GET /api/v1/reconciliation` to reduce missing `railway_zone_code` (704) and `railway_division_name` (1,050) counts against divisional gazetteers.
- [ ] **Missing Station Coordinates Backfill:** Resolve verified WGS84 coordinates for the remaining `139` minor halt stations flagged in `missing_coords` (plus manual review of `KTNA` `9.05 km` Wikidata offset).
- [ ] **Public npm Publication:** Publish `@railgrid-india/sdk` from `packages/sdk/` once maintainer configures npm automation token.
- [ ] **GitHub Release Tag (`v2.2.0`):** Attach generated `railgrid-india.sqlite` and `checksums.txt` via `.github/workflows/release-datasets.yml`.
- [ ] **MCP Ecosystem Integration:** Cross-link and keep tool schemas aligned with the companion `railways-mcp` server rather than duplicating MCP runtime code inside RailGrid.

## Medium Term
- [ ] **OSM Polygon Clipping & Track-to-Timetable Snapping:** Clip the 4-quadrant bounding-box OSM rail layer strictly to `india_states.geojson` and snap station nodes to physical junctions with explicit distance tolerances.
- [ ] **Scheduled Data Freshness Audits:** Monthly automated verification workflow generating a diff via `scripts/build_railgrid_intelligence.mjs` and opening a summary PR when upstream timetables or station codes change.
- [ ] **Verified Observed Fare Tier:** Keep rule-based IRCA estimates strictly separated from future officially observed fares, attaching source circular and effective date metadata.
- [ ] **GTFS Evaluation:** Only publish GTFS if verified `calendar_dates` exceptions, agency `feed_info`, and reliable route shapes can be sourced without fabrication.
