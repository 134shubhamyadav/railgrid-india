# RailGrid India — Repository Audit

> **Historical Baseline Notice (`2026-12-04`):** This document records the pre-remediation repository snapshot from December 4, 2026. Current verified dataset metrics (`2027.01.01`, `26/26` validation gates) live in [`data/processed/quality_report.json`](../../data/processed/quality_report.json), [`src/data/generated_metrics.json`](../../src/data/generated_metrics.json), and [`datasets/quality-reports/forensic-repair-log-2026-12-31.json`](../../datasets/quality-reports/forensic-repair-log-2026-12-31.json).

**Audit Date:** 2026-12-04  
**Repository:** `https://github.com/134shubhamyadav/railgrid-india`  
**Live Deployment:** `https://railgridindia.vercel.app/`  
**Methodology:** Direct filesystem inspection, static code analysis, and empirical row-level computation over `data/processed/*` (zero assumed counts).

---

## 1. Current Architecture

- **Frontend (`src/`):** React 19 + TypeScript + Tailwind CSS v4 + Vite 8 SPA with Leaflet interactive mapping (`IndiaRailCanvasMap`, `JourneyRouteLeafletMap`), station/city autocomplete (`StationAutocompleteInput`), Home hub (`HomeHubView`), Journey Planner (`JourneyPlannerView`), Trains & Fares (`TrainsRoutesView`, `FareForecastPanel`), Live Tracker (`LiveTrackerView`), Stations Atlas (`StationsExplorerView`), Network & Provenance (`OverviewInventoryView`), Quality Audit (`QualityAuditView`), and Schema/Exports (`SchemaExportsView`).
- **Backend (`server.ts`, `server/services/`):** Single-file Express 4 REST API (`server.ts`, ~2,960 LOC) backed by compressed `.json.gz` datasets in `data/processed/`.
  - **Local / Node server mode:** Hydrates 5 normalized B-tree indexed tables into Node 22 native `node:sqlite` (`sqliteRailStore.ts` — 407,668 rows, 6 indexes).
  - **Vercel serverless mode (`api/index.ts` + `vercel.json`):** Runs read-only (`VERCEL=1`), skips eager loading of heavy secondary passing-node files (`route_traversal.json.gz`, `skipped_stations.json.gz`) and duplicate SQLite hydration to maintain ~535 MB RSS under Vercel's 1024 MB Hobby limit.
- **Data Pipeline (`scripts/`):** 14 ESM scripts covering ETL, 2026 catalog harvesting, operating-day enrichment, Wikidata coordinate patching, corridor passing-station inference, India district GeoJSON generation, and December 2026 incremental syncing (`refresh_december_2026_live.mjs`).

---

## 2. Empirical Dataset Inventory (Calculated from Disk)

| File (`data/processed/`) | Size (Bytes) | Entity / Scope | Verified Count |
| --- | ---: | --- | --- |
| `stations.json` | 6,089,339 | Stations Master | **9,915** rows (**9,915** unique codes, **0** duplicates) |
| `trains.json.gz` | 1,015,019 | Trains Catalog | **17,503** rows (**17,503** unique numbers, **0** duplicates) |
| `routes.json.gz` | 4,279,162 | Scheduled Passenger Stops | **337,927** stops across **17,503** trains (**0** trains with `<2` stops) |
| `route_traversal.json.gz` | 16,087,256 | Full Traversal (Stops + Passing) | **17,503** trains (**10,487** corridors with inferred passing nodes) |
| `skipped_stations.json.gz` | 8,224,323 | Passing-Through Corridor Index | **699,345** inferred passing-through station records |
| `train_fares.json.gz` | 906,642 | Fare Records | **24,007** records (**10** approximate, **23,996** IRCA estimated, **1** unavailable, **0** official live IRCTC) |
| `sections.json.gz` | 382,906 | Timetable-Derived Network Links | **18,316** undirected links (**36,632** directed edges; NOT physical track centerlines) |
| `india_states.geojson` | 479,622 | States & UTs Polygons (WGS84) | **36** features (28 States + 8 UTs) |
| `india_districts.geojson.gz` | 502,779 | District Polygons (WGS84) | **737** features |
| `quality_report.json` | 5,847 | Automated Pipeline Metrics | Generated `2026-12-04T12:00:00.000Z` |
| `correction_log.json` | 274,176 | Forensic Correction Ledger | Preserved audit corrections |
| `forensic_audit_report.json` | 6,958 | Zero-Tolerance Integrity Audit | Zero blank routes / zero coordinate anomalies |
| `suburban_ingestion_report.json` | 17,255 | Suburban Separation Report | `LOCAL_SUBURBAN` vs `REGULAR` / `SPECIAL` |
| `notice_verification_report.json` | 25,947 | Official Notice Scanner Cache | Allowlisted PIB / zonal checks |

### Verified Field Completeness Gaps (Honest Baseline)

- **Stations (`9,915` total):**
  - Geocoded WGS84 coordinates: **9,742 / 9,915 (98.26%)** — all 9,742 fall within India's bounding box (`6°–38°N, 68°–98°E`); **173** lack coordinates.
  - Missing `railway_zone_code`: **706** (7.12%).
  - Missing `railway_division_name`: **1,309** (13.20%).
  - Missing `state`: **5,473** (55.20%) — primarily minor halts from legacy baseline records; **must not be fabricated**.
- **Trains (`17,503` total):**
  - Active 2026 services: **15,270** (**100%** have weekly operating days).
  - Archived / historical 2016–2017 records: **2,233** (**1,388** have verified days; **845** discontinued/reassigned without active 2026 operating days).
- **Fares (`24,007` total):**
  - Zero negative fares. **0** records are official live IRCTC prices (`10` cross-verified approximate benchmarks, `23,996` IRCA telescopic distance model estimates, `1` excluded/unavailable).

---

## 3. Data-Source Inventory (Observed in Records)

| `source_id` | Classification | Station Rows | Train Rows | Licensing / Redistribution Notes |
| --- | --- | ---: | ---: | --- |
| `SRC_DATAMEET_RAILWAYS` | Community-maintained open baseline | 8,990 | 2,231 | DataMeet Open Data (CC BY-SA / community baseline; requires attribution) |
| `SRC_ERAIL_LIVE_2026` | Publicly indexed web timetable reference | 887 | 15,268 | Third-party public rail index; redistribution terms unclear — flagged for review in `LICENSE_AND_DATA_USAGE.md` |
| `SRC_SUBURBAN_TIMETABLES` | Public suburban schedule reference | 27 | 2 | Public suburban reference timetables |
| `SRC_IRCTC_PRS` | Official station code reference | 10 | 0 | Public official station renaming/terminal codes (factual identifiers) |
| `SRC_PIB_RAILWAYS` | Official Government press release | 1 | 2 | Press Information Bureau Government of India announcements |
| Wikidata (`P5696`/`P625`) | Open knowledge base (CC0) | +69 coords | 0 | CC0 1.0 Public Domain coordinate enrichment |
| India Admin GeoJSON | Open administrative boundaries | 36 states, 737 districts | — | Public administrative boundary polygons; verify attribution per upstream source |

---

## 4. Technical Debt & Gaps Identified

1. **No Standalone Open-Data Distribution (`datasets/`):** Developers previously had to inspect `data/processed/` internals or boot Express to consume CSV/JSON/GeoJSON exports. No `datasets/manifest.json` with SHA-256 checksums or `datasets/data-sources.json` existed.
2. **No Independent Automated Validation Suite (`scripts/data-validation/`):** Validation was embedded inside ad-hoc ingestion scripts rather than an independent, CI-runnable audit producing machine-readable + Markdown quality reports.
3. **No Versioned REST API (`/api/v1/*`) or OpenAPI Spec:** Existing routes sit under unversioned `/api/*` with inconsistent error formats, no rate limiting, no `docs/openapi.yaml`, no SDK package, and no runnable multi-language examples (`javascript`, `typescript`, `python`, `curl`).
4. **Missing Developer Documentation Hub & SEO Files:** No searchable in-app documentation view, no `public/robots.txt`, no `public/sitemap.xml`, and no Schema.org `Dataset` / `WebApplication` JSON-LD.
5. **Missing Open-Source Governance & CI/CD:** No `.github/workflows/`, no `.github/ISSUE_TEMPLATE/`, no `PULL_REQUEST_TEMPLATE.md`, and missing `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `CHANGELOG.md`, `ROADMAP.md`, `docs/LICENSE_AND_DATA_USAGE.md`, `docs/DATA_PROVENANCE.md`, and `docs/DATA_FRESHNESS.md`.
6. **No Automated Test Suite:** `package.json` had `lint` and `build`, but no `npm test` covering API v1 responses, validation, SDK behavior, or security headers.

---

## 5. Security Audit Summary (Pre-Remediation)

- **Clean areas verified:** Zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero `eval`/`new Function`, zero shell command execution from user input, zero hardcoded API keys or credentials, strictly parameterized SQLite queries (`db.prepare`), path-confinement checks on file writes, allowlisted hosts in `noticeVerificationService.ts`, and read-only Vercel serverless safety.
- **Improvements to implement:**
  - Add sliding-window rate limiting on `/api/v1/*` with standard `X-RateLimit-*` headers.
  - Add security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Permitted-Cross-Domain-Policies: none`).
  - Add strict input validation and consistent JSON error envelopes on `/api/v1/*`.
  - Document legal/licensing boundaries explicitly in `docs/LICENSE_AND_DATA_USAGE.md` and `SECURITY.md`.

---

## 6. Prioritized Implementation Plan

1. **Automated Data Validation Framework (`scripts/data-validation/`)** + real generated `datasets/quality-reports/*` and `docs/data-quality/QUALITY_REPORT.md`.
2. **Open-Data Distribution (`datasets/`)** with `manifest.json` (SHA-256 checksums), `data-sources.json`, clean standalone CSV/JSON/GeoJSON exports, SQLite release generator, and `docs/DATA_PROVENANCE.md`, `docs/DATA_FRESHNESS.md`, `docs/LICENSE_AND_DATA_USAGE.md`.
3. **Versioned REST API (`/api/v1/*`) + Security/Rate-Limit Middleware + `docs/openapi.yaml` + `examples/` + `@railgrid-india/sdk`**.
4. **Searchable In-App Documentation View (`DeveloperDocsView.tsx`) + SEO (`index.html` JSON-LD, `public/robots.txt`, `public/sitemap.xml`)**.
5. **GitHub Community Governance, Issue/PR Templates, GitHub Actions CI/CD Workflows, Release Process & Redesigned `README.md`**.
6. **Automated Test Suite (`tests/`), Build, Lint & Live Verification**.
