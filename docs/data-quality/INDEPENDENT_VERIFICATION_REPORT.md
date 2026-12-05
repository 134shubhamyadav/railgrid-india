# RailGrid India — Independent Cross-Verification Report

**Audit Executed:** `2026-12-05T06:17:48.624Z`  
**Observed Live Feed Timestamp:** `2026-12-5-7-56-57`  
**Machine-Readable Report:** [`datasets/quality-reports/independent-verification.json`](../../datasets/quality-reports/independent-verification.json)

> **Honesty Scope Notice:** Independent cross-verification was executed against live public Wikidata CC0 (P5696/P625) and live eRail.in 2026 schedule feeds across sampled stations, 25 major national railway hubs, and 120 stratified trains across all zones. Official CRIS/NTES bulk timetable dumps and live IRCTC dynamic fare APIs are not publicly accessible without commercial credentials and therefore are NOT claimed as 100% independently verified.

---

## 1. Independent Station Coordinate Audit (Wikidata CC0 1.0)

- **Reference Source:** Wikidata SPARQL (`wdt:P5696` Indian Railways station code + `wdt:P625` WGS84 coordinates)
- **Stratified Sample Audited:** 288 matched out of 300 queried
- **Agreement Within 1 km:** **97.57%** (281/288)
- **Agreement Within 5 km:** **99.65%** (287/288)
- **Median / P95 Coordinate Offset:** **0 m** / **313 m**
- **Missing Coordinates Enriched from Wikidata CC0:** 4 stations (`ABW`, `DHH`, `FLM`, `NGTG`) + 1 extreme 23.8 km outlier (`OSRA`) repaired via Wikidata CC0.

---

## 2. Spatial State & District Enrichment (GeoJSON Point-in-Polygon)

- **States Enriched (previously null):** **5,359** stations (tagged `state_provenance: GEOJSON_PIP_DERIVED`)
- **Districts Enriched:** **9,735** stations (tagged `district_provenance: GEOJSON_PIP_DERIVED`)
- **Cross-Check Against Pre-Existing Upstream States:** 4,377 checked (**93.79%** exact boundary agreement; residual differences reflect border-district polygon simplification and state reorganizations).

---

## 3. Live 2026 Hub Roster Cross-Verification (25/25 Major National Hubs)

- **Distinct Active Trains Observed Live:** **4,772** (compared against **4,769** catalog records)
- **Pre-Repair Weekly Operating-Day Parity:** **99.77%** (4,758/4,769)
- **Origin/Destination Code Parity:** **99.27%** (4,734/4,769)
- **Live Drift Repairs Applied:** 11 operating-day updates · 51 departure/arrival updates · 3 newly discovered 2026 trains hydrated with full stop timetables.

---

## 4. Stratified Live Stop-by-Stop Route Verification (118 Active Trains Across 18 Zones)

- **Endpoint Match Rate:** **100%**
- **Pre-Repair Exact Stop-Sequence Match Rate:** **97.46%**
- **Pre-Repair Origin Departure Time Match Rate:** **100%**
- **Drifted Routes Repaired Directly from Live Feed:** **3**

---

## 5. Explicit Unverified Scope Disclosures

- Official CRIS/NTES real-time running status and bulk master WTT feeds are not open public downloads; schedule verification reflects live eRail.in 2026 parity rather than direct CRIS authentication.
- Official live IRCTC ticket fares remain 0 records (all 24,007 fares are explicitly classified as ESTIMATED_FARE or APPROXIMATE_FARE).
- Remaining ~173 stations without Wikidata P5696/P625 coordinates remain null rather than fabricated.
