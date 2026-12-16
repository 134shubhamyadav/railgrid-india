# Contributing to RailGrid India

Thank you for helping make Indian Railways open data more accurate, transparent, and accessible to developers, researchers, and commuters.

## Core Data Integrity Rules (Non-Negotiable)

1. **Never fabricate railway fields.** Leave unverified coordinates, states, divisions, or fares as `null` rather than guessing.
2. **Cite verifiable public references.** Every station, coordinate, or timetable correction PR or issue must reference a verifiable source (official Indian Railways / CRIS notice, Wikidata QID, OpenStreetMap node, or published public timetable).
3. **Preserve geospatial distinctions.** Never present timetable-reconstructed links (`physical_track_verified: false`) as surveyed railway track centerlines.
4. **Preserve fare honesty.** Never label IRCA telescopic estimates (`ESTIMATED_FARE`) or reference fares (`APPROXIMATE_FARE`) as official live IRCTC fares.
5. **Preserve backward compatibility.** Do not make breaking changes to existing `/api/*` or `/api/v1/*` response shapes without versioning.

## Ways to Contribute

- **Report a data error:** Use our structured issue templates for [missing stations](.github/ISSUE_TEMPLATE/missing_station.yml), [incorrect coordinates](.github/ISSUE_TEMPLATE/incorrect_coordinates.yml), [timetable errors](.github/ISSUE_TEMPLATE/incorrect_timetable.yml), or [general dataset corrections](.github/ISSUE_TEMPLATE/dataset_correction.yml).
- **Improve code, API, or SDK:** Open a pull request against `main` with tests.
- **Improve documentation or examples:** Fix schema descriptions, OpenAPI definitions, or add language examples under `examples/`.

## Local Development Workflow

```bash
git clone https://github.com/134shubhamyadav/railgrid-india-2.git
cd railgrid-india-2
npm install
npm run dev
```

## Mandatory Pre-PR Verification

Run all checks locally before opening a Pull Request:

```bash
npm run validate:data      # Runs 12 automated dataset integrity checks
npm run build:datasets     # Regenerates datasets/ artifacts & SHA-256 manifest (if data changed)
npm run lint               # TypeScript strict typecheck
npm run build              # Production Vite frontend build
npm test                   # Automated REST API v1 & SDK tests
```

## Maintainer Contact

- **Maintainer:** Shubham Yadav (Mumbai, India)
- **Email:** shubhamyadavcodes@gmail.com
- **GitHub:** https://github.com/134shubhamyadav/railgrid-india-2
