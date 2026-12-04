# RailGrid India

**Open-Source Indian Railways Journey Planner, Geospatial Atlas, 2026 Timetable Explorer & Dynamic Fare Forecast Engine**

RailGrid India is a full-stack web application and normalized railway data platform built with React, TypeScript, Express, Leaflet, and Node's native in-process SQLite 3 engine (`node:sqlite`). It serves everyday rail travelers, commuters, researchers, and developers with a verified December 2026 nationwide dataset—no external database setup or paid API keys required to run locally.

---

## Dataset Snapshot (Synced December 4, 2026)

| Metric | Coverage |
| --- | --- |
| **Cataloged Trains** | **17,503** total (**15,270 active 2026** + 2,233 archived historical records) |
| **Weekly Operating Days** | **15,270 / 15,270 (100%)** verified across all active 2026 trains |
| **Stations Master** | **9,915** stations (**9,742 WGS84 geocoded — 98.3%**) |
| **Scheduled Passenger Stops** | **337,927** timed halts across mainline and suburban networks |
| **Corridor Passing-Station Inference** | **10,487** trains analyzed (**699,345** inferred passing-through nodes) |
| **Timetable Graph Edges** | **18,316** undirected rail links (**36,632** directed edges) |
| **Administrative Boundaries** | **36 States & Union Territories** + **737 Districts** (WGS84 GeoJSON) |
| **Train Fare Records** | **24,007** persisted class tariffs + real-time 60-day / Tatkal dynamic engine |
| **SQLite 3 Relational Store** | **5 indexed tables · 407,668 rows** hydrated in-process at startup |

---

## Core Features

### 1. Traveler-First Home Hub & Live Autocomplete
- **Instant Journey Search:** Type any city name (e.g., *Mumbai*, *Varanasi*, *New Delhi*, *Madgaon*) or station code (`MMCT`, `BSB`, `NDLS`, `MAO`) with live station autocomplete, swap control, and booking window selector (`60d`, `30d`, `7d`, `1d Tatkal`).
- **Unified Train & Station Lookup:** Search across all 17,503 trains and 9,915 stations from one bar.
- **Featured 2026 Flagships:** Direct access to newly launched late-2026 services including **Vande Bharat Sleeper** (`27421/27422` Varanasi–New Delhi, `27575/27576` Howrah–Kamakhya), **Yesvantpur–Madgaon Vande Bharat** (`26655/26656`), **Amrit Bharat Express** (`22589/22590`, `22111/22112`), **Rajdhani**, and **Saryu–Kamala Express** (`15595/15596`).

### 2. Journey Planner & Corridor Route Map
- Finds **direct trains** and **1-transfer connections** between any two stations with train category, departure/arrival window, and sort filters.
- Displays an interactive zoomable **Leaflet** map with state and 737-district WGS84 borders, full rail path rendering, and clickable stops.
- Breaks down **passing-through (non-halting) stations** between origin and destination for the selected train.

### 3. Dynamic Booking-Window Fare & Seat Confirmation Model
- Compares **60-day (2-month) Advance Reservation Period (ARP)** against **30-day**, **14-day**, **7-day**, **1-day Tatkal / Premium Tatkal**, and **Current Booking (0-day)** windows.
- Enforces real Indian Railways 2026 applicability rules:
  - **Flexi-Fare Slabs (`1.0x → 1.4x`):** Applied strictly to Rajdhani, Shatabdi, and Duronto in `2A`, `3A`, `CC`, and `SL` (`1A` and `EC` remain exempt).
  - **Tatkal Surcharges & Caps:** Applies official percentage caps (`2S` 10% ₹10–₹15, `SL`/`CC` 30% ₹100–₹200, `3A`/`3E` 30% ₹300–₹400, `2A`/`EC` 30% ₹400–₹500) and explicitly marks **First AC (`1A`)** as Tatkal Not Applicable.
  - **Premium Tatkal Surge:** Enabled only on eligible reserved Mail/Express/Superfast services (excluded on Rajdhani, Shatabdi, Duronto, Vande Bharat, Garib Rath, and Unreserved trains).
  - **Unreserved Services Guard:** Suburban, MMTS, MEMU, DEMU, and unreserved passenger trains display flat UTS fares and `"Walk-in Unreserved · Tatkal N/A"`.
- Models **estimated seat confirmation probability (`%`)** and status (`High CNF`, `Likely CNF`, `RAC / Borderline`, `Tatkal Rush Window`, `Waitlist Risk`) from booking horizon, corridor hub congestion, train tier, weekly frequency, distance, weekend demand, and coach class capacity.

### 4. Interactive Stations & India Geospatial Atlas
- Pan and zoom across **9,742 WGS84 stations** overlaid on **36 State/UT** and **737 District** administrative polygons.
- Filter by Railway Zone, State, station type, or coordinate availability; run radius proximity queries; inspect halting vs. passing trains for any station.

### 5. Live Train Tracker (IST + Onboard GPS + NTES)
- Computes real-time train position along the route polyline using **IST (UTC+05:30)** schedule interpolation.
- Supports **browser onboard GPS snapping** to lock a passenger's live coordinates onto the active rail corridor.
- Includes one-click verification links to official **NTES** and optional bring-your-own live rail API integration via `.env`.

### 6. Open Data, SQLite 3 Engine & Multi-Format Exports
- Hydrates five normalized B-tree indexed tables (`stations`, `trains`, `route_stops`, `train_fares`, `sections`) in-process at server boot via `node:sqlite`.
- Exports **ZIP bundle**, **CSV**, **JSON**, **GeoJSON (RFC 7946)**, **Data Quality & Forensic Audit reports**, and a production **PostgreSQL 16 + PostGIS DDL schema**.

---

## Tech Stack & Architecture

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite, Leaflet, Lucide Icons
- **Backend:** Node.js (`>= 22.5`), Express, `tsx`, native `node:sqlite` (`DatabaseSync`)
- **Storage & Compression:** Compact `.json.gz` processed datasets (`~38 MB` total, every file `<= 16 MB` — zero Git LFS required) hydrated into SQLite 3 in ~1.5s at startup

```text
railgrid-india/
├── server.ts                          # Express API server + Vite dev middleware
├── server/
│   └── services/
│       ├── sqliteRailStore.ts         # In-process SQLite 3 (5 tables, 6 B-tree indexes)
│       ├── fareForecastService.ts     # 60d ARP, Flexi-Fare, Tatkal/PT & CNF probability engine
│       ├── noticeVerificationService.ts
│       └── suburbanIngestionService.ts
├── src/
│   ├── App.tsx                        # Main layout, navigation shell & footer
│   ├── components/
│   │   ├── HomeHubView.tsx            # Public landing hub, autocomplete search & 2026 flagships
│   │   ├── StationAutocompleteInput.tsx
│   │   ├── JourneyPlannerView.tsx     # Direct + 1-transfer planner, corridor analysis & map
│   │   ├── TrainsRoutesView.tsx       # 17,503-train catalog, timetables, passing nodes & fares
│   │   ├── FareForecastPanel.tsx      # Interactive horizon slider & quota comparison UI
│   │   ├── LiveTrackerView.tsx        # IST interpolation, onboard GPS snap & NTES links
│   │   ├── StationsExplorerView.tsx   # Stations master + interactive zoomable India map
│   │   ├── IndiaRailCanvasMap.tsx     # Leaflet + Canvas station & boundary renderer
│   │   ├── JourneyRouteLeafletMap.tsx # Leaflet corridor route & stop inspector
│   │   ├── OverviewInventoryView.tsx  # 18 Zones, 68 Divisions, SQLite metrics & source registry
│   │   ├── QualityAuditView.tsx       # Data quality & verification audit dashboard
│   │   └── SchemaExportsView.tsx      # ZIP, CSV, JSON, GeoJSON & PostgreSQL/PostGIS DDL
│   ├── data/                          # Verified zone/division rosters & SQL DDL templates
│   └── types/railway.ts               # Shared TypeScript interfaces
├── data/processed/                    # Ready-to-run compressed datasets (committed)
├── scripts/
│   ├── refresh_december_2026_live.mjs # Live Indian Railways incremental sync script
│   ├── integrate_2026_national_catalog.mjs
│   ├── run_corridor_inference_2026.mjs
│   └── build_india_districts_geojson.mjs
└── .env.example                       # Optional live rail API environment template
```

---

## Quick Start

### Prerequisites
- **Node.js `>= 22.5`** (required for built-in `node:sqlite`)
- **npm** (or Bun)

### Run Locally

```bash
git clone https://github.com/134shubhamyadav/railgrid-india.git
cd railgrid-india
npm install
npm run dev
```

The app runs on **`http://localhost:3000`**.

### Production Build & Start

```bash
npm run build
npm start
```

### Type Check & Lint

```bash
npm run lint
```

### Sync Latest Indian Railways Trains

```bash
npm run sync:latest
```

---

## Optional Live Rail API Configuration

The app works completely out of the box using real-time IST schedule interpolation and onboard browser GPS snapping. If you have a third-party live running-status API key, copy `.env.example` to `.env` and fill in:

```env
LIVE_RAIL_API_URL="https://your-provider/liveTrainStatus?trainNo={trainNumber}&startDay={startDay}"
LIVE_RAIL_API_KEY="your-api-key"
LIVE_RAIL_API_KEY_HEADER="x-rapidapi-key"
LIVE_RAIL_API_HOST="your-provider-host"
```

> Never commit `.env` files or API keys to GitHub. `.gitignore` excludes `.env*` by default.

---

## REST API Reference

| Method & Endpoint | Description |
| --- | --- |
| `GET /api/overview` | Network metrics, SQLite runtime stats, 18 zones, 68 divisions, and source inventory |
| `GET /api/sql/status` | Live SQLite 3 table row counts and SQL `GROUP BY` zone/category summaries |
| `GET /api/stations?q=&zone=&state=&page=&limit=` | Paginated station search and filtering across 9,915 stations |
| `GET /api/stations/geo` | Compact WGS84 station coordinate tuples for map rendering |
| `GET /api/stations/:code` | Station dossier with halting and passing-through trains |
| `GET /api/geo/india-states` | 36 Indian States & UTs WGS84 GeoJSON boundaries |
| `GET /api/geo/india-districts` | 737 Indian Districts WGS84 GeoJSON boundaries |
| `GET /api/trains?q=&type=&zone=&status=&day=` | Search and filter all 17,503 trains |
| `GET /api/trains/:number?includeSkipped=true` | Full timetable, corridor passing stations, base fares, and default 60d forecast |
| `GET /api/trains/:number/fare-forecast?daysAhead=60&quota=GN&isWeekend=false` | Dynamic booking-window fare & confirmation probability breakdown (`GN`, `TQ`, `PT`, `CURR`) |
| `GET /api/journey/search?from=MMCT&to=NDLS&daysAhead=60&quota=GN` | Direct and 1-transfer journey routing with booking-window forecasts |
| `GET /api/journey/path?from=&to=&trainNumber=` | Route GeoJSON/polyline coordinates for map visualization |
| `GET /api/corridor/analyze?from=&to=&trainNumber=` | Scheduled halts vs. passing-through stations along a segment |
| `GET /api/live/:trainNumber` | Live IST schedule interpolation and optional API delay status |
| `POST /api/live/:trainNumber/gps-snap` | Snap passenger GPS coordinates onto the train's active rail polyline |
| `GET /api/export/indian_railways_dataset.zip` | Download the full normalized dataset, GeoJSONs, SQL DDL, and audit reports |

---

## Data Provenance & Disclaimer

RailGrid India is an independent open-source project and is **not affiliated with Indian Railways, IRCTC, or CRIS**.

- Station masters, timetables, zone/division hierarchies, and geographic boundaries are compiled from public open datasets (DataMeet Railways baseline, Wikidata `P5696`/`P625`, public Indian administrative GeoJSONs, and publicly indexed 2026 timetables).
- Dynamic booking-window fares and seat confirmation percentages are **modeled estimates** based on published Indian Railways 2026 rules (60-day ARP, Flexi-Fare slabs, Tatkal caps) and network demand heuristics—they are not live IRCTC berth inventory. Always verify exact fares, live availability, and running status on [IRCTC](https://www.irctc.co.in) or [NTES](https://enquiry.indianrail.gov.in) before travel.

---

## Contributing

Contributions, timetable fixes, coordinate improvements, and pull requests are welcome:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-improvement`)
3. Run `npm run lint && npm run build` to verify your changes
4. Open a Pull Request describing your update

---

## Author & Contact

Developed by **Shubham Yadav** · Made in **Mumbai, India**.

- **Email:** [shubhamyadavcodes@gmail.com](mailto:shubhamyadavcodes@gmail.com)
- **GitHub:** [@134shubhamyadav](https://github.com/134shubhamyadav)
- **LinkedIn:** [shubham-yadav-dev](https://www.linkedin.com/in/shubham-yadav-dev)
- **Instagram:** [@shubham.yadav.28](https://www.instagram.com/shubham.yadav.28)

---

## License

Released under the **MIT License** — see [LICENSE](./LICENSE) for details.
