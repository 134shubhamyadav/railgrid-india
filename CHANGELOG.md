# Changelog

All notable changes to **RailGrid India** are documented in this file.
Software versions follow [Semantic Versioning](https://semver.org/); dataset snapshots use date versions (`YYYY.MM.DD`).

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
