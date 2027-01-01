# RailGrid India — Standalone Open Datasets

**Dataset Snapshot Version:** `2027.01.01`  
**Generated At:** `2027-01-01T05:14:45.999Z`  
**Machine-Readable Manifest & Checksums:** [`manifest.json`](./manifest.json)  
**Data Provenance & Licenses:** [`data-sources.json`](./data-sources.json) · [`../docs/LICENSE_AND_DATA_USAGE.md`](../docs/LICENSE_AND_DATA_USAGE.md)

You do **not** need to install or run the RailGrid India web application to use these datasets. Download any file directly from this directory, fetch it via the REST API v1, or generate a standalone SQLite database release locally.

---

## Included Artifacts

| ID | File Path | Format | Records | Size | SHA-256 (first 12) |
| --- | --- | --- | ---: | ---: | --- |
| `stations_csv` | [`datasets/stations/stations.csv`](../datasets/stations/stations.csv) | CSV | 9,915 | 2095.7 KB | `8b0339b99427` |
| `stations_json` | [`data/processed/stations.json`](../data/processed/stations.json) | JSON | 9,915 | 8013.4 KB | `15161dfcb1d6` |
| `trains_csv` | [`datasets/trains/trains.csv`](../datasets/trains/trains.csv) | CSV | 18,160 | 3671.9 KB | `6eb47834bf30` |
| `trains_json_gz` | [`data/processed/trains.json.gz`](../data/processed/trains.json.gz) | JSON (gzip) | 18,160 | 1032.7 KB | `b37d0edf9c6d` |
| `train_routes_json_gz` | [`data/processed/routes.json.gz`](../data/processed/routes.json.gz) | JSON (gzip) | 339,472 | 4199.9 KB | `a7539bbdb507` |
| `running_days_json` | [`datasets/running-days/train-running-days.json`](../datasets/running-days/train-running-days.json) | JSON | 18,160 | 7287.8 KB | `483b8eefd7cb` |
| `railway_zones_json` | [`datasets/railway-zones/railway-zones.json`](../datasets/railway-zones/railway-zones.json) | JSON | 19 | 8.4 KB | `9c7bde40b24b` |
| `railway_divisions_json` | [`datasets/railway-divisions/railway-divisions.json`](../datasets/railway-divisions/railway-divisions.json) | JSON | 70 | 19.2 KB | `680d66a57e50` |
| `train_fares_json_gz` | [`data/processed/train_fares.json.gz`](../data/processed/train_fares.json.gz) | JSON (gzip) | 24,007 | 836.5 KB | `827aac274785` |
| `network_links_geojson_gz` | [`datasets/railway-tracks/railway-network-links.geojson.gz`](../datasets/railway-tracks/railway-network-links.geojson.gz) | GeoJSON (gzip) | 18,471 | 476.9 KB | `2feefcbc6b16` |
| `route_traversal_json_gz` | [`data/processed/route_traversal.json.gz`](../data/processed/route_traversal.json.gz) | JSON (gzip) | 18,160 | 15795.3 KB | `835e1425ea21` |
| `skipped_stations_json_gz` | [`data/processed/skipped_stations.json.gz`](../data/processed/skipped_stations.json.gz) | JSON (gzip) | 708,100 | 17094.2 KB | `0e6b355efc3a` |
| `osm_corridor_tracks_geojson_gz` | [`data/processed/osm_corridor_tracks.geojson.gz`](../data/processed/osm_corridor_tracks.geojson.gz) | GeoJSON (gzip) | 44,807 | 1234.2 KB | `03ac78cce10a` |
| `station_ownership_registry_json` | [`datasets/registries/station_ownership_registry.json`](../datasets/registries/station_ownership_registry.json) | JSON | 1 | 13.7 KB | `4f5ad29538a6` |
| `station_alias_registry_json` | [`datasets/registries/station_alias_registry.json`](../datasets/registries/station_alias_registry.json) | JSON | 13 | 2.7 KB | `b175aaba6733` |
| `india_states_geojson` | [`data/processed/india_states.geojson`](../data/processed/india_states.geojson) | GeoJSON | 36 | 468.4 KB | `4e1087c21375` |
| `india_districts_geojson_gz` | [`data/processed/india_districts.geojson.gz`](../data/processed/india_districts.geojson.gz) | GeoJSON (gzip) | 737 | 491.0 KB | `65b807aca221` |
| `dataset_quality_json` | [`datasets/quality-reports/dataset-quality.json`](../datasets/quality-reports/dataset-quality.json) | JSON | 26 | 11.2 KB | `4b8894292e82` |
| `independent_verification_json` | [`datasets/quality-reports/independent-verification.json`](../datasets/quality-reports/independent-verification.json) | JSON | 1 | 3.1 KB | `2172c1fd9e97` |

---

## Geographical Data Distinctions

RailGrid India strictly separates four geospatial layers and never conflates them:

1. **Station Point Coordinates** (`datasets/stations/stations.csv`, `data/processed/stations.json`): 9,776 WGS84 points (139 stations lack verified individual coordinates and remain `null`).
2. **Train Route Sequences** (`data/processed/routes.json.gz`): Ordered stop timetables (339,472 stops across 18,160 trains).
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
