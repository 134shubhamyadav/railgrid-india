import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.API_V1_RATE_LIMIT = '500';

const { app } = await import('../server.ts');
const { computeQuickFareEstimate } = await import('../server/services/quickFareCalculatorService.ts');
const { computeOfficialTatkalCharge } = await import('../server/services/fareForecastService.ts');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('computeOfficialTatkalCharge follows IR rules (null for 1A, bounded caps for AC/SL/2S)', () => {
  assert.equal(computeOfficialTatkalCharge('1A', 3000), null);
  assert.equal(computeOfficialTatkalCharge('SL', 500), 150); // 30% of 500 = 150, within [100..200]
  assert.equal(computeOfficialTatkalCharge('SL', 1200), 200); // capped at 200
  assert.equal(computeOfficialTatkalCharge('3A', 1500), 400); // 30% = 450 -> capped at 400
  assert.equal(computeOfficialTatkalCharge('2A', 2000), 500); // 30% = 600 -> capped at 500
});

test('GET /api/fares/quick-estimate resolves real MMCT->NDLS distance and computes Flexi-Fare + group totals', async () => {
  const earlyRes = await fetch(
    `${baseUrl}/api/fares/quick-estimate?from=MMCT&to=NDLS&category=RAJDHANI&quota=GN&passengers=3&daysAhead=60`
  );
  assert.equal(earlyRes.status, 200);
  const early = await earlyRes.json();
  assert.equal(early.from_station.code, 'MMCT');
  assert.equal(early.to_station.code, 'NDLS');
  assert.equal(early.distance_source, 'DIRECT_TRAIN_TIMETABLE');
  assert.ok(early.resolved_distance_km > 1000 && early.resolved_distance_km < 1800);
  assert.equal(early.passengers, 3);

  const early3A = early.classes.find((c) => c.class_code === '3A');
  const early1A = early.classes.find((c) => c.class_code === '1A');
  assert.ok(early3A && early1A);
  assert.equal(early3A.group_total, early3A.per_passenger_total * 3);
  assert.equal(early1A.tatkal_applicable, false);
  assert.equal(early1A.flexi_applicable, false);

  // Close-in booking (2 days ahead) triggers 40% Flexi-Fare on 3A/2A but leaves 1A unchanged
  const lateRes = await fetch(
    `${baseUrl}/api/fares/quick-estimate?from=MMCT&to=NDLS&category=RAJDHANI&quota=GN&passengers=1&daysAhead=2`
  );
  assert.equal(lateRes.status, 200);
  const late = await lateRes.json();
  const late3A = late.classes.find((c) => c.class_code === '3A');
  const late1A = late.classes.find((c) => c.class_code === '1A');
  assert.ok(late3A.per_passenger_total > early3A.per_passenger_total);
  assert.equal(late1A.per_passenger_total, early1A.per_passenger_total);
});

test('GET /api/fares/quick-estimate supports Vande Bharat chair classes and Tatkal surcharge', async () => {
  const res = await fetch(
    `${baseUrl}/api/fares/quick-estimate?distanceKm=420&category=VANDE_BHARAT&quota=TQ&passengers=2&daysAhead=1`
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(
    body.classes.map((c) => c.class_code),
    ['EC', 'CC']
  );
  for (const row of body.classes) {
    assert.ok(row.gst_charge > 0);
    assert.ok(row.quota_adjustment > 0);
    assert.equal(row.group_total, row.per_passenger_total * 2);
  }
});

test('computeQuickFareEstimate unit behavior handles geodesic fallback and manual distance override', () => {
  const stationByCode = new Map([
    [
      'AAA',
      { station_code: 'AAA', station_name: 'Station Alpha', railway_zone_code: 'NR', latitude: 28.6, longitude: 77.2 }
    ],
    [
      'BBB',
      { station_code: 'BBB', station_name: 'Station Beta', railway_zone_code: 'WR', latitude: 19.0, longitude: 72.8 }
    ]
  ]);

  const geodesic = computeQuickFareEstimate(
    {
      fromCode: 'AAA',
      toCode: 'BBB',
      manualDist: 200,
      manualOverride: false,
      category: 'SUPERFAST',
      quota: 'CURR',
      passengers: 1,
      daysAhead: 0
    },
    {
      stationByCode,
      trainByNumber: new Map(),
      trainsAtStation: new Map(),
      routesByTrain: {},
      expandStationAliases: (c) => [c],
      haversineKm: () => 1150
    }
  );
  assert.equal(geodesic.distance_source, 'GEODESIC_RAIL_ESTIMATE');
  assert.equal(geodesic.resolved_distance_km, Math.round(1150 * 1.24));
  assert.ok(geodesic.classes.every((c) => c.quota_adjustment < 0));
});

test('GET /api/trains/12951/fare-forecast returns dynamic confirmation odds and forecast horizon', async () => {
  const res = await fetch(`${baseUrl}/api/trains/12951/fare-forecast?daysAhead=5&quota=TQ`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.train_number, '12951');
  assert.ok(Array.isArray(body.classes) && body.classes.length >= 1);
  for (const cls of body.classes) {
    assert.ok(cls.confirmation_chance_pct >= 0 && cls.confirmation_chance_pct <= 100);
  }
});

test('Fare regression audit across benchmark routes obeys IRCA class ordering, monotonic distance scaling, and Tatkal rules', async () => {
  const benchmarks = [
    { from: 'MMCT', to: 'NDLS', category: 'RAJDHANI', minKm: 1300, maxKm: 1450 },
    { from: 'NDLS', to: 'HWH', category: 'RAJDHANI', minKm: 1400, maxKm: 1550 },
    { from: 'CSMT', to: 'MAO', category: 'SUPERFAST', minKm: 550, maxKm: 820 }
  ];

  const byRoute = {};
  for (const b of benchmarks) {
    const res = await fetch(
      `${baseUrl}/api/fares/quick-estimate?from=${b.from}&to=${b.to}&category=${b.category}&quota=GN&passengers=1`
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(
      data.resolved_distance_km >= b.minKm && data.resolved_distance_km <= b.maxKm,
      `${b.from}->${b.to} distance ${data.resolved_distance_km}km outside [${b.minKm}, ${b.maxKm}]`
    );
    assert.ok(data.tariff_note && data.distance_source, 'Modeled fare response must declare tariff_note and distance_source provenance');

    const map = Object.fromEntries(data.classes.map((c) => [c.class_code, c.per_passenger_total]));
    if (map['1A'] && map['2A'] && map['3A']) {
      assert.ok(map['1A'] > map['2A'] && map['2A'] > map['3A'], `${b.from}->${b.to} AC hierarchy violated`);
    }
    if (map['3A'] && map['SL'] && map['2S']) {
      assert.ok(map['3A'] > map['SL'] && map['SL'] > map['2S'], `${b.from}->${b.to} SL/2S hierarchy violated`);
    }
    byRoute[`${b.from}-${b.to}`] = { dist: data.resolved_distance_km, map };
  }

  // Longer route (NDLS->HWH ~1450km) should cost >= shorter route (CSMT->MAO ~760km) in 3A
  assert.ok(
    byRoute['NDLS-HWH'].map['3A'] >= byRoute['CSMT-MAO'].map['3A'],
    'Expected longer route 3A fare to exceed shorter route 3A fare'
  );

  // Verify Tatkal surcharge strictly respects IRCA caps and excludes 1A
  const tqRes = await fetch(
    `${baseUrl}/api/fares/quick-estimate?from=MMCT&to=NDLS&category=SUPERFAST&quota=TQ&passengers=1`
  );
  assert.equal(tqRes.status, 200);
  const tqBody = await tqRes.json();
  const oneA = tqBody.classes.find((c) => c.class_code === '1A');
  const threeA = tqBody.classes.find((c) => c.class_code === '3A');
  if (oneA) assert.equal(oneA.quota_adjustment, 0, '1A must not incur Tatkal surcharge');
  if (threeA) assert.ok(threeA.quota_adjustment > 0 && threeA.quota_adjustment <= 400, '3A Tatkal cap <= 400');
});
