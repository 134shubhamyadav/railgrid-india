/**
 * RailGrid India SDK — TypeScript Quickstart
 * Run: npx tsx examples/typescript/quickstart.ts
 */

import { RailGridClient } from '../../packages/sdk/src/index.ts';

async function main() {
  const client = new RailGridClient({
    baseUrl: process.env.RAILGRID_API_URL || 'https://railgridindia.vercel.app'
  });

  const manifest = await client.getManifest();
  console.log(`Dataset version: ${manifest.data.dataset_version} (${manifest.data.artifact_count} artifacts)`);

  const station = await client.getStation('NDLS');
  console.log(`Station: ${station.data.station_name} (${station.data.railway_zone_code}) — ${station.data.halting_train_count} halting trains`);

  const direct = await client.findRoutes({ from: 'MMCT', to: 'NDLS', status: 'ACTIVE' });
  console.log(`Active direct trains MMCT -> NDLS: ${direct.count}`);
  for (const train of direct.data.slice(0, 5)) {
    console.log(`  ${train.train_number} ${train.train_name} (${train.departure_time} -> ${train.arrival_time})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
