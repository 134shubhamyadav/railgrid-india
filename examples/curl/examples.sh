#!/usr/bin/env bash
# RailGrid India Open-Data REST API v1 — cURL Examples
# Usage: BASE_URL=http://localhost:3000 bash examples/curl/examples.sh

set -euo pipefail
BASE_URL="${BASE_URL:-https://railgridindia.vercel.app}"

echo "=== 1. API v1 Discovery ==="
curl -sS "${BASE_URL}/api/v1" | head -c 400; echo -e "\n"

echo "=== 2. Search Stations (Mumbai) ==="
curl -sS "${BASE_URL}/api/v1/stations/search?q=Mumbai&limit=3" | head -c 500; echo -e "\n"

echo "=== 3. Station Dossier (NDLS) ==="
curl -sS "${BASE_URL}/api/v1/stations/NDLS" | head -c 500; echo -e "\n"

echo "=== 4. Paginated Active Vande Bharat Trains ==="
curl -sS "${BASE_URL}/api/v1/trains?type=VANDE_BHARAT&status=ACTIVE&limit=5" | head -c 500; echo -e "\n"

echo "=== 5. Direct Trains CSMT -> PUNE ==="
curl -sS "${BASE_URL}/api/v1/routes?from=CSMT&to=PUNE&status=ACTIVE" | head -c 500; echo -e "\n"

echo "=== 6. Dataset Manifest & Checksums ==="
curl -sS "${BASE_URL}/api/v1/manifest" | head -c 500; echo -e "\n"

echo "=== 7. Direct CSV Download (Stations) ==="
echo "curl -L -o stations.csv \"${BASE_URL}/api/v1/datasets/stations_csv\""
