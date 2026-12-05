import test from 'node:test';
import assert from 'node:assert/strict';
import { RailGridClient, RailGridApiError } from '../src/index.ts';

test('RailGridClient constructs query strings and parses station search results', async () => {
  const seenUrls = [];
  const mockFetch = async (url) => {
    seenUrls.push(String(url));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        api_version: '1.0.0',
        query: 'Mumbai',
        count: 1,
        data: [{ station_code: 'CSMT', station_name: 'Chhatrapati Shivaji Maharaj Terminus' }]
      })
    };
  };

  const client = new RailGridClient({ baseUrl: 'https://example.test/', fetchImpl: mockFetch });
  const result = await client.searchStations('Mumbai', 5);

  assert.equal(seenUrls[0], 'https://example.test/api/v1/stations/search?q=Mumbai&limit=5');
  assert.equal(result.count, 1);
  assert.equal(result.data[0].station_code, 'CSMT');
});

test('RailGridClient throws typed RailGridApiError on 404 responses', async () => {
  const mockFetch = async () => ({
    ok: false,
    status: 404,
    json: async () => ({
      api_version: '1.0.0',
      error: { code: 'STATION_NOT_FOUND', message: 'Station "ZZZZ" does not exist.', status: 404 }
    })
  });

  const client = new RailGridClient({ baseUrl: 'https://example.test', fetchImpl: mockFetch });
  await assert.rejects(
    () => client.getStation('zzzz'),
    (err) => err instanceof RailGridApiError && err.status === 404 && err.code === 'STATION_NOT_FOUND'
  );
});

test('RailGridClient generates direct dataset download URLs', () => {
  const client = new RailGridClient({ baseUrl: 'https://railgridindia.vercel.app' });
  assert.equal(
    client.getDatasetDownloadUrl('stations-csv'),
    'https://railgridindia.vercel.app/api/v1/datasets/stations-csv'
  );
});
