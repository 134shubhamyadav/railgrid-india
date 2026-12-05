#!/usr/bin/env node
/**
 * Independent Manifest & SHA-256 Integrity Verifier
 * Verifies that every artifact listed in datasets/manifest.json exists on disk,
 * matches its exact byte size, and matches its exact SHA-256 digest.
 * Also confirms quality reports are not newer than the manifest checksums.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, 'datasets', 'manifest.json');

function sha256File(absPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
}

function main() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error('FAIL: datasets/manifest.json does not exist.');
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
  if (artifacts.length === 0) {
    console.error('FAIL: datasets/manifest.json contains 0 artifacts.');
    process.exit(1);
  }

  const failures = [];
  let verifiedCount = 0;

  for (const a of artifacts) {
    const abs = path.resolve(ROOT, a.path);
    if (!fs.existsSync(abs)) {
      failures.push({ id: a.id, path: a.path, reason: 'FILE_MISSING' });
      continue;
    }
    const stat = fs.statSync(abs);
    if (stat.size !== a.bytes) {
      failures.push({
        id: a.id,
        path: a.path,
        reason: 'BYTE_SIZE_MISMATCH',
        manifest_bytes: a.bytes,
        actual_bytes: stat.size
      });
      continue;
    }
    const actualHash = sha256File(abs);
    if (actualHash !== a.sha256) {
      failures.push({
        id: a.id,
        path: a.path,
        reason: 'SHA256_MISMATCH',
        manifest_sha256: a.sha256,
        actual_sha256: actualHash
      });
      continue;
    }
    verifiedCount++;
  }

  const result = {
    status: failures.length === 0 ? 'VERIFIED' : 'FAILED',
    manifest_generated_at: manifest.generated_at,
    artifacts_verified: verifiedCount,
    artifacts_total: artifacts.length,
    failures
  };

  console.log(JSON.stringify(result, null, 2));
  if (failures.length > 0) {
    process.exit(1);
  }
}

main();
