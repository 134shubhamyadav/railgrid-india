# Release & Dataset Publication Process

RailGrid India uses **Semantic Versioning** (`vMAJOR.MINOR.PATCH`) for software releases and **Date Versioning** (`YYYY.MM.DD`) for dataset snapshots.

## 1. Pre-Release Verification (Required)

Run every verification step locally on a clean working tree:

```bash
npm run validate:data          # Must exit 0 (19/19 checks PASS)
npm run verify:manifest        # Must exit 0 (14/14 SHA-256 checksums VERIFIED)
npm run build:release-artifacts # Regenerates datasets/ + dist-releases/railgrid-india.sqlite + checksums.txt
npm run lint                   # Zero TypeScript errors
npm run build                  # Vite production build succeeds
npm test                       # All API v1 & SDK tests pass
```

## 2. Verify SHA-256 Checksums

```bash
sha256sum -c dist-releases/checksums.txt
```

## 3. Publish a GitHub Release (Manual Maintainer Step)

1. Update `CHANGELOG.md` and bump `version` in `package.json` (and `packages/sdk/package.json` if SDK changed).
2. Commit and push to `main`:
   ```bash
   git add .
   git commit -m "release: v2.1.1 (dataset 2026.12.15)"
   git push origin main
   ```
3. Create and push an annotated tag:
   ```bash
   git tag -a v2.1.1 -m "RailGrid India v2.1.1 — Dataset Snapshot 2026.12.15"
   git push origin v2.1.1
   ```
4. Pushing `v*` triggers `.github/workflows/release-datasets.yml`, which independently validates the datasets, builds `railgrid-india.sqlite` + `checksums.txt`, runs `npm test`, and publishes the GitHub Release with attached downloadable artifacts.

## 4. Publish `@railgrid-india/sdk` to npm (Optional Manual Step)

The SDK is prepared in `packages/sdk/` and is **not** automatically published. To publish manually:

```bash
cd packages/sdk
npm run build
npm test
npm login
npm publish --access public
```

## 5. Apply GitHub Repository Metadata & Topics (Manual Maintainer Step)

In **GitHub → Repository Settings (About gear icon)**:
- **Website:** `https://railgridindia.vercel.app/`
- **Description:** `Open-source Indian Railways dataset platform, REST API v1, journey planner, 9,915 stations, 17,551 trains, timetables & geospatial atlas.`
- **Topics:** `indian-railways`, `railway-dataset`, `train-dataset`, `railway-api`, `open-data`, `geospatial-data`, `geojson`, `railway-routing`, `india`, `transportation`, `public-transport`, `railway-stations`
