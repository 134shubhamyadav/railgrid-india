# RailGrid India — Standalone Open Datasets

**Dataset Snapshot Version:** `2026.12.29`  
**Generated At:** `2026-12-29T10:37:13.294Z`  
**Machine-Readable Manifest & Checksums:** [`manifest.json`](./manifest.json)  
**Data Provenance & Licenses:** [`data-sources.json`](./data-sources.json) · [`../docs/LICENSE_AND_DATA_USAGE.md`](../docs/LICENSE_AND_DATA_USAGE.md)

You do **not** need to install or run the RailGrid India web application to use these datasets. Download any file directly from this directory, fetch it via the REST API v1, or generate a standalone SQLite database release locally.

---

## Included Artifacts

| ID | File Path | Format | Records | Size | SHA-256 (first 12) |
| --- | --- | --- | ---: | ---: | --- |
| `stations_csv` | [`datasets/stations/stations.csv`](../datasets/stations/stations.csv) | CSV | 9,915 | 1942.5 KB | `82b400a5dcf9` |
| `stations_json` | [`data/processed/stations.json`](../data/processed/stations.json) | JSON | 9,915 | 8516.4 KB | `393e9a16e959` |
| `trains_csv` | [`datasets/trains/trains.csv`](../datasets/trains/trains.csv) | CSV | 17,624 | 3568.5 KB | `151d26f57580` |
| `trains_json_gz` | [`data/processed/trains.json.gz`](../data/processed/trains.json.gz) | JSON (gzip) | 17,624 | 1001.2 KB | `2824f1d8c7cb` |
| `train_routes_json_gz` | [`data/processed/routes.json.gz`](../data/processed/routes.json.gz) | JSON (gzip) | 338,285 | 4185.3 KB | `eac5cea14f0c` |
| `running_days_json` | [`datasets/running-days/train-running-days.json`](../datasets/running-days/train-running-days.json) | JSON | 17,624 | 7071.5 KB | `0101e3f25623` |
| `railway_zones_json` | [`datasets/railway-zones/railway-zones.json`](../datasets/railway-zones/railway-zones.json) | JSON | 19 | 8.4 KB | `8b4c8e7ada90` |
| `railway_divisions_json` | [`datasets/railway-divisions/railway-divisions.json`](../datasets/railway-divisions/railway-divisions.json) | JSON | 68 | 18.6 KB | `5c86bfd72e76` |
| `train_fares_json_gz` | [`data/processed/train_fares.json.gz`](../data/processed/train_fares.json.gz) | JSON (gzip) | 24,007 | 836.5 KB | `827aac274785` |
| `network_links_geojson_gz` | [`datasets/railway-tracks/railway-network-links.geojson.gz`](../datasets/railway-tracks/railway-network-links.geojson.gz) | GeoJSON (gzip) | 18,391 | 474.8 KB | `71546e493609` |
| `india_states_geojson` | [`data/processed/india_states.geojson`](../data/processed/india_states.geojson) | GeoJSON | 36 | 468.4 KB | `4e1087c21375` |
| `india_districts_geojson_gz` | [`data/processed/india_districts.geojson.gz`](../data/processed/india_districts.geojson.gz) | GeoJSON (gzip) | 737 | 491.0 KB | `65b807aca221` |
| `dataset_quality_json` | [`datasets/quality-reports/dataset-quality.json`](../datasets/quality-reports/dataset-quality.json) | JSON | 19 | 9.8 KB | `39cc3ab64339` |
| `independent_verification_json` | [`datasets/quality-reports/independent-verification.json`](../datasets/quality-reports/independent-verification.json) | JSON | 1 | 3.1 KB | `2172c1fd9e97` |

---

## Geographical Data Distinctions

RailGrid India strictly separates four geospatial layers and never conflates them:

1. **Station Point Coordinates** (`datasets/stations/stations.csv`, `data/processed/stations.json`): 9,776 WGS84 points (139 stations lack verified individual coordinates and remain `null`).
2. **Train Route Sequences** (`data/processed/routes.json.gz`): Ordered stop timetables (338,285 stops across 17,624 trains).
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
