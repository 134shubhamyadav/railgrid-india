"""
RailGrid India Open-Data REST API v1 — Python Quickstart (stdlib only, Python 3.9+)
Run: python3 examples/python/quickstart.py
"""

import json
import os
import urllib.parse
import urllib.request

BASE_URL = os.environ.get("RAILGRID_API_URL", "https://railgridindia.vercel.app").rstrip("/")


def get_json(path: str, params: dict | None = None) -> dict:
    url = f"{BASE_URL}{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "railgrid-python-example/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    zones = get_json("/api/v1/zones")
    print(f"Indian Railways zones: {zones['count']}")
    for z in zones["data"][:5]:
        print(f"  - {z['zone_code']}: {z['zone_name']} ({z['station_count']} stations, {z['train_count']} trains)")

    stations = get_json("/api/v1/stations/search", {"q": "Pune", "limit": 5})
    print(f"\nStations matching 'Pune': {stations['count']}")
    for s in stations["data"]:
        print(f"  - {s['station_code']}: {s['station_name']} [{s['latitude']}, {s['longitude']}]")

    quality = get_json("/api/v1/quality")
    qdata = quality["data"]
    print(f"\nDataset Validation Status: {qdata['overall_status']} ({qdata['checks_passed']}/{qdata['checks_total']} checks passed)")


if __name__ == "__main__":
    main()
