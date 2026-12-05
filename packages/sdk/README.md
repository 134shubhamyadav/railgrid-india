# `@railgrid-india/sdk`

Zero-dependency TypeScript & JavaScript client for the **RailGrid India Open-Data REST API v1**.

> **Publication Note:** This package is prepared for npm publishing inside `packages/sdk/` and has not been automatically published to the public npm registry. You can import it directly from this repository or publish it via the manual release workflow in `docs/RELEASE_PROCESS.md`.

## Quick Usage (Local Monorepo / Post-Publish)

```ts
import { RailGridClient } from '@railgrid-india/sdk';

const client = new RailGridClient({
  baseUrl: 'https://railgridindia.vercel.app'
});

const stations = await client.searchStations('Mumbai', 5);
const ndls = await client.getStation('NDLS');
const route = await client.getTrainRoute('12951');
const direct = await client.findRoutes({ from: 'CSMT', to: 'PUNE', status: 'ACTIVE' });
const manifest = await client.getManifest();
```

## Build & Test

```bash
cd packages/sdk
npm run build
npm test
```

## License

MIT — see root [`LICENSE`](../../LICENSE) and [`docs/LICENSE_AND_DATA_USAGE.md`](../../docs/LICENSE_AND_DATA_USAGE.md).
