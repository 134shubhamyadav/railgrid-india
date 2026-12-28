# RailGrid India — Standalone Open Datasets

**Dataset Snapshot Version:** `2026.12.28`  
**Generated At:** `2026-12-28T13:53:47.416Z`  
**Machine-Readable Manifest & Checksums:** [`manifest.json`](./manifest.json)  
**Data Provenance & Licenses:** [`data-sources.json`](./data-sources.json) · [`../docs/LICENSE_AND_DATA_USAGE.md`](../docs/LICENSE_AND_DATA_USAGE.md)

You do **not** need to install or run the RailGrid India web application to use these datasets. Download any file directly from this directory, fetch it via the REST API v1, or generate a standalone SQLite database release locally.

---

## Included Artifacts

| ID | File Path | Format | Records | Size | SHA-256 (first 12) |
| --- | --- | --- | ---: | ---: | --- |
| `stations_csv` | [`datasets/stations/stations.csv`](../datasets/stations/stations.csv) | CSV | 9,915 | 1939.9 KB | `0a99ba60362d` |
| `stations_json` | [`data/processed/stations.json`](../data/processed/stations.json) | JSON | 9,915 | 8498.6 KB | `b8c41d856964` |
| `trains_csv` | [`datasets/trains/trains.csv`](../datasets/trains/trains.csv) | CSV | 17,617 | 3570.4 KB | `47d373e19599` |
| `trains_json_gz` | [`data/processed/trains.json.gz`](../data/processed/trains.json.gz) | JSON (gzip) | 17,617 | 1000.1 KB | `98036b68bf2a` |
| `train_routes_json_gz` | [`data/processed/routes.json.gz`](../data/processed/routes.json.gz) | JSON (gzip) | 338,271 | 4185.1 KB | `fccd8bc59595` |
| `running_days_json` | [`datasets/running-days/train-running-days.json`](../datasets/running-days/train-running-days.json) | JSON | 17,617 | 7069.6 KB | `c50152e8b7e4` |
| `railway_zones_json` | [`datasets/railway-zones/railway-zones.json`](../datasets/railway-zones/railway-zones.json) | JSON | 19 | 8.4 KB | `31e4b3150620` |
| `railway_divisions_json` | [`datasets/railway-divisions/railway-divisions.json`](../datasets/railway-divisions/railway-divisions.json) | JSON | 68 | 18.6 KB | `d9b757693cf7` |
| `train_fares_json_gz` | [`data/processed/train_fares.json.gz`](../data/processed/train_fares.json.gz) | JSON (gzip) | 24,007 | 836.5 KB | `827aac274785` |
| `network_links_geojson_gz` | [`datasets/railway-tracks/railway-network-links.geojson.gz`](../datasets/railway-tracks/railway-network-links.geojson.gz) | GeoJSON (gzip) | 18,337 | 473.6 KB | `1679a4a12e0a` |
| `india_states_geojson` | [`data/processed/india_states.geojson`](../data/processed/india_states.geojson) | GeoJSON | 36 | 468.4 KB | `4e1087c21375` |
| `india_districts_geojson_gz` | [`data/processed/india_districts.geojson.gz`](../data/processed/india_districts.geojson.gz) | GeoJSON (gzip) | 737 | 491.0 KB | `65b807aca221` |
| `dataset_quality_json` | [`datasets/quality-reports/dataset-quality.json`](../datasets/quality-reports/dataset-quality.json) | JSON | 19 | 9.8 KB | `f5de5f3a5bc9` |
| `independent_verification_json` | [`datasets/quality-reports/independent-verification.json`](../datasets/quality-reports/independent-verification.json) | JSON | 1 | 5.6 KB | `ea85d981db0a` |

---

## Geographical Data Distinctions

RailGrid India strictly separates four geospatial layers and never conflates them:

1. **Station Point Coordinates** (`datasets/stations/stations.csv`, `data/processed/stations.json`): 9,742 WGS84 points (173 stations lack verified individual coordinates and remain `null`).
2. **Train Route Sequences** (`data/processed/routes.json.gz`): Ordered stop timetables (338,271 stops across 17,617 trains).
3. **Timetable-Reconstructed Network Links** (`datasets/railway-tracks/railway-network-links.geojson.gz`): Straight-line connectivity between consecutive scheduled halts — **explicitly flagged `physical_track_verified: false`** and NOT claimed to be surveyed railway track centerlines.
4. **Administrative Boundaries** (`data/processed/india_states.geojson`, `data/processed/india_districts.geojson.gz`): Indicative 36-State/UT and 737-District polygons.

---

## Build Standalone SQLite Release Artifact

Generate a portable `dist-releases/railgrid-india.sqlite` database (5 normalized B-tree indexed tables) plus `checksums.txt`:

```bash
npm run build:release-artifacts
```

## Verify Integrity & Quality

```bash
npm run validate:data
```
