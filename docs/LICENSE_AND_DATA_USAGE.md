# License & Data Usage Policy

> **Critical Legal Distinction:** The **MIT License** in [`LICENSE`](../LICENSE) covers **RailGrid India's source code** (`src/`, `server/`, `server.ts`, `api/`, `scripts/`, `packages/sdk/`). It does **not** automatically grant unrestricted redistribution rights to third-party datasets bundled in this repository.

---

## 1. Software License (MIT)

- **Scope:** All TypeScript, React, Express, SQLite loader, validation scripts, OpenAPI specification, SDK, and build tooling authored for RailGrid India.
- **License:** [MIT License](../LICENSE) — Copyright (c) 2026 Shubham Yadav.
- **Permissions:** Commercial use, modification, distribution, and private use with copyright and license notice.

---

## 2. Dataset Licensing & Third-Party Attribution Matrix

| Dataset / Source | License / Legal Status | Redistribution Guidance | Attribution Required |
| --- | --- | --- | --- |
| **RailGrid India Calculated Outputs** (corridor inference, timetable links, IRCA fare model) | MIT (code-generated) | Permitted under MIT subject to upstream timetable source terms | Cite RailGrid India + non-official disclaimer |
| **Wikidata Station Coordinates (`P5696`/`P625`)** | **CC0 1.0 Universal** | Unrestricted public domain dedication | Recommended (Wikidata contributors) |
| **Ministry of Railways Zones/Divisions & Official Station Codes** | Public factual identifiers | Factual organizational names and station codes are public facts; no official IR endorsement implied | Cite Ministry of Railways / Indian Railways |
| **DataMeet Indian Railways Baseline (`SRC_DATAMEET_RAILWAYS`)** | Community Open Data (`github.com/datameet/railways`) | Permitted with DataMeet attribution; check upstream repository license terms for derivative redistribution | **Required:** Credit DataMeet community |
| **India States & Districts GeoJSON (`SRC_INDIA_ADMIN_GEOJSON`)** | OpenStreetMap / Open Community GeoJSON (ODbL / community terms) | Permitted with attribution; indicative visualization boundaries only (not Survey of India legal borders) | **Required:** Credit OpenStreetMap / GeoHacker contributors |
| **Public 2026 Timetable Index (`SRC_ERAIL_LIVE_2026`)** | **FLAGGED — Third-Party Public Web Index (No Confirmed Open License)** | **Do NOT assume unrestricted commercial redistribution.** Included strictly as an open-source research/educational reference snapshot. Downstream commercial users must independently verify timetable licensing or source feeds directly from authorized Indian Railways/CRIS channels. | Cite original public timetable reference; review Terms of Service before commercial reuse |

---

## 3. API Access Terms & Fair Use

- Public read-only endpoints on `https://railgridindia.vercel.app/api/v1/*` are provided on a **best-effort, as-is basis** with sliding-window rate limits (`120 requests/minute` per IP) to keep free hosting available for everyone.
- Bulk consumers should **download the static dataset files** from [`datasets/`](../datasets/README.md) or GitHub Releases instead of scraping the hosted API.
- RailGrid India is **not affiliated with, endorsed by, or connected to Indian Railways, Ministry of Railways, CRIS, or IRCTC**.
- **No Warranty:** Timetables, coordinates, estimated fares, and modeled seat confirmation odds are informational only. Always verify official schedules on [NTES](https://enquiry.indianrail.gov.in/) and official fares/availability on [IRCTC](https://www.irctc.co.in/).

---

## 4. Takedown & Correction Requests

If you are a rights holder or discover an attribution omission, license concern, or factual error in any bundled dataset, please open a [Dataset Correction issue](../.github/ISSUE_TEMPLATE/dataset_correction.yml) or email **shubhamyadavcodes@gmail.com** for prompt review and removal or remediation.
