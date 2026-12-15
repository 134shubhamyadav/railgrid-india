# Changelog

All notable changes to **RailGrid India** are documented in this file.
Software versions follow [Semantic Versioning](https://semver.org/); dataset snapshots use date versions (`YYYY.MM.DD`).

## [2.1.1] — Dataset Snapshot `2026.12.15` (2026-12-15)

### Updated & Verified
- **Live 61-Hub December 15 Schedule Sync:** Scanned 61 major Indian Railways hubs (`6,765` live active trains observed on `2026-12-15`), refreshed `6,705` existing trains (`34` operating-day fixes, `114` departure/arrival updates, `3,333` coach class composition refreshes), and hydrated `45` newly launched December 2026 trains (`17,551` total / `15,318` active trains; `338,070` scheduled stops).
- **Full Corridor Graph & Passing-Station Rebuild:** Rebuilt `sections.json.gz` (`18,423` undirected links; `18,288` geocoded GeoJSON features), recomputed `scheduled_train_count` across all `9,915` stations, and regenerated `699,840` corridor-inferred passing nodes across `10,511` trains (`route_traversal.json.gz` & `skipped_stations.json.gz`).
- **Independent Verification (`2026-12-15`):** Re-audited Wikidata CC0 coordinates (`230` matched, `97.39%` ≤1 km, `0 m` median offset), GeoJSON PIP boundaries (`9,736` checked, `97.21%` agreement), `25/25` hubs (`4,795` live trains, `100%` run-days parity), and `118/118` stratified routes across `18` zones (`3` drifted routes repaired live: `12178`, `09639`, `12989`).
- **Integrity Verification:** `19/19` automated internal consistency & GeoJSON gates passed and `14/14` manifest SHA-256 checksums verified.

## [2.1.0] — Dataset Snapshot `2026.12.04` (2026-12-04)

### Added
- **Standalone Open-Data Distribution (`datasets/`):** Direct CSV, JSON, and gzipped GeoJSON artifacts for stations, trains, running days, 19 zones, 68 divisions, and 18,181 timetable-reconstructed network links, indexed in `datasets/manifest.json` with SHA-256 digests.
- **Independent Data Validation Suite (`scripts/data-validation/validate_datasets.mjs`):** 12 automated empirical checks generating `datasets/quality-reports/*.json` and `docs/data-quality/QUALITY_REPORT.md` (12/12 passing).
- **Versioned Open-Data REST API (`/api/v1/*`):** Read-only paginated & filterable endpoints for stations, trains, routes, zones, divisions, manifest, quality report, data sources, OpenAPI YAML, and allowlisted dataset downloads with sliding-window rate limiting and baseline HTTP security headers.
- **OpenAPI 3.1.0 Spec (`docs/openapi.yaml`)** and runnable code examples in JavaScript, TypeScript, Python, and cURL (`examples/`).
- **TypeScript & JavaScript SDK (`packages/sdk/`):** Publish-ready zero-dependency `@railgrid-india/sdk` client with unit tests.
- **Portable SQLite Release Builder (`npm run build:release-artifacts`):** Generates `dist-releases/railgrid-india.sqlite` (5 indexed tables) and `checksums.txt`.
- **In-App Searchable Developer Documentation (`DeveloperDocsView.tsx`):** 16-section documentation portal with live API v1 explorer and one-click artifact downloads.
- **Governance, CI/CD & SEO:** GitHub Actions CI & dataset release workflows, 7 structured issue templates, PR template, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `ROADMAP.md`, `docs/DATA_PROVENANCE.md`, `docs/DATA_FRESHNESS.md`, `docs/LICENSE_AND_DATA_USAGE.md`, `docs/RELEASE_PROCESS.md`, `public/robots.txt`, `public/sitemap.xml`, and Schema.org `WebApplication` + `Dataset` JSON-LD.

## [2.0.0] — 2026-12-04

### Added
- Native Vercel serverless deployment (`api/index.ts`, `vercel.json`) with read-only filesystem guards (`IS_SERVERLESS`) and compact serverless memory footprint.
- Live December 2026 schedule refresh (15,270 active 2026 trains, 9,915 stations, 337,927 stops, 24,007 fare records, 36 States/UTs, 737 Districts).
- Redesigned user-first journey planner UI (`HomeHubView.tsx`, `StationAutocompleteInput.tsx`) and developer attribution footer.
