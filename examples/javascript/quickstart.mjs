/**
 * RailGrid India REST API v1 — JavaScript Quickstart (Node 18+)
 * Run: node examples/javascript/quickstart.mjs
 */

const BASE_URL = process.env.RAILGRID_API_URL || 'https://railgridindia.vercel.app';

async function main() {
  // 1. Search stations
  const stationRes = await fetch(`${BASE_URL}/api/v1/stations/search?q=Mumbai&limit=5`);
  const stations = await stationRes.json();
  console.log(`Found ${stations.count} stations matching "Mumbai":`);
  for (const s of stations.data) {
    console.log(`  - ${s.station_code}: ${s.station_name} (${s.railway_zone_code || 'N/A'})`);
  }

  // 2. Query direct trains between Mumbai CSMT and New Delhi on Mondays
  const routesRes = await fetch(`${BASE_URL}/api/v1/routes?from=CSMT&to=NDLS&day=Mon`);
  const routes = await routesRes.json();
  console.log(`\nDirect active trains CSMT -> NDLS on Monday: ${routes.count}`);
  for (const t of routes.data.slice(0, 5)) {
    console.log(`  - ${t.train_number} ${t.train_name} | Dep ${t.departure_time} -> Arr ${t.arrival_time}`);
  }

  // 3. Fetch full stop-by-stop route for train 12951
  const trainRouteRes = await fetch(`${BASE_URL}/api/v1/trains/12951/route`);
  const trainRoute = await trainRouteRes.json();
  console.log(`\nTrain ${trainRoute.data.train_number} (${trainRoute.data.train_name}) — ${trainRoute.data.stop_count} stops`);
  console.log('First 3 stops:', trainRoute.data.stops.slice(0, 3).map((s) => `${s.station_code} (${s.departure_time || s.arrival_time})`).join(' -> '));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
