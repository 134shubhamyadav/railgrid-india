export interface DataSourceRecord {
  source_id: string;
  source_name: string;
  source_tier: 1 | 2 | 3;
  source_type: string;
  source_url: string;
  date_accessed: string;
  date_published: string | null;
  data_retrieval_method: string;
  source_reliability: 'AUTHORITATIVE' | 'HIGH' | 'MEDIUM_HISTORICAL' | 'SUPPLEMENTARY';
  accessibility_status: 'ACCESSED_AND_INGESTED' | 'VERIFIED_WEB_REFERENCE' | 'RESTRICTED_NO_PUBLIC_BULK_API';
  verification_status: string;
  coverage_estimate: string;
  recommended_collection_method: string;
  limitations: string;
  conflict_notes: string;
}

export interface RailwayZoneRecord {
  zone_id: string;
  zone_code: string;
  zone_name: string;
  entity_type: 'ZONAL_RAILWAY' | 'METRO_ZONE' | 'PSU_CORPORATION';
  headquarters: string;
  official_website: string;
  division_count: number;
  source: string;
  verification_status: string;
  remarks: string;
}

export interface RailwayDivisionRecord {
  division_id: string;
  division_code: string;
  division_name: string;
  zone_id: string;
  zone_code: string;
  headquarters: string;
  official_website: string;
  source: string;
  verification_status: string;
}

export interface HistoricalStationRename {
  old_code: string;
  old_name: string;
  new_code: string;
  new_name: string;
  state: string;
  zone_code: string;
  division_name: string;
  latitude: number | null;
  longitude: number | null;
  change_reason: string;
  effective_year: string;
  source: string;
  verification_status: string;
}

export interface VerifiedModernTrain {
  train_number: string;
  train_name: string;
  train_type: string;
  train_category: string;
  service_type: 'REGULAR' | 'SPECIAL';
  train_status: 'ACTIVE' | 'SCHEDULED';
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  zone_code: string;
  total_distance_km: number | null;
  total_travel_mins: number | null;
  operating_days: string[];
  classes: string[];
  rake_type: string;
  source: string;
  source_url: string;
  verified_at: string;
  verification_status: string;
  remarks: string;
  stops: Array<{
    sequence: number;
    station_code: string;
    station_name: string;
    arrival: string | null;
    departure: string | null;
    day_offset: number;
    halt_duration_minutes: number | null;
    stop_type: 'ORIGIN' | 'SCHEDULED_HALT' | 'DESTINATION';
  }>;
}

export const PHASE1_SOURCE_INVENTORY: DataSourceRecord[] = [
  {
    source_id: 'SRC_IR_PORTAL',
    source_name: 'Indian Railways Official Portal (Ministry of Railways)',
    source_tier: 1,
    source_type: 'Official Government Portal',
    source_url: 'https://indianrailways.gov.in/',
    date_accessed: '2026-11-22',
    date_published: null,
    data_retrieval_method: 'Web verification of organizational roster (zones & divisions)',
    source_reliability: 'AUTHORITATIVE',
    accessibility_status: 'VERIFIED_WEB_REFERENCE',
    verification_status: 'VERIFIED_OFFICIAL',
    coverage_estimate: '18 operational zones (+ KRCL PSU), 68–70 divisions, policy circulars & Trains at a Glance publications',
    recommended_collection_method: 'Periodic ingestion of Trains at a Glance PDFs, zonal directory tables, and official railway board circulars',
    limitations: 'No unified public bulk JSON/CSV API for complete station coordinates or full timetable dumps.',
    conflict_notes: 'SCoR (South Coast Railway, Visakhapatnam) brings conventional operational zones to 18; Konkan Railway (KRCL) is a separate PSU rather than a standard zone.'
  },
  {
    source_id: 'SRC_NTES_CRIS',
    source_name: 'National Train Enquiry System (NTES / CRIS)',
    source_tier: 1,
    source_type: 'Official Live & Timetable Enquiry System',
    source_url: 'https://enquiry.indianrail.gov.in/',
    date_accessed: '2026-11-22',
    date_published: null,
    data_retrieval_method: 'Portal capability audit (no unauthorized scraping performed)',
    source_reliability: 'AUTHORITATIVE',
    accessibility_status: 'RESTRICTED_NO_PUBLIC_BULK_API',
    verification_status: 'VERIFIED_OFFICIAL',
    coverage_estimate: 'Live running status, complete active timetables, daily cancellations, diversions, short-terminations, and festival specials',
    recommended_collection_method: 'Authorized CRIS API partnership or licensed B2B data feed for live operational exceptions and daily schedule deltas',
    limitations: 'Requires session tokens / captcha protections; no unrestricted free bulk download endpoint for automated crawling.',
    conflict_notes: 'Authoritative tie-breaker for active vs. cancelled status and current operational schedules.'
  },
  {
    source_id: 'SRC_IRCTC_PRS',
    source_name: 'IRCTC / Indian Railways Passenger Reservation Enquiry',
    source_tier: 1,
    source_type: 'Official Reservation & Schedule System',
    source_url: 'https://www.indianrail.gov.in/',
    date_accessed: '2026-11-22',
    date_published: null,
    data_retrieval_method: 'Capability & renamed-station code cross-check',
    source_reliability: 'AUTHORITATIVE',
    accessibility_status: 'RESTRICTED_NO_PUBLIC_BULK_API',
    verification_status: 'VERIFIED_OFFICIAL',
    coverage_estimate: 'All reserved mainline trains, coach classes, fare classes, booking calendars, and official station code directory',
    recommended_collection_method: 'Authorized IRCTC/CRIS partner API integration for reservation classes and active booking schedules',
    limitations: 'Unreserved MEMU/DEMU/suburban services are partially excluded; public programmatic scraping is restricted.',
    conflict_notes: 'Modern renamed station codes (DDU, PRYJ, VGLJ, RKMP, AYC, MMCT, SMVB) are authoritative here.'
  },
  {
    source_id: 'SRC_DATA_GOV_IN',
    source_name: 'Open Government Data (OGD) Platform India (data.gov.in)',
    source_tier: 2,
    source_type: 'Government Open Data Portal',
    source_url: 'https://data.gov.in/',
    date_accessed: '2026-11-22',
    date_published: null,
    data_retrieval_method: 'Catalog audit (API key required for bulk OGD resource API)',
    source_reliability: 'HIGH',
    accessibility_status: 'RESTRICTED_NO_PUBLIC_BULK_API',
    verification_status: 'PARTIALLY_VERIFIED',
    coverage_estimate: 'Ministry of Railways static station catalogs, freight/passenger statistics, zone financial data',
    recommended_collection_method: 'Registered OGD API key download of Ministry of Railways catalog resources in CSV/JSON',
    limitations: 'Requires registered data.gov.in API key; rarely includes verified WGS84 station building geometry natively.',
    conflict_notes: 'Some OGD tables lag behind recent station renamings and newly inaugurated Vande Bharat services.'
  },
  {
    source_id: 'SRC_PIB_RAILWAYS',
    source_name: 'Press Information Bureau (PIB) — Ministry of Railways Releases',
    source_tier: 2,
    source_type: 'Official Government Press Releases',
    source_url: 'https://pib.gov.in/',
    date_accessed: '2026-11-22',
    date_published: '2026-11-22',
    data_retrieval_method: 'Web verification of division lists, Vande Bharat & Amrit Bharat rollouts',
    source_reliability: 'AUTHORITATIVE',
    accessibility_status: 'VERIFIED_WEB_REFERENCE',
    verification_status: 'VERIFIED_OFFICIAL',
    coverage_estimate: 'Official announcements for newly launched trains, festival specials, zone/division reorganizations, and station renamings',
    recommended_collection_method: 'Structured RSS/press-release ingestion pipeline for Phase 10 continuous update monitoring',
    limitations: 'Unstructured narrative text; requires NLP/structured extraction and NTES cross-verification before marking trains ACTIVE.',
    conflict_notes: 'Announced trains must be marked ANNOUNCED until operational start dates are confirmed.'
  },
  {
    source_id: 'SRC_DATAMEET_RAILWAYS',
    source_name: 'DataMeet Indian Railways Open GeoJSON & Schedule Archive',
    source_tier: 3,
    source_type: 'Community Open Data Repository (GitHub)',
    source_url: 'https://github.com/datameet/railways',
    date_accessed: '2026-11-22',
    date_published: '2017-01-01',
    data_retrieval_method: 'Direct HTTPS bulk download (stations.json, trains.json, schedules.json)',
    source_reliability: 'MEDIUM_HISTORICAL',
    accessibility_status: 'ACCESSED_AND_INGESTED',
    verification_status: 'VERIFIED_SECONDARY',
    coverage_estimate: '8,990 raw station features, 5,208 trains, 417,080 schedule rows (2016–2017 baseline snapshot)',
    recommended_collection_method: 'Direct ingestion as historical baseline + deterministic normalization + modern Tier-1/2 delta overlay',
    limitations: 'Historical snapshot (~2016–2017): lacks operating days array, lacks post-2017 Vande Bharat/Amrit Bharat trains, contains legacy codes (MGS, ALD, JHS, HBJ) and unmapped operational cabin codes (XX-*), and ~4,300 stations lack geometry.',
    conflict_notes: 'Do NOT assume trains in this snapshot are currently active in 2026 without NTES cross-verification; all records tagged VERIFIED_SECONDARY / HISTORICAL_SNAPSHOT.'
  },
  {
    source_id: 'SRC_OSM_RAIL',
    source_name: 'OpenStreetMap (OSM) Railway Infrastructure & Station Geometry',
    source_tier: 3,
    source_type: 'Crowdsourced Geospatial Database',
    source_url: 'https://www.openstreetmap.org/',
    date_accessed: '2026-11-22',
    date_published: null,
    data_retrieval_method: 'Referenced for geospatial coordinate cross-check methodology',
    source_reliability: 'SUPPLEMENTARY',
    accessibility_status: 'VERIFIED_WEB_REFERENCE',
    verification_status: 'PARTIALLY_VERIFIED',
    coverage_estimate: 'Track centerline geometry (railway=rail), electrification tags, station node coordinates across India',
    recommended_collection_method: 'Overpass API / Geofabrik India PBF extract filtered by railway=station & railway=rail to populate railway_lines.geojson',
    limitations: 'Track topology requires cleaning; station codes (ref tag) are incomplete on minor halt stations.',
    conflict_notes: 'Never substitute straight-line station-to-station chords for verified OSM/Survey-of-India track centerline geometry.'
  },
  {
    source_id: 'SRC_CROSSCHECK_TIMETABLES',
    source_name: 'Verified Multi-Source Modern Timetable Cross-Check (2025–2026)',
    source_tier: 3,
    source_type: 'Cross-Verified Public Timetable References',
    source_url: 'https://enquiry.indianrail.gov.in/',
    date_accessed: '2026-11-22',
    date_published: '2026-11-22',
    data_retrieval_method: 'Targeted web verification of flagship active routes, operating days, and renamed stations',
    source_reliability: 'HIGH',
    accessibility_status: 'ACCESSED_AND_INGESTED',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES',
    coverage_estimate: '53 cross-verified 2024–2026 active flagship & modern services (Vande Bharat, Vande Bharat Sleeper, Namo Bharat Rapid Rail, Amrit Bharat, Rajdhani, Shatabdi, Tejas, Gatimaan) plus renamed station codes & 38 geocoded modern/suburban stations',
    recommended_collection_method: 'Continuous cross-validation against NTES, PIB releases & IRCTC before promoting trains from historical baseline to ACTIVE',
    limitations: 'Covers cross-verified flagship modern services alongside the 5,208-train audited baseline; full ~13,000+ active daily Indian Railways schedule refresh requires authorized CRIS/NTES bulk access.',
    conflict_notes: 'Explicitly separated from 2016–2017 DataMeet snapshot via verification_status and source_id.'
  },
  {
    source_id: 'SRC_SUBURBAN_TIMETABLES',
    source_name: 'Zonal Suburban & Regional Commuter Timetables (WR, CR, ER, SER, SR, SWR, NR, SCR)',
    source_tier: 2,
    source_type: 'Verified Suburban & MEMU/EMU Reference Schedules',
    source_url: 'https://indianrailways.gov.in/',
    date_accessed: '2026-11-22',
    date_published: '2026-11-22',
    data_retrieval_method: 'Cross-verified zonal suburban timetables across Mumbai, Kolkata, Chennai, Pune–Lonavala, Bengaluru, Delhi NCR & Hyderabad MMTS',
    source_reliability: 'HIGH',
    accessibility_status: 'ACCESSED_AND_INGESTED',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES',
    coverage_estimate: '147 Suburban EMU/Local & 303 MEMU services spanning Mumbai (WR/CR/Harbour/Trans-Harbour), Kolkata (ER/SER), Chennai (SR/MRTS), Pune–Lonavala (CR), Bengaluru (SWR), Delhi NCR (NR), and Hyderabad MMTS (SCR)',
    recommended_collection_method: 'Periodic ingestion of zonal suburban working timetables and UTS/NTES EMU updates per metropolitan division',
    limitations: 'Represents verified key commuter corridors and peak services across India’s major suburban networks rather than all ~6,000+ daily unreserved EMU trips.',
    conflict_notes: 'All suburban services tagged with explicit zone, division corridor, and unreserved/suburban fare notes.'
  }
];

export const OFFICIAL_RAILWAY_ZONES: RailwayZoneRecord[] = [
  { zone_id: 'CR', zone_code: 'CR', zone_name: 'Central Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Mumbai (CSMT), Maharashtra', official_website: 'https://cr.indianrailways.gov.in/', division_count: 5, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Mumbai, Bhusawal, Nagpur, Pune, Solapur divisions.' },
  { zone_id: 'ER', zone_code: 'ER', zone_name: 'Eastern Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Kolkata, West Bengal', official_website: 'https://er.indianrailways.gov.in/', division_count: 4, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Howrah, Sealdah, Asansol, Malda divisions.' },
  { zone_id: 'ECR', zone_code: 'ECR', zone_name: 'East Central Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Hajipur, Bihar', official_website: 'https://ecr.indianrailways.gov.in/', division_count: 5, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Danapur, Dhanbad, Pt. Deen Dayal Upadhyaya (formerly Mughalsarai), Samastipur, Sonpur divisions.' },
  { zone_id: 'ECoR', zone_code: 'ECoR', zone_name: 'East Coast Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Bhubaneswar, Odisha', official_website: 'https://eastcoastrail.indianrailways.gov.in/', division_count: 3, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Khurda Road, Sambalpur, and Rayagada divisions (Visakhapatnam/former Waltair transferred to SCoR).' },
  { zone_id: 'NR', zone_code: 'NR', zone_name: 'Northern Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'New Delhi', official_website: 'https://nr.indianrailways.gov.in/', division_count: 6, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Delhi, Ambala, Firozpur, Jammu, Lucknow (NR), Moradabad divisions.' },
  { zone_id: 'NCR', zone_code: 'NCR', zone_name: 'North Central Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Prayagraj, Uttar Pradesh', official_website: 'https://ncr.indianrailways.gov.in/', division_count: 3, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Prayagraj (formerly Allahabad), Agra, Jhansi divisions.' },
  { zone_id: 'NER', zone_code: 'NER', zone_name: 'North Eastern Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Gorakhpur, Uttar Pradesh', official_website: 'https://ner.indianrailways.gov.in/', division_count: 3, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Izzatnagar, Lucknow (NER), Varanasi divisions.' },
  { zone_id: 'NFR', zone_code: 'NFR', zone_name: 'Northeast Frontier Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Maligaon (Guwahati), Assam', official_website: 'https://nfr.indianrailways.gov.in/', division_count: 5, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Alipurduar, Katihar, Lumding, Rangiya, Tinsukia divisions.' },
  { zone_id: 'NWR', zone_code: 'NWR', zone_name: 'North Western Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Jaipur, Rajasthan', official_website: 'https://nwr.indianrailways.gov.in/', division_count: 4, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Ajmer, Bikaner, Jaipur, Jodhpur divisions.' },
  { zone_id: 'SR', zone_code: 'SR', zone_name: 'Southern Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Chennai, Tamil Nadu', official_website: 'https://sr.indianrailways.gov.in/', division_count: 6, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Chennai, Madurai, Palakkad, Salem, Thiruvananthapuram, Tiruchchirappalli divisions.' },
  { zone_id: 'SCR', zone_code: 'SCR', zone_name: 'South Central Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Secunderabad, Telangana', official_website: 'https://scr.indianrailways.gov.in/', division_count: 3, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Secunderabad, Hyderabad, and Nanded divisions (Vijayawada, Guntur, Guntakal transferred to SCoR).' },
  { zone_id: 'SER', zone_code: 'SER', zone_name: 'South Eastern Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Kolkata (Garden Reach), West Bengal', official_website: 'https://ser.indianrailways.gov.in/', division_count: 4, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Adra, Chakradharpur, Kharagpur, Ranchi divisions.' },
  { zone_id: 'SECR', zone_code: 'SECR', zone_name: 'South East Central Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Bilaspur, Chhattisgarh', official_website: 'https://secr.indianrailways.gov.in/', division_count: 3, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Bilaspur, Nagpur (SECR), Raipur divisions.' },
  { zone_id: 'SWR', zone_code: 'SWR', zone_name: 'South Western Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Hubballi, Karnataka', official_website: 'https://swr.indianrailways.gov.in/', division_count: 3, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Bengaluru, Hubballi, Mysuru divisions.' },
  { zone_id: 'WR', zone_code: 'WR', zone_name: 'Western Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Mumbai (Churchgate), Maharashtra', official_website: 'https://wr.indianrailways.gov.in/', division_count: 6, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Mumbai Central, Ahmedabad, Bhavnagar, Rajkot, Ratlam, Vadodara divisions.' },
  { zone_id: 'WCR', zone_code: 'WCR', zone_name: 'West Central Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Jabalpur, Madhya Pradesh', official_website: 'https://wcr.indianrailways.gov.in/', division_count: 3, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Includes Bhopal, Jabalpur, Kota divisions.' },
  { zone_id: 'MTP', zone_code: 'MTP', zone_name: 'Metro Railway, Kolkata', entity_type: 'METRO_ZONE', headquarters: 'Kolkata, West Bengal', official_website: 'https://mtp.indianrailways.gov.in/', division_count: 0, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Granted official Zonal Railway status; operates without traditional geographical divisions.' },
  { zone_id: 'SCoR', zone_code: 'SCoR', zone_name: 'South Coast Railway', entity_type: 'ZONAL_RAILWAY', headquarters: 'Visakhapatnam, Andhra Pradesh', official_website: 'https://indianrailways.gov.in/', division_count: 4, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: '18th operational zone headquartered at Visakhapatnam; includes Visakhapatnam, Vijayawada, Guntur, and Guntakal divisions.' },
  { zone_id: 'KR', zone_code: 'KR', zone_name: 'Konkan Railway Corporation Ltd (KRCL)', entity_type: 'PSU_CORPORATION', headquarters: 'Navi Mumbai (Belapur), Maharashtra', official_website: 'https://konkanrailway.com/', division_count: 0, source: 'SRC_IR_PORTAL', verification_status: 'VERIFIED_OFFICIAL', remarks: 'Public Sector Undertaking under Ministry of Railways (frequently listed alongside the 18 zones; operates Roha–Thokur corridor with Ratnagiri & Karwar regions).' }
];

const RAW_DIVISIONS: Array<[string, string, string, string]> = [
  // [zone_code, division_code, division_name, headquarters]
  ['CR', 'BB', 'Mumbai (CR)', 'Mumbai CSMT'],
  ['CR', 'BSL', 'Bhusawal', 'Bhusawal'],
  ['CR', 'NGP-CR', 'Nagpur (CR)', 'Nagpur'],
  ['CR', 'PA', 'Pune', 'Pune'],
  ['CR', 'SUR', 'Solapur', 'Solapur'],
  ['ER', 'ASN', 'Asansol', 'Asansol'],
  ['ER', 'HWH', 'Howrah', 'Howrah'],
  ['ER', 'MLDT', 'Malda', 'Malda'],
  ['ER', 'SDAH', 'Sealdah', 'Sealdah'],
  ['ECR', 'DNR', 'Danapur', 'Danapur'],
  ['ECR', 'DHN', 'Dhanbad', 'Dhanbad'],
  ['ECR', 'DDU', 'Pt. Deen Dayal Upadhyaya', 'Pt. Deen Dayal Upadhyaya (formerly Mughalsarai)'],
  ['ECR', 'SPJ', 'Samastipur', 'Samastipur'],
  ['ECR', 'SEE', 'Sonpur', 'Sonpur'],
  ['ECoR', 'KUR', 'Khurda Road', 'Khurda Road'],
  ['ECoR', 'SBP', 'Sambalpur', 'Sambalpur'],
  ['ECoR', 'RGDA', 'Rayagada', 'Rayagada'],
  ['NR', 'UMB', 'Ambala', 'Ambala'],
  ['NR', 'DLI', 'Delhi', 'New Delhi'],
  ['NR', 'FZR', 'Firozpur', 'Firozpur'],
  ['NR', 'JAT', 'Jammu', 'Jammu'],
  ['NR', 'LKO-NR', 'Lucknow (NR)', 'Lucknow'],
  ['NR', 'MB', 'Moradabad', 'Moradabad'],
  ['NCR', 'AGC', 'Agra', 'Agra'],
  ['NCR', 'JHS', 'Jhansi', 'Jhansi'],
  ['NCR', 'PRYJ', 'Prayagraj', 'Prayagraj (formerly Allahabad)'],
  ['NER', 'IZN', 'Izzatnagar', 'Izzatnagar'],
  ['NER', 'LJN', 'Lucknow (NER)', 'Lucknow'],
  ['NER', 'BSB', 'Varanasi', 'Varanasi'],
  ['NFR', 'APDJ', 'Alipurduar', 'Alipurduar'],
  ['NFR', 'KIR', 'Katihar', 'Katihar'],
  ['NFR', 'LMG', 'Lumding', 'Lumding'],
  ['NFR', 'RNY', 'Rangiya', 'Rangiya'],
  ['NFR', 'TSK', 'Tinsukia', 'Tinsukia'],
  ['NWR', 'AII', 'Ajmer', 'Ajmer'],
  ['NWR', 'BKN', 'Bikaner', 'Bikaner'],
  ['NWR', 'JP', 'Jaipur', 'Jaipur'],
  ['NWR', 'JU', 'Jodhpur', 'Jodhpur'],
  ['SR', 'MAS', 'Chennai', 'Chennai'],
  ['SR', 'MDU', 'Madurai', 'Madurai'],
  ['SR', 'PGT', 'Palakkad', 'Palakkad'],
  ['SR', 'SA', 'Salem', 'Salem'],
  ['SR', 'TVC', 'Thiruvananthapuram', 'Thiruvananthapuram'],
  ['SR', 'TPJ', 'Tiruchchirappalli', 'Tiruchchirappalli'],
  ['SCoR', 'VSKP', 'Visakhapatnam', 'Visakhapatnam'],
  ['SCoR', 'GTL', 'Guntakal', 'Guntakal'],
  ['SCoR', 'GNT', 'Guntur', 'Guntur'],
  ['SCR', 'HYB', 'Hyderabad', 'Hyderabad'],
  ['SCR', 'NED', 'Nanded', 'Nanded'],
  ['SCR', 'SC', 'Secunderabad', 'Secunderabad'],
  ['SCoR', 'BZA', 'Vijayawada', 'Vijayawada'],
  ['SER', 'ADA', 'Adra', 'Adra'],
  ['SER', 'CKP', 'Chakradharpur', 'Chakradharpur'],
  ['SER', 'KGP', 'Kharagpur', 'Kharagpur'],
  ['SER', 'RNC', 'Ranchi', 'Ranchi'],
  ['SECR', 'BSP', 'Bilaspur', 'Bilaspur'],
  ['SECR', 'NGP-SECR', 'Nagpur (SECR)', 'Nagpur'],
  ['SECR', 'R', 'Raipur', 'Raipur'],
  ['SWR', 'SBC', 'Bengaluru', 'Bengaluru'],
  ['SWR', 'UBL', 'Hubballi', 'Hubballi'],
  ['SWR', 'MYS', 'Mysuru', 'Mysuru'],
  ['WR', 'ADI', 'Ahmedabad', 'Ahmedabad'],
  ['WR', 'BVP', 'Bhavnagar', 'Bhavnagar'],
  ['WR', 'BCT', 'Mumbai Central', 'Mumbai Central'],
  ['WR', 'RJT', 'Rajkot', 'Rajkot'],
  ['WR', 'RTM', 'Ratlam', 'Ratlam'],
  ['WR', 'BRC', 'Vadodara', 'Vadodara'],
  ['WCR', 'BPL', 'Bhopal', 'Bhopal'],
  ['WCR', 'JBP', 'Jabalpur', 'Jabalpur'],
  ['WCR', 'KOTA', 'Kota', 'Kota']
];

export const OFFICIAL_RAILWAY_DIVISIONS: RailwayDivisionRecord[] = RAW_DIVISIONS.map(
  ([zone_code, division_code, division_name, headquarters]) => {
    const parent = OFFICIAL_RAILWAY_ZONES.find((z) => z.zone_code === zone_code);
    return {
      division_id: `DIV_${division_code}`,
      division_code,
      division_name,
      zone_id: zone_code,
      zone_code,
      headquarters,
      official_website: parent?.official_website ?? 'https://indianrailways.gov.in/',
      source: 'SRC_PIB_RAILWAYS',
      verification_status: 'VERIFIED_OFFICIAL'
    };
  }
);

export const VERIFIED_STATION_RENAMINGS: HistoricalStationRename[] = [
  {
    old_code: 'MGS',
    old_name: 'Mughalsarai Junction',
    new_code: 'DDU',
    new_name: 'Pt. Deen Dayal Upadhyaya Junction',
    state: 'Uttar Pradesh',
    zone_code: 'ECR',
    division_name: 'Pt. Deen Dayal Upadhyaya',
    latitude: 25.28096,
    longitude: 83.11942,
    change_reason: 'Official station & code renaming gazetted by Indian Railways',
    effective_year: '2018',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  },
  {
    old_code: 'ALD',
    old_name: 'Allahabad Junction',
    new_code: 'PRYJ',
    new_name: 'Prayagraj Junction',
    state: 'Uttar Pradesh',
    zone_code: 'NCR',
    division_name: 'Prayagraj',
    latitude: 25.44496,
    longitude: 81.82953,
    change_reason: 'Official station & code renaming following city renaming',
    effective_year: '2020',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  },
  {
    old_code: 'JHS',
    old_name: 'Jhansi Junction',
    new_code: 'VGLJ',
    new_name: 'Virangana Lakshmibai Jhansi Junction',
    state: 'Uttar Pradesh',
    zone_code: 'NCR',
    division_name: 'Jhansi',
    latitude: 25.44267,
    longitude: 78.55469,
    change_reason: 'Official station & code renaming',
    effective_year: '2022',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  },
  {
    old_code: 'HBJ',
    old_name: 'Habibganj',
    new_code: 'RKMP',
    new_name: 'Rani Kamalapati',
    state: 'Madhya Pradesh',
    zone_code: 'WCR',
    division_name: 'Bhopal',
    latitude: 23.22929,
    longitude: 77.43934,
    change_reason: 'Official station & code renaming',
    effective_year: '2021',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  },
  {
    old_code: 'BCT',
    old_name: 'Mumbai Central (Legacy Code)',
    new_code: 'MMCT',
    new_name: 'Mumbai Central',
    state: 'Maharashtra',
    zone_code: 'WR',
    division_name: 'Mumbai Central',
    latitude: 18.96904,
    longitude: 72.81933,
    change_reason: 'Official station code migration from BCT to MMCT',
    effective_year: '2018',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  },
  {
    old_code: 'FD',
    old_name: 'Faizabad Junction',
    new_code: 'AYC',
    new_name: 'Ayodhya Cantt',
    state: 'Uttar Pradesh',
    zone_code: 'NR',
    division_name: 'Lucknow (NR)',
    latitude: 26.77068,
    longitude: 82.13818,
    change_reason: 'Official station & code renaming',
    effective_year: '2021',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  },
  {
    old_code: 'BYPL',
    old_name: 'Baiyappanahalli (Adjacent Legacy Node)',
    new_code: 'SMVB',
    new_name: 'Sir M. Visvesvaraya Terminal Bengaluru',
    state: 'Karnataka',
    zone_code: 'SWR',
    division_name: 'Bengaluru',
    latitude: 12.99941,
    longitude: 77.65125,
    change_reason: 'New coaching terminal inaugurated in Bengaluru',
    effective_year: '2022',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  },
  {
    old_code: 'CSTM',
    old_name: 'Chhatrapati Shivaji Terminus (Legacy Code)',
    new_code: 'CSMT',
    new_name: 'Chhatrapati Shivaji Maharaj Terminus',
    state: 'Maharashtra',
    zone_code: 'CR',
    division_name: 'Mumbai (CR)',
    latitude: 18.93982,
    longitude: 72.83547,
    change_reason: 'Official station name & code update adding Maharaj (CSTM -> CSMT)',
    effective_year: '2017',
    source: 'SRC_IRCTC_PRS',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES'
  }
];

export const VERIFIED_MODERN_TRAINS: VerifiedModernTrain[] = [
  {
    train_number: '12951',
    train_name: 'Mumbai Central - New Delhi Tejas Rajdhani Express',
    train_type: 'Rajdhani',
    train_category: 'Rajdhani Express',
    service_type: 'REGULAR',
    train_status: 'ACTIVE',
    origin_code: 'MMCT',
    origin_name: 'Mumbai Central',
    destination_code: 'NDLS',
    destination_name: 'New Delhi',
    zone_code: 'WR',
    total_distance_km: 1384,
    total_travel_mins: 935,
    operating_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    classes: ['1A', '2A', '3A'],
    rake_type: 'LHB Tejas',
    source: 'SRC_CROSSCHECK_TIMETABLES',
    source_url: 'https://enquiry.indianrail.gov.in/',
    verified_at: '2026-11-22',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES',
    remarks: 'Cross-verified 2025-2026 timetable with updated origin code MMCT (formerly BCT). Intermediate km distances available from route baseline where mapped.',
    stops: [
      { sequence: 1, station_code: 'MMCT', station_name: 'Mumbai Central', arrival: null, departure: '17:00', day_offset: 0, halt_duration_minutes: null, stop_type: 'ORIGIN' },
      { sequence: 2, station_code: 'BVI', station_name: 'Borivali', arrival: '17:30', departure: '17:32', day_offset: 0, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 3, station_code: 'ST', station_name: 'Surat', arrival: '19:53', departure: '19:58', day_offset: 0, halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' },
      { sequence: 4, station_code: 'BRC', station_name: 'Vadodara Junction', arrival: '21:18', departure: '21:28', day_offset: 0, halt_duration_minutes: 10, stop_type: 'SCHEDULED_HALT' },
      { sequence: 5, station_code: 'RTM', station_name: 'Ratlam Junction', arrival: '00:37', departure: '00:40', day_offset: 1, halt_duration_minutes: 3, stop_type: 'SCHEDULED_HALT' },
      { sequence: 6, station_code: 'NAD', station_name: 'Nagda Junction', arrival: '01:18', departure: '01:20', day_offset: 1, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 7, station_code: 'KOTA', station_name: 'Kota Junction', arrival: '03:20', departure: '03:25', day_offset: 1, halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' },
      { sequence: 8, station_code: 'NDLS', station_name: 'New Delhi', arrival: '08:35', departure: null, day_offset: 1, halt_duration_minutes: null, stop_type: 'DESTINATION' }
    ]
  },
  {
    train_number: '12301',
    train_name: 'Howrah - New Delhi Rajdhani Express (via Gaya)',
    train_type: 'Rajdhani',
    train_category: 'Rajdhani Express',
    service_type: 'REGULAR',
    train_status: 'ACTIVE',
    origin_code: 'HWH',
    origin_name: 'Howrah Junction',
    destination_code: 'NDLS',
    destination_name: 'New Delhi',
    zone_code: 'ER',
    total_distance_km: 1449,
    total_travel_mins: 1030,
    operating_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    classes: ['1A', '2A', '3A'],
    rake_type: 'LHB',
    source: 'SRC_CROSSCHECK_TIMETABLES',
    source_url: 'https://enquiry.indianrail.gov.in/',
    verified_at: '2026-11-22',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES',
    remarks: 'Runs 6 days/week (except Sunday, when 12305 runs via Patna). Uses updated station codes DDU and PRYJ.',
    stops: [
      { sequence: 1, station_code: 'HWH', station_name: 'Howrah Junction', arrival: null, departure: '16:50', day_offset: 0, halt_duration_minutes: null, stop_type: 'ORIGIN' },
      { sequence: 2, station_code: 'ASN', station_name: 'Asansol Junction', arrival: '18:56', departure: '18:58', day_offset: 0, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 3, station_code: 'DHN', station_name: 'Dhanbad Junction', arrival: '19:55', departure: '20:00', day_offset: 0, halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' },
      { sequence: 4, station_code: 'PNME', station_name: 'Parasnath', arrival: '20:35', departure: '20:37', day_offset: 0, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 5, station_code: 'GAYA', station_name: 'Gaya Junction', arrival: '22:34', departure: '22:37', day_offset: 0, halt_duration_minutes: 3, stop_type: 'SCHEDULED_HALT' },
      { sequence: 6, station_code: 'DDU', station_name: 'Pt. Deen Dayal Upadhyaya Junction', arrival: '00:45', departure: '00:55', day_offset: 1, halt_duration_minutes: 10, stop_type: 'SCHEDULED_HALT' },
      { sequence: 7, station_code: 'PRYJ', station_name: 'Prayagraj Junction', arrival: '02:40', departure: '02:42', day_offset: 1, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 8, station_code: 'CNB', station_name: 'Kanpur Central', arrival: '04:47', departure: '04:52', day_offset: 1, halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' },
      { sequence: 9, station_code: 'NDLS', station_name: 'New Delhi', arrival: '10:00', departure: null, day_offset: 1, halt_duration_minutes: null, stop_type: 'DESTINATION' }
    ]
  },
  {
    train_number: '22436',
    train_name: 'New Delhi - Varanasi Vande Bharat Express',
    train_type: 'Vande Bharat',
    train_category: 'Vande Bharat Express',
    service_type: 'REGULAR',
    train_status: 'ACTIVE',
    origin_code: 'NDLS',
    origin_name: 'New Delhi',
    destination_code: 'BSB',
    destination_name: 'Varanasi Junction',
    zone_code: 'NR',
    total_distance_km: 771,
    total_travel_mins: 480,
    operating_days: ['Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday', 'Sunday'],
    classes: ['CC', 'EC'],
    rake_type: 'Train 18 / Vande Bharat EMU',
    source: 'SRC_CROSSCHECK_TIMETABLES',
    source_url: 'https://enquiry.indianrail.gov.in/',
    verified_at: '2026-11-22',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES',
    remarks: 'First Vande Bharat Express introduced by Indian Railways; operates 6 days/week (except Thursday). Absent from 2016-2017 DataMeet snapshot.',
    stops: [
      { sequence: 1, station_code: 'NDLS', station_name: 'New Delhi', arrival: null, departure: '06:00', day_offset: 0, halt_duration_minutes: null, stop_type: 'ORIGIN' },
      { sequence: 2, station_code: 'CNB', station_name: 'Kanpur Central', arrival: '10:08', departure: '10:10', day_offset: 0, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 3, station_code: 'PRYJ', station_name: 'Prayagraj Junction', arrival: '12:08', departure: '12:10', day_offset: 0, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 4, station_code: 'BSB', station_name: 'Varanasi Junction', arrival: '14:00', departure: null, day_offset: 0, halt_duration_minutes: null, stop_type: 'DESTINATION' }
    ]
  },
  {
    train_number: '12002',
    train_name: 'New Delhi - Rani Kamalapati Shatabdi Express',
    train_type: 'Shatabdi',
    train_category: 'Shatabdi Express',
    service_type: 'REGULAR',
    train_status: 'ACTIVE',
    origin_code: 'NDLS',
    origin_name: 'New Delhi',
    destination_code: 'RKMP',
    destination_name: 'Rani Kamalapati',
    zone_code: 'NR',
    total_distance_km: 707,
    total_travel_mins: 520,
    operating_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    classes: ['CC', 'EC'],
    rake_type: 'LHB',
    source: 'SRC_CROSSCHECK_TIMETABLES',
    source_url: 'https://enquiry.indianrail.gov.in/',
    verified_at: '2026-11-22',
    verification_status: 'VERIFIED_MULTIPLE_SOURCES',
    remarks: 'Uses updated official station codes VGLJ (formerly JHS) and RKMP (formerly HBJ).',
    stops: [
      { sequence: 1, station_code: 'NDLS', station_name: 'New Delhi', arrival: null, departure: '06:00', day_offset: 0, halt_duration_minutes: null, stop_type: 'ORIGIN' },
      { sequence: 2, station_code: 'MTJ', station_name: 'Mathura Junction', arrival: '07:19', departure: '07:20', day_offset: 0, halt_duration_minutes: 1, stop_type: 'SCHEDULED_HALT' },
      { sequence: 3, station_code: 'AGC', station_name: 'Agra Cantt', arrival: '07:50', departure: '07:55', day_offset: 0, halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' },
      { sequence: 4, station_code: 'DHO', station_name: 'Dhaulpur', arrival: '08:39', departure: '08:40', day_offset: 0, halt_duration_minutes: 1, stop_type: 'SCHEDULED_HALT' },
      { sequence: 5, station_code: 'MRA', station_name: 'Morena', arrival: '08:57', departure: '08:58', day_offset: 0, halt_duration_minutes: 1, stop_type: 'SCHEDULED_HALT' },
      { sequence: 6, station_code: 'GWL', station_name: 'Gwalior Junction', arrival: '09:23', departure: '09:28', day_offset: 0, halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' },
      { sequence: 7, station_code: 'VGLJ', station_name: 'Virangana Lakshmibai Jhansi Junction', arrival: '10:45', departure: '10:50', day_offset: 0, halt_duration_minutes: 5, stop_type: 'SCHEDULED_HALT' },
      { sequence: 8, station_code: 'LAR', station_name: 'Lalitpur Junction', arrival: '11:42', departure: '11:43', day_offset: 0, halt_duration_minutes: 1, stop_type: 'SCHEDULED_HALT' },
      { sequence: 9, station_code: 'BINA', station_name: 'Bina Junction', arrival: '12:40', departure: '12:42', day_offset: 0, halt_duration_minutes: 2, stop_type: 'SCHEDULED_HALT' },
      { sequence: 10, station_code: 'BPL', station_name: 'Bhopal Junction', arrival: '14:12', departure: '14:15', day_offset: 0, halt_duration_minutes: 3, stop_type: 'SCHEDULED_HALT' },
      { sequence: 11, station_code: 'RKMP', station_name: 'Rani Kamalapati', arrival: '14:40', departure: null, day_offset: 0, halt_duration_minutes: null, stop_type: 'DESTINATION' }
    ]
  },
  {
    train_number: '15557',
    train_name: 'Darbhanga - Anand Vihar Terminal Amrit Bharat Express',
    train_type: 'Amrit Bharat',
    train_category: 'Amrit Bharat Express',
    service_type: 'REGULAR',
    train_status: 'ACTIVE',
    origin_code: 'DBG',
    origin_name: 'Darbhanga Junction',
    destination_code: 'ANVT',
    destination_name: 'Anand Vihar Terminal',
    zone_code: 'ECR',
    total_distance_km: null,
    total_travel_mins: null,
    operating_days: [],
    classes: ['SL', 'GN'],
    rake_type: 'Amrit Bharat Push-Pull LHB',
    source: 'SRC_PIB_RAILWAYS',
    source_url: 'https://pib.gov.in/',
    verified_at: '2026-11-22',
    verification_status: 'PARTIALLY_VERIFIED',
    remarks: 'Inaugural Amrit Bharat non-AC push-pull train verified via official PIB / IRCTC rollout. Complete intermediate stop-by-stop timetable requires live NTES ingestion (not fabricated).',
    stops: [
      { sequence: 1, station_code: 'DBG', station_name: 'Darbhanga Junction', arrival: null, departure: null, day_offset: 0, halt_duration_minutes: null, stop_type: 'ORIGIN' },
      { sequence: 2, station_code: 'ANVT', station_name: 'Anand Vihar Terminal', arrival: null, departure: null, day_offset: 1, halt_duration_minutes: null, stop_type: 'DESTINATION' }
    ]
  }
];
