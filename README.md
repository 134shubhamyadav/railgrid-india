# RailGrid India

**Open-source Indian Railways dataset platform, versioned REST API v1, interactive geospatial station atlas, and 2026 timetable journey planner.**

[![License: MIT](https://img.shields.io/badge/Code%20License-MIT-blue.svg)](LICENSE)
[![Node.js 22.x](https://img.shields.io/badge/Node.js-22.x-339933.svg)](package.json)
[![Dataset Snapshot](https://img.shields.io/badge/Dataset-2026.12.04-0f172a.svg)](datasets/manifest.json)
[![Internal Validation](https://img.shields.io/badge/Internal%20Checks-19%2F19%20Passed-15803d.svg)](docs/data-quality/QUALITY_REPORT.md)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-0369a1.svg)](docs/openapi.yaml)

**Live Platform:** https://railgridindia.vercel.app/ · **REST API v1:** https://railgridindia.vercel.app/api/v1 · **Dataset Manifest:** [`datasets/manifest.json`](datasets/manifest.json)

---

## 1. Project Overview

**RailGrid India** is an open-source Indian Railways dataset platform and web application. It brings together normalized station records, WGS84 station coordinates, 2026 active and historical train rosters, ordered stop timetables, weekly running days, railway zones and divisions, administrative map boundaries, and a versioned read-only REST API (`/api/v1/*`) so developers, researchers, students, and civic-tech builders can use Indian Railways data without scraping fragmented sources or installing a full application stack.

> **Disclaimer:** RailGrid India is an independent open-source project and is **not affiliated with Indian Railways, CRIS, or IRCTC**.

---

## 2. Why RailGrid India Exists

While building railway software in India, updated, structured, and cross-verified Indian Railways datasets (stations, coordinates, zones, divisions, active timetables, and weekly operating days) were scattered across outdated repositories, unindexed web pages, and incompatible formats. RailGrid India was created by **Shubham Yadav (Mumbai, India)** to unify these records in one transparent, reproducible, and independently verifiable place—where every dataset count is empirically computed, every missing field stays honestly `null`, and every file ships with SHA-256 checksums.

---

## 3. Key Capabilities

- **Standalone Open-Data Distribution (`datasets/`):** Download CSV, JSON, and gzipped GeoJSON files directly without installing the web app, indexed via [`datasets/manifest.json`](datasets/manifest.json) with SHA-256 verification digests.
- **Versioned Open-Data REST API (`/api/v1/*`):** Read-only paginated and filterable endpoints for stations, trains, stop-by-stop routes, direct point-to-point connections, zones, divisions, manifest, quality reports, OpenAPI 3.1 spec, and allowlisted dataset downloads.
- **TypeScript & JavaScript SDK (`packages/sdk/`):** Zero-dependency `@railgrid-india/sdk` client plus runnable JavaScript, TypeScript, Python, and cURL examples (`examples/`).
- **Portable SQLite Release Builder:** Generate a single 5-table B-tree indexed `railgrid-india.sqlite` database and `checksums.txt` locally with `npm run build:release-artifacts`.
- **Interactive Web Platform:** Journey planner with direct & transfer routing, interactive Leaflet station atlas (36 States/UTs & 737 Districts), 2026 timetable explorer, IST schedule-based live tracker, informational 60-day & Tatkal fare estimator, and a searchable 16-section **Developer Docs** portal.
- **Automated Internal Consistency & GeoJSON Auditing:** 19-check validation suite (`npm run validate:data`) + SHA-256 manifest verifier (`npm run verify:manifest`) producing machine-readable JSON and Markdown reports.

---

## 4. Computed Dataset Statistics (Snapshot `2026.12.04`)

All counts below are computed directly from disk by [`scripts/data-validation/validate_datasets.mjs`](scripts/data-validation/validate_datasets.mjs). **Note:** *Coverage* (populated fields) and *internal consistency validation* do **not** constitute independent live NTES verification of every schedule.

| Metric | Computed Count | Notes |
| --- | ---: | --- |
| **Total Stations** | **9,915** | `0` duplicate station codes |
| **Geocoded Stations (WGS84)** | **9,738** (`98.21%`) | Individual station points within India bounds (`6°–38°N, 68°–98°E`); `177` honestly `null` (incl. 4 nulled upstream centroid collisions) |
| **Total Trains** | **17,503** | `0` duplicate train numbers; `100%` have ≥2 scheduled stops |
| **Active 2026 Trains** | **15,270** | `100%` have strict 5-digit numbers and populated operating-day arrays (coverage metric, not live NTES audit) |
| **Historical Archived Trains** | **2,233** | Retained transparently (includes `69` legacy slip-coach identifiers) |
| **Scheduled Passenger Stops** | **337,927** | `0` negative halts; `28` untimed intermediate stops across 4 trains left honestly `null` |
| **Railway Zones / Divisions** | **18 IR Zones + KRCL (19) / 68** | 18 official Indian Railways zones plus Konkan Railway Corporation Ltd (KRCL) PSU |
| **Timetable Network Links** | **18,173** (geocoded) | Explicitly flagged `physical_track_verified: false` (validated GeoJSON) |
| **Admin Map Boundaries** | **36** States/UTs · **737** Districts | Indicative cartographic GeoJSON polygons (structurally & bounds validated) |
| **Informational Fare Records** | **24,007** | `100%` carry explicit `fare_type` + `source_id`; `23,996` IRCA estimated, `10` approximate, `1` unavailable, **`0` live IRCTC** |
| **Internal Consistency Checks** | **19 / 19 PASSED** | Schema, key, bounds, provenance & GeoJSON gates ([`QUALITY_REPORT.md`](docs/data-quality/QUALITY_REPORT.md)) |

---

## 5. Dataset Catalog

Browse full schema details in [`datasets/README.md`](datasets/README.md) or fetch the machine-readable manifest at [`datasets/manifest.json`](datasets/manifest.json):

| Artifact ID | File Path | Format | Records | Direct API Download |
| --- | --- | --- | ---: | --- |
| `stations_csv` | `datasets/stations/stations.csv` | CSV | 9,915 | `/api/v1/datasets/stations_csv` |
| `stations_json` | `data/processed/stations.json` | JSON | 9,915 | `/api/v1/datasets/stations_json` |
| `trains_csv` | `datasets/trains/trains.csv` | CSV | 17,503 | `/api/v1/datasets/trains_csv` |
| `trains_json_gz` | `data/processed/trains.json.gz` | JSON (gzip) | 17,503 | `/api/v1/datasets/trains_json_gz` |
| `running_days_json` | `datasets/running-days/train-running-days.json` | JSON | 17,503 | `/api/v1/datasets/running_days_json` |
| `train_routes_json_gz` | `data/processed/routes.json.gz` | JSON (gzip) | 337,927 | `/api/v1/datasets/train_routes_json_gz` |
| `railway_zones_json` | `datasets/railway-zones/railway-zones.json` | JSON | 19 | `/api/v1/datasets/railway_zones_json` |
| `railway_divisions_json` | `datasets/railway-divisions/railway-divisions.json` | JSON | 68 | `/api/v1/datasets/railway_divisions_json` |
| `network_links_geojson_gz` | `datasets/railway-tracks/railway-network-links.geojson.gz` | GeoJSON (gzip) | 18,173 | `/api/v1/datasets/network_links_geojson_gz` |
| `train_fares_json_gz` | `data/processed/train_fares.json.gz` | JSON (gzip) | 24,007 | `/api/v1/datasets/train_fares_json_gz` |
| `india_states_geojson` | `data/processed/india_states.geojson` | GeoJSON | 36 | `/api/v1/datasets/india_states_geojson` |
| `india_districts_geojson_gz` | `data/processed/india_districts.geojson.gz` | GeoJSON (gzip) | 737 | `/api/v1/datasets/india_districts_geojson_gz` |

> **GTFS Note:** RailGrid India does **not** publish a fake GTFS feed because upstream public schedules lack verified `calendar_dates` exceptions, official agency `feed_info`, and surveyed track shapes.

---

## 6. Live Application & Interface Preview

Explore the live deployed platform at **https://railgridindia.vercel.app/**:

- **Home & Journey Planner:** Station autocomplete (`CSMT`, `NDLS`, `PUNE`, `HWH`), direct + transfer search, and interactive corridor map.
- **Stations & India Atlas:** 9,738 geocoded stations rendered over 36 State/UT and 737 District boundaries.
- **Trains, Timetables & Fare Forecast:** Stop-by-stop schedule inspection, weekly run days, and transparent IRCA/Tatkal fare breakdowns.
- **Developer Docs (In-App):** 16 searchable documentation sections, live `/api/v1/*` endpoint explorer, and one-click dataset downloads.

---

## 7. Architecture

```text
railgrid-india/
├── api/index.ts                       # Vercel serverless Express entry point
├── server.ts                          # Express server + legacy /api/* + mounts /api/v1/*
├── server/
│   ├── routes/apiV1Router.ts          # Versioned, rate-limited open-data REST API v1
│   └── services/                      # SQLite index store, fare estimator, notice verifier
├── src/                               # React 19 + TypeScript + Tailwind CSS + Leaflet SPA
│   └── components/DeveloperDocsView.tsx
├── datasets/                          # Standalone CSV/JSON/GeoJSON + manifest.json + quality reports
├── data/processed/                    # Gzipped canonical JSON & GeoJSON runtime datasets
├── packages/sdk/                      # Publish-ready @railgrid-india/sdk TypeScript client
├── examples/                          # Runnable JavaScript, TypeScript, Python & cURL examples
├── scripts/
│   ├── data-validation/validate_datasets.mjs
│   └── build_open_data_distribution.mjs
├── tests/                             # Automated API v1 & security tests (node:test)
└── docs/                              # Audit, OpenAPI 3.1, Provenance, Freshness, Licensing, Release Process
```

On dedicated Node.js hosts, `server.ts` hydrates an in-process SQLite 3 relational index (`node:sqlite`). On Vercel serverless functions (`IS_SERVERLESS=true`), it switches cleanly to read-only compact in-memory indexes (~535 MB RSS) with zero disk writes.

---

## 8. Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Leaflet, Lucide React
- **Backend & Open-Data API:** Node.js 22, Express 4, `node:sqlite` (local), Vercel Serverless Functions
- **Data Engineering & QA:** Native ESM Node scripts (`validate_datasets.mjs`, `build_open_data_distribution.mjs`), `node:test`, GitHub Actions CI/CD

---

## 9. Installation (Local Development)

Requires **Node.js 22.x**.

```bash
git clone https://github.com/134shubhamyadav/railgrid-india.git
cd railgrid-india
npm install
npm run dev
```

Open `http://localhost:3000`. Optional live-status environment variables are documented in [`.env.example`](.env.example) (not required for datasets, planner, atlas, or `/api/v1/*`).

---

## 10. API Usage

Base URL: `https://railgridindia.vercel.app/api/v1` (OpenAPI 3.1 spec: [`docs/openapi.yaml`](docs/openapi.yaml) or `/api/v1/openapi.yaml`).

```bash
# Search stations
curl -sS "https://railgridindia.vercel.app/api/v1/stations/search?q=Mumbai&limit=5"

# Station dossier + halting trains + connected links
curl -sS "https://railgridindia.vercel.app/api/v1/stations/CSMT"

# Filter active Vande Bharat trains running on Mondays
curl -sS "https://railgridindia.vercel.app/api/v1/trains?type=VANDE_BHARAT&status=ACTIVE&day=Mon&limit=10"

# Ordered timetable stops for Train 12951
curl -sS "https://railgridindia.vercel.app/api/v1/trains/12951/route"

# Direct trains between Mumbai CSMT and Pune
curl -sS "https://railgridindia.vercel.app/api/v1/routes?from=CSMT&to=PUNE&status=ACTIVE"
```

- **Rate Limit:** Default `120 requests / minute` per IP (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-RateLimit-Scope`). By default, enforcement is **process-local** (independent counters per Node/serverless instance, `X-RateLimit-Scope: process-local`). Configure `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (see `.env.example`) for shared **distributed** serverless rate limiting (`X-RateLimit-Scope: distributed`). Client IP extraction uses platform-managed Vercel headers or rightmost trusted proxy hops rather than spoofable leftmost `X-Forwarded-For` values.
- **Examples:** See [`examples/javascript/quickstart.mjs`](examples/javascript/quickstart.mjs), [`examples/typescript/quickstart.ts`](examples/typescript/quickstart.ts), [`examples/python/quickstart.py`](examples/python/quickstart.py), and [`examples/curl/examples.sh`](examples/curl/examples.sh).
- **SDK:** See [`packages/sdk/README.md`](packages/sdk/README.md).
- **Live Smoke Test:** Run `npm run smoke:prod` to verify live deployment endpoints.

---

## 11. Dataset Download Instructions

Download individual files directly without cloning the repo:

```bash
curl -L -o stations.csv  "https://railgridindia.vercel.app/api/v1/datasets/stations_csv"
curl -L -o trains.csv    "https://railgridindia.vercel.app/api/v1/datasets/trains_csv"
curl -L -o zones.json    "https://railgridindia.vercel.app/api/v1/datasets/railway_zones_json"
curl -L -o manifest.json "https://railgridindia.vercel.app/api/v1/manifest"
```

Or generate a portable 5-table SQLite database + SHA-256 `checksums.txt` locally:

```bash
npm run build:release-artifacts
sha256sum -c dist-releases/checksums.txt
```

---

## 12. Data-Source Attribution

Full machine-readable provenance lives in [`datasets/data-sources.json`](datasets/data-sources.json) and [`docs/DATA_PROVENANCE.md`](docs/DATA_PROVENANCE.md):

- **DataMeet Indian Railways Community Dataset:** Baseline station catalog, historical routes, and community railway mapping.
- **Wikidata (CC0 1.0):** Cross-verified WGS84 station coordinates and QID references.
- **Public 2026 Indian Railways Web Schedule Index (`SRC_ERAIL_LIVE_2026`):** Active 2026 train roster, weekly operating days, and stop timings.
- **IRCA Telescopic Tariff Model:** Deterministic informational fare estimation (`ESTIMATED_FARE`).
- **India Administrative Boundaries GeoJSON:** Indicative 36-State/UT and 737-District polygons.

---

## 13. Data Freshness

- **Current Snapshot Version:** `2026.12.04` (verified December 4, 2026).
- **Freshness Policy & Refresh Workflow:** Documented in [`docs/DATA_FRESHNESS.md`](docs/DATA_FRESHNESS.md). Always check `manifest.json` (`generated_at`) and cross-verify safety-critical or ticketing decisions with official Indian Railways / NTES / IRCTC systems.

---

## 14. Validation Methodology

Run the internal consistency validator and manifest checksum verifier anytime:

```bash
npm run validate:data
npm run verify:manifest
```

`validate_datasets.mjs` enforces **19 automated internal consistency, schema, provenance, and GeoJSON gates** (unique keys, India WGS84 bounds, zero centroid clusters, active 5-digit train numbers, zero negative halts, 100% fare `fare_type` + `source_id` provenance, and GeoJSON structural/bounds checks), while `verify_manifest.mjs` verifies exact byte size and SHA-256 checksums for every file in `datasets/manifest.json`. **Scope limitation:** these automated checks validate internal consistency and data hygiene—they do **not** independently audit all 15,270 active train schedules against official live NTES feeds.

---

## 15. License

- **Software, REST API, Frontend UI, Scripts & SDK:** [MIT License](LICENSE).
- **Third-Party Dataset Attribution & Legal Notices:** Third-party data sources carry their own terms (e.g., Wikidata CC0, community/OSM attribution, and third-party public web index disclaimers). Read [`docs/LICENSE_AND_DATA_USAGE.md`](docs/LICENSE_AND_DATA_USAGE.md) before commercial redistribution.

---

## 16. Contribution Guidelines

Contributions—especially verifiable station, coordinate, and timetable corrections—are welcome!

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
- Report issues or corrections using our structured [GitHub Issue Templates](.github/ISSUE_TEMPLATE/).
- Security disclosures: see [`SECURITY.md`](SECURITY.md).

---

## 17. Roadmap

See [`ROADMAP.md`](ROADMAP.md) for prioritized engineering milestones (station state/division backfill, remaining 177 coordinate verification, surveyed OSM track layer, independent NTES sample audit, and npm SDK release).

---

## 18. Known Limitations

- **Internal Validation ≠ Independent NTES Verification:** Automated CI checks confirm schema, key, bounds, provenance, and checksum integrity—not live operational equivalence with official CRIS/NTES timetables.
- **Unmapped Station Metadata:** `177` stations lack verified individual WGS84 coordinates (including 4 stations whose upstream DataMeet centroid collision was nulled), `706` lack verified railway zones, `1,309` lack verified divisions, and `5,473` lack state mapping (intentionally left `null` rather than fabricated).
- **Documented Schedule Edge Cases:** `28` intermediate stops across 4 trains (`15595`, `15596`, `64011`, `90005`) lack upstream clock timings; `31` extended halts (>480m) occur on multi-day luxury/tourist charters; `69` archived records use historical slip-coach identifiers.
- **Network Links ≠ Surveyed Track Geometry:** `railway-network-links.geojson.gz` represents timetable connectivity (`physical_track_verified: false`), not surveyed rail centerlines.
- **No Live IRCTC Fares or Live NTES GPS by Default:** Fares are informational (`ESTIMATED_FARE` / `APPROXIMATE_FARE`), and live train tracking defaults to IST timetable projection unless an external live rail API is configured via environment variables.
- **Process-Local Default Rate Limiting:** Unless `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured, `/api/v1/*` rate limiting is process-local per serverless/Node instance (`X-RateLimit-Scope: process-local`).
- **No GTFS Feed Yet:** Omitted until official exception calendars and surveyed route shapes are available.

---

## 19. Acknowledgements & Maintainer Contact

Built with appreciation for the **DataMeet** open-data community, **Wikidata** and **OpenStreetMap** contributors, and Indian railfans maintaining public reference records.

- **Developed by:** **Shubham Yadav** — Made in Mumbai, India
- **Email:** shubhamyadavcodes@gmail.com
- **GitHub:** https://github.com/134shubhamyadav
- **LinkedIn:** https://www.linkedin.com/in/shubham-yadav-dev
- **Instagram:** https://www.instagram.com/shubham.yadav.28

<!-- Recommended GitHub Repository Topics (apply in GitHub repo About settings):
indian-railways, railway-dataset, train-dataset, railway-api, open-data, geospatial-data, geojson, railway-routing, india, transportation, public-transport, railway-stations -->
