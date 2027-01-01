# RailGrid India

<div align="center">

**Open-source Indian Railways Atlas, Journey Planner, Real-Time Schedule Engine & Versioned REST API v1**

[![License: Apache-2.0](https://img.shields.io/badge/Code%20License-Apache%202.0-0049ff.svg)](LICENSE)
[![Data License: CC BY 4.0 / ODbL](https://img.shields.io/badge/Data%20License-CC%20BY%204.0%20%7C%20ODbL-2e7d32.svg)](DATA_LICENSE.md)
[![Node.js 22.x](https://img.shields.io/badge/Node.js-22.x-2e7d32.svg)](package.json)
[![Dataset Snapshot](https://img.shields.io/badge/Snapshot-2027--01--01-ffb300.svg)](datasets/manifest.json)
[![OSM Track Segments](https://img.shields.io/badge/OSM%20Tracks-44%2C807%20ODbL%20bbox-0095ff.svg)](data/processed/osm_corridor_tracks.geojson.gz)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-8e24aa.svg)](docs/openapi.yaml)
[![Tests](https://img.shields.io/badge/Tests-41%2F41%20Passed-2e7d32.svg)](tests/)
[![Validation](https://img.shields.io/badge/Data%20Checks-19%2F19%20Passed-0049ff.svg)](docs/data-quality/QUALITY_REPORT.md)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-ec407a.svg)](vite.config.ts)

[**Live App**](https://railgridindia.vercel.app/) · [**REST API v1**](https://railgridindia.vercel.app/api/v1) · [**Primary Repo (`railgrid-india`)**](https://github.com/134shubhamyadav/railgrid-india) · [**Mirror Repo (`railgrid-india-2`)**](https://github.com/134shubhamyadav/railgrid-india-2)

</div>

---

> **Disclaimer:** RailGrid India is an independent, open-source project developed by **Shubham Yadav (Mumbai, India)**. It is **not affiliated with Indian Railways, CRIS, or IRCTC**.

## Quick Jump
- [Live Computed Metrics](#-live-computed-dataset-metrics)
- [Core Features & UI](#-features--interactive-workspace)
- [Geospatial Maps & Satellite Layers](#-geospatial-maps--india-only-tracks)
- [System Architecture](#-system-architecture)
- [Quick Start & API Usage](#-quick-start)
- [Real 2026 Railway Photography Credits](#-real-2026-railway-photography-credits)
- [Repository Sync (`railgrid-india` & `railgrid-india-2`)](#-repository-status--structure)

---

## 🖼 Latest Screenshots (`1440×900` Live Preview)

| Home Hero & Search Command Dock | Stations Atlas & Geospatial Explorer |
| :---: | :---: |
| ![RailGrid India Home Hero](docs/screenshots/home.png) | ![RailGrid India Stations Atlas](docs/screenshots/stations.png) |

<details>
<summary><b>More Screenshots — Contact & Periwinkle Footer (Click to expand)</b></summary>

![RailGrid India Contact & Footer](docs/screenshots/contact.png)

</details>

---

## 📊 Live Computed Dataset Metrics

Computed directly from [`data/processed/quality_report.json`](data/processed/quality_report.json) (Snapshot `2027-01-01`, **26/26 automated gates PASSED**):

| Metric | Live Count | Details |
| --- | ---: | --- |
| **Total Station Master Records** | **9,915** | `9,912` India (`IN`) + `3` cross-border (`2` `BD`, `1` `NP`); `0` duplicates |
| **Geocoded Stations (WGS84)** | **9,776** | Strictly inside India bounds (`6°–38°N, 68°–98°E`); `139` null |
| **Zones & Operational Divisions** | **19 Zones · 70 Divisions** | 18 Indian Railways zones (incl. `SCoR`) + `KRCL` |
| **Total Trains** | **18,160** | `15,927` ACTIVE + `2,233` HISTORICAL |
| **Scheduled Passenger Stops** | **339,472** | Ordered arrival/departure halts (`708,100` corridor-inferred passing nodes) |
| **Undirected Graph Sections** | **18,558** | Timetable-derived routing edges (`18,471` GeoJSON links) |
| **OSM Track Segments (ODbL)** | **44,807** | Non-zero-length 4-quadrant bbox segments (**not polygon-clipped**; parallel tracks sharing `osm_id` preserved) |
| **Admin Map Boundaries** | **36 States/UTs · 737 Districts** | Static post-2019 `EPSG:4326` GeoJSON snapshot |

---

## ✨ Features & Interactive Workspace

- **Journey Planner:** Direct and timed 1-transfer routing across India with weekday filters, printable itinerary modals, and local browser bookmarks (`SavedBookmarksStrip`).
- **Trains, Timetables & Fare Forecast:** Stop-by-stop schedules, coach composition guides (`CoachCompositionGuide`), IRCA telescopic advance & Tatkal fare estimator, and confirmation forecast charts.
- **Schedule & GPS Tracker:** Live IST schedule interpolation, optional on-board GPS corridor snapping, and external API proxy hooks.
- **Stations & Atlas Explorer:** Searchable 9,915-station directory with Grid & Table views, **24-hour IST Platform Activity Index** bar charts, and detailed station dossiers.
- **Suburban Corridors & Travel-Time Explorer:** Dedicated commuter network explorer and reachable-destination analysis (`/api/explore/reachable`).
- **Open Data Portal & Developer Docs:** Interactive REST API v1 explorer, OpenAPI 3.1 spec, SHA-256 dataset manifest, quality audits, and one-click CSV/JSON/GeoJSON/SQL exports.
- **Modern Light-First UI & Motion:** Built with crisp `Inter` + `JetBrains Mono` typography, airy glassmorphism, multi-tone color accents, blur-to-sharp transitions, vertical text-clone rolling navigation links, rotating `+` registration crosshair dividers, and an installable PWA service worker.

---

## 🗺 Geospatial Maps & India-Only Tracks

All three interactive Leaflet maps (**Planner / Trains Route Map**, **Stations Atlas**, and **Live Tracker**) run in crisp **Light Mode** with one-click basemap switching:

| Layer / Basemap | Default | Description |
| --- | :---: | --- |
| **India Vector (Light)** | ✅ | Clean white India landmass with 36 State/UT & 737 District borders |
| **Streets (`OSM`)** | Toggle | OpenStreetMap street & city tiles with transparent state overlays |
| **Satellite (`Esri World Imagery`)** | Toggle | High-resolution satellite imagery with high-contrast yellow borders |
| **OSM Mainline Tracks** | ✅ | **44,807** non-zero-length ODbL rail segments from 4-quadrant bbox Overpass queries (not polygon-clipped; parallel tracks preserved) |
| **Timetable Links** | Off | Straight crow-flies station-to-station hops (optional toggle) |

---

## ⚡ Live Production Benchmark (`https://railgridindia.vercel.app`)

Measured directly via `npm run bench:api -- --runs=3` on `2026-12-31` (`8 / 8` endpoints `HTTP 200`):

| Endpoint | Size | Cold (ms) | Warm p50 (ms) |
| --- | ---: | ---: | ---: |
| `/api/overview` | `49.3 KB` | `264.3` | **`28.5`** |
| `/api/v1/manifest` | `5.9 KB` | `292.8` | **`30.8`** |
| `/api/v1/stations/search?q=CSMT` | `0.9 KB` | `381.9` | **`33.7`** |
| `/api/v1/trains/12951/route` | `2.5 KB` | `455.7` | **`52.5`** |
| `/api/geo/india-boundaries` | `468.4 KB` | `706.9` | **`64.0`** |
| `/api/v1` | `0.8 KB` | `834.7` | `271.0` |
| `/api/v1/health` | `0.2 KB` | `507.8` | `278.5` |
| `/api/fares/quick-estimate?...` | `1.5 KB` | `240.0` | `306.2` |

---

## 🏗 System Architecture

```mermaid
flowchart LR
    U[Browser / PWA] --> H[React 19 + Vite + Tailwind CSS]
    H --> M[Leaflet Maps<br/>Vector · OSM · Satellite]
    H --> Q[TanStack Query + Motion]
    H -->|REST /api/* & /api/v1/*| E[Express Server<br/>server.ts / api/index.ts]
    E --> S[SQLite 3 Index /<br/>In-Memory Serverless]
    E --> D[(data/processed/<br/>GeoJSON · JSON.gz)]
    E --> X[(datasets/<br/>CSV · Manifest · Reports)]
```

---

## 🚀 Quick Start

<details>
<summary><b>Run Locally (Click to expand)</b></summary>

```bash
# 1. Install dependencies
npm install

# 2. Start dev server (Express API + Vite HMR on http://localhost:3000)
npm run dev

# 3. Typecheck, build & test
npm run typecheck
npm run build
npm test
```

</details>

<details>
<summary><b>REST API v1 Examples (Click to expand)</b></summary>

```bash
# API discovery index
curl https://railgridindia.vercel.app/api/v1

# Search stations
curl "https://railgridindia.vercel.app/api/v1/stations/search?q=CSMT"

# Inspect a train & its stops
curl https://railgridindia.vercel.app/api/v1/trains/12951/route

# Reachable destinations & suburban corridors
curl "https://railgridindia.vercel.app/api/explore/reachable?from=MMCT&maxHours=6"
curl https://railgridindia.vercel.app/api/suburban/corridors

# Download clipped India-only OSM mainline tracks GeoJSON
curl -O https://railgridindia.vercel.app/api/geo/osm-tracks
```

</details>

---

## 📸 Real 2026 Railway Photography Credits

All hero and showcase photographs in [`public/images/rail/`](public/images/rail/) are **genuine, freely licensed 2026 Indian Railways photographs** from Wikimedia Commons — zero AI-generated imagery. Full attribution is maintained in [`public/images/rail/CREDITS_2026.md`](public/images/rail/CREDITS_2026.md):

| File | Date Clicked | Photographer | License |
| --- | --- | --- | --- |
| `vande_bharat_sleeper_jul2026.jpg` | `2026-07-05` | Sameer2905 | CC BY-SA 4.0 |
| `vande_bharat_sleeper_jun2026.jpg` | `2026-06-07` | Sameer2905 | CC BY-SA 4.0 |
| `bangalore_rajdhani_apr2026.jpg` | `2026-04-05` | Sid Sharma5911 | CC BY 4.0 |
| `svdk_vande_bharat_apr2026.jpg` | `2026-04-02` | Sid Sharma5911 | CC BY 4.0 |
| `vande_bharat_mathura_mar2026.jpg` | `2026-03-07` | Sid Sharma5911 | CC BY 4.0 |

---

## 🔀 Repository Status & Structure

Both repositories are configured as remotes and kept in sync:
- **Primary (`origin`):** `https://github.com/134shubhamyadav/railgrid-india.git`
- **Mirror (`railgrid-india-2`):** `https://github.com/134shubhamyadav/railgrid-india-2.git`

<details>
<summary><b>Directory Layout (Click to expand)</b></summary>

```text
railgrid-india/
├── api/index.ts                  # Vercel serverless Express entry point
├── server.ts                     # Express backend + /api/* & /api/v1/*
├── server/                       # Routers, SQLite store, fare/congestion services
├── src/
│   ├── App.tsx                   # App shell, frosted nav, 4-column footer
│   ├── index.css                 # Light-first design system & Lusion motion classes
│   ├── components/               # 10 workspace views, maps, charts & UI primitives
│   └── hooks/                    # URL navigation, bookmarks, boundaries, PWA install
├── public/images/rail/           # Real 2026 Wikimedia Commons photography + credits
├── data/processed/               # Canonical JSON.gz + clipped India-only GeoJSON
├── datasets/                     # Standalone CSV/JSON/GeoJSON + manifest + reports
├── packages/sdk/                 # @railgrid-india/sdk TypeScript client
├── scripts/                      # Validation, manifest, OSM & live sync scripts
├── tests/                        # node:test API, fare, geo, UI & PWA tests
└── docs/                         # OpenAPI 3.1, quality & provenance docs
```

</details>

---

## 📄 License

- **Source Code:** [Apache License 2.0](LICENSE) — © 2026 Shubham Yadav.
- **Datasets & Media:** [CC BY 4.0 / ODbL 1.0](DATA_LICENSE.md) — OpenStreetMap (`ODbL`), Wikimedia Commons (`CC BY 4.0` / `CC BY-SA 4.0`), and India administrative boundary GeoJSONs (`EPSG:4326`).
