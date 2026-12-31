/**
 * Lightweight zero-dependency latency & payload benchmark for RailGrid India API.
 * Usage:
 *   node scripts/benchmark_api.mjs
 *   node scripts/benchmark_api.mjs --url=http://localhost:3000 --runs=5
 */

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  })
);

const BASE_URL = (args.url || 'https://railgridindia.vercel.app').replace(/\/+$/, '');
const RUNS = Math.max(1, Math.min(20, Number(args.runs) || 4));

const ENDPOINTS = [
  '/api/v1',
  '/api/v1/health',
  '/api/v1/manifest',
  '/api/v1/stations/search?q=CSMT',
  '/api/v1/trains/12951/route',
  '/api/overview',
  '/api/fares/quick-estimate?from=MMCT&to=NDLS&category=RAJDHANI&quota=GN&passengers=1',
  '/api/geo/india-boundaries'
];

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  console.log(`Benchmarking ${BASE_URL} (${RUNS} runs per endpoint)...\n`);
  const results = [];

  for (const ep of ENDPOINTS) {
    const times = [];
    let status = 0;
    let bytes = 0;
    let error = null;

    for (let i = 0; i < RUNS; i++) {
      const start = performance.now();
      try {
        const res = await fetch(`${BASE_URL}${ep}`, {
          headers: { 'User-Agent': 'RailGridIndia-Benchmark/1.0' }
        });
        const buf = await res.arrayBuffer();
        const elapsed = performance.now() - start;
        status = res.status;
        bytes = buf.byteLength;
        times.push(Number(elapsed.toFixed(1)));
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }
    }

    const sorted = [...times].sort((a, b) => a - b);
    results.push({
      endpoint: ep,
      status: error ? 'ERR' : status,
      kb: Number((bytes / 1024).toFixed(1)),
      cold_ms: times[0] ?? null,
      p50_ms: percentile(sorted, 50),
      p95_ms: percentile(sorted, 95),
      ...(error ? { error } : {})
    });
  }

  console.table(results);
}

main();
