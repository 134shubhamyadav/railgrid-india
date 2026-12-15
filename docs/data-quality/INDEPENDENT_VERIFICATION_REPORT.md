# RailGrid India — Independent Cross-Verification Report

**Audit Executed:** `2026-12-15T15:55:50.969Z`  
**Observed Live Feed Timestamp:** `2026-12-15-21-24-22`  
**Machine-Readable Report:** [`datasets/quality-reports/independent-verification.json`](../../datasets/quality-reports/independent-verification.json)

> **Honesty Scope Notice:** Independent cross-verification was executed against live public Wikidata CC0 (P5696/P625) and live eRail.in 2026 schedule feeds across sampled stations, 25 major national railway hubs, and 120 stratified trains across all zones. Official CRIS/NTES bulk timetable dumps and live IRCTC dynamic fare APIs are not publicly accessible without commercial credentials and therefore are NOT claimed as 100% independently verified.

---

## 1. Independent Station Coordinate Audit (Wikidata CC0 1.0)

- **Reference Source:** Wikidata SPARQL (`wdt:P5696` Indian Railways station code + `wdt:P625` WGS84 coordinates)
- **Stratified Sample Audited:** 230 matched out of 300 queried
- **Agreement Within 1 km:** **97.39%** (224/230)
- **Agreement Within 5 km:** **99.57%** (229/230)
- **Median / P95 Coordinate Offset:** **0 m** / **322 m**
- **Run-Level Wikidata CC0 Enrichments / Outlier Repairs:** 0 newly enriched missing coordinates · 0 >15 km outliers repaired in this pass (cumulative Wikidata CC0 verified records preserved in station master).

---

## 2. Spatial State & District Enrichment (GeoJSON Point-in-Polygon)

- **States Enriched (previously null):** **0** stations (tagged `state_provenance: GEOJSON_PIP_DERIVED`)
- **Districts Enriched:** **0** stations (tagged `district_provenance: GEOJSON_PIP_DERIVED`)
- **Cross-Check Against Pre-Existing Upstream States:** 9,736 checked (**97.21%** exact boundary agreement; residual differences reflect border-district polygon simplification and state reorganizations).

---

## 3. Live 2026 Hub Roster Cross-Verification (25/25 Major National Hubs)

- **Distinct Active Trains Observed Live:** **4,795** (compared against **4,795** catalog records)
- **Pre-Repair Weekly Operating-Day Parity:** **100%** (4,795/4,795)
- **Origin/Destination Code Parity:** **98.54%** (4,725/4,795)
- **Live Drift Repairs Applied:** 0 operating-day updates · 0 departure/arrival updates · 0 newly discovered 2026 trains hydrated with full stop timetables.

---

## 4. Stratified Live Stop-by-Stop Route Verification (118 Active Trains Across 18 Zones)

- **Endpoint Match Rate:** **97.46%**
- **Pre-Repair Exact Stop-Sequence Match Rate:** **97.46%**
- **Pre-Repair Origin Departure Time Match Rate:** **98.31%**
- **Drifted Routes Repaired Directly from Live Feed:** **3**

---

## 5. Explicit Unverified Scope Disclosures

- Official CRIS/NTES real-time running status and bulk master WTT feeds are not open public downloads; schedule verification reflects live eRail.in 2026 parity rather than direct CRIS authentication.
- Official live IRCTC ticket fares remain 0 records (all 24,007 fares are explicitly classified as ESTIMATED_FARE or APPROXIMATE_FARE).
- Remaining ~173 stations without Wikidata P5696/P625 coordinates remain null rather than fabricated.
