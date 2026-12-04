#!/usr/bin/env node
/**
 * Fetches all 36 post-2019 Indian States & UTs district GeoJSON files from
 * udit-001/india-maps-data, normalizes district/state properties, applies
 * Douglas-Peucker simplification (0.0035 deg ~ 350m, 4-decimal WGS84) for fast
 * browser rendering, and writes data/processed/india_districts.geojson.gz.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_GZ = path.join(process.cwd(), 'data', 'processed', 'india_districts.geojson.gz');
const TOL = 0.0035;

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function sqSegDist(p, a, b) {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyDP(points, sqTol) {
  const len = points.length;
  if (len <= 4) return points;
  const markers = new Uint8Array(len);
  markers[0] = 1;
  markers[len - 1] = 1;
  const stack = [[0, len - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let maxSqDist = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const d = sqSegDist(points[i], points[first], points[last]);
      if (d > maxSqDist) {
        index = i;
        maxSqDist = d;
      }
    }
    if (maxSqDist > sqTol && index !== -1) {
      markers[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  const out = [];
  for (let i = 0; i < len; i++) {
    if (markers[i]) out.push(points[i]);
  }
  return out;
}

function simplifyRing(ring, sqTol) {
  if (!Array.isArray(ring) || ring.length < 4) return null;
  const simplified = simplifyDP(ring, sqTol).map(([lng, lat]) => [round4(lng), round4(lat)]);
  // Ensure closed ring with >= 4 vertices
  if (simplified.length < 4) {
    const fallback = ring.slice(0, 4).map(([lng, lat]) => [round4(lng), round4(lat)]);
    if (fallback.length < 4) return null;
    fallback[fallback.length - 1] = [...fallback[0]];
    return fallback;
  }
  const first = simplified[0];
  const last = simplified[simplified.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    simplified.push([first[0], first[1]]);
  }
  return simplified;
}

function simplifyGeometry(geom, sqTol) {
  if (!geom) return null;
  if (geom.type === 'Polygon') {
    const rings = geom.coordinates.map((r) => simplifyRing(r, sqTol)).filter(Boolean);
    if (rings.length === 0) return null;
    return { type: 'Polygon', coordinates: rings };
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates
      .map((poly) => poly.map((r) => simplifyRing(r, sqTol)).filter(Boolean))
      .filter((p) => p.length > 0);
    if (polys.length === 0) return null;
    return polys.length === 1
      ? { type: 'Polygon', coordinates: polys[0] }
      : { type: 'MultiPolygon', coordinates: polys };
  }
  return null;
}

function ringCentroid(ring) {
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { lat: round4((minLat + maxLat) / 2), lng: round4((minLng + maxLng) / 2), area: (maxLng - minLng) * (maxLat - minLat) };
}

function geomLabelPoint(geom) {
  if (geom.type === 'Polygon') return ringCentroid(geom.coordinates[0]);
  if (geom.type === 'MultiPolygon') {
    let best = null;
    for (const p of geom.coordinates) {
      const c = ringCentroid(p[0]);
      if (!best || c.area > best.area) best = c;
    }
    return best || { lat: 22, lng: 79 };
  }
  return { lat: 22, lng: 79 };
}

function titleCase(str) {
  return String(str || '')
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function main() {
  const listRes = await fetch('https://api.github.com/repos/udit-001/india-maps-data/contents/geojson/states', {
    headers: { 'User-Agent': 'railgrid-geo' }
  });
  if (!listRes.ok) throw new Error(`GitHub list failed: ${listRes.status}`);
  const files = (await listRes.json()).filter((f) => f.name.endsWith('.geojson'));
  console.log(`Found ${files.length} Indian state/UT district GeoJSON files.`);

  const sqTol = TOL * TOL;
  const allFeatures = [];
  const statesSeen = new Set();

  for (const f of files) {
    const res = await fetch(f.download_url, { headers: { 'User-Agent': 'railgrid-geo' } });
    if (!res.ok) {
      console.warn(`Failed ${f.name}: ${res.status}`);
      continue;
    }
    const fc = await res.json();
    const fallbackState = titleCase(f.name.replace(/\.geojson$/, ''));

    for (const feat of fc.features || []) {
      const p = feat.properties || {};
      const districtName = String(
        p.district || p.DISTRICT || p.dtname || p.NAME_2 || p.name || p.Dist_Name || ''
      ).trim();
      const stateName = String(
        p.st_nm || p.ST_NM || p.STATE || p.state || p.NAME_1 || fallbackState
      ).trim();
      const simpleGeom = simplifyGeometry(feat.geometry, sqTol);
      if (!simpleGeom) continue;
      const pt = geomLabelPoint(simpleGeom);
      statesSeen.add(stateName);
      allFeatures.push({
        type: 'Feature',
        properties: {
          district_name: districtName || stateName,
          state_name: stateName,
          label_lat: pt.lat,
          label_lng: pt.lng
        },
        geometry: simpleGeom
      });
    }
  }

  const outFc = {
    type: 'FeatureCollection',
    metadata: {
      source: 'udit-001/india-maps-data (post-2019 36 States & UTs district boundaries)',
      simplification_deg: TOL,
      crs: 'WGS84 (EPSG:4326)',
      state_count: statesSeen.size,
      district_count: allFeatures.length,
      generated_at: new Date().toISOString()
    },
    features: allFeatures
  };

  const rawJson = JSON.stringify(outFc);
  const gz = zlib.gzipSync(Buffer.from(rawJson), { level: 9 });
  fs.writeFileSync(OUT_GZ, gz);
  console.log(
    `Wrote ${OUT_GZ}: ${allFeatures.length} districts across ${statesSeen.size} states/UTs | raw ${(rawJson.length / 1024).toFixed(1)} KB | gzip ${(gz.length / 1024).toFixed(1)} KB`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
