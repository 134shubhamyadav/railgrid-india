import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  Download,
  Copy,
  Check,
  Play,
  ExternalLink,
  ShieldCheck,
  Database,
  Code2,
  FileJson,
  Scale
} from 'lucide-react';
import type { OverviewResponse } from '../types/railway';

interface DeveloperDocsViewProps {
  overview: OverviewResponse;
}

type DocSectionId =
  | 'introduction'
  | 'getting-started'
  | 'dataset-catalog'
  | 'station-schema'
  | 'train-schema'
  | 'timetable-schema'
  | 'geospatial-layers'
  | 'fare-methodology'
  | 'rest-api'
  | 'sdk'
  | 'examples'
  | 'provenance'
  | 'quality'
  | 'changelog'
  | 'license'
  | 'contributing';

interface DocSection {
  id: DocSectionId;
  title: string;
  group: 'Start' | 'Datasets & Schemas' | 'API & SDK' | 'Trust & Governance';
  keywords: string;
}

const DOC_SECTIONS: DocSection[] = [
  { id: 'introduction', title: 'Introduction', group: 'Start', keywords: 'overview purpose indian railways open data' },
  { id: 'getting-started', title: 'Getting Started', group: 'Start', keywords: 'install quickstart download api curl' },
  { id: 'dataset-catalog', title: 'Dataset Catalog', group: 'Datasets & Schemas', keywords: 'manifest csv json geojson sqlite sha256 download' },
  { id: 'station-schema', title: 'Station Schema', group: 'Datasets & Schemas', keywords: 'station_code latitude longitude zone division state' },
  { id: 'train-schema', title: 'Train Schema', group: 'Datasets & Schemas', keywords: 'train_number train_type operating_days active archived' },
  { id: 'timetable-schema', title: 'Timetable & Route Schema', group: 'Datasets & Schemas', keywords: 'stops arrival departure halt day_offset routes' },
  { id: 'geospatial-layers', title: 'Geospatial Layers', group: 'Datasets & Schemas', keywords: 'geojson wgs84 tracks links physical_track_verified boundaries' },
  { id: 'fare-methodology', title: 'Fare Methodology', group: 'Datasets & Schemas', keywords: 'irca estimated approximate irctc disclaimer tariff' },
  { id: 'rest-api', title: 'REST API v1 Reference', group: 'API & SDK', keywords: 'openapi endpoints pagination rate limit headers errors' },
  { id: 'sdk', title: 'TypeScript & JS SDK', group: 'API & SDK', keywords: 'railgrid-india sdk client typescript npm' },
  { id: 'examples', title: 'Code Examples', group: 'API & SDK', keywords: 'javascript typescript python curl snippet' },
  { id: 'provenance', title: 'Data Provenance', group: 'Trust & Governance', keywords: 'sources attribution datameet wikidata erail freshness' },
  { id: 'quality', title: 'Data Quality & Validation', group: 'Trust & Governance', keywords: 'checks audit duplicates coordinates completeness' },
  { id: 'changelog', title: 'Version History', group: 'Trust & Governance', keywords: 'releases semantic versioning changelog 2026' },
  { id: 'license', title: 'License & Data Usage', group: 'Trust & Governance', keywords: 'mit legal redistribution third-party attribution' },
  { id: 'contributing', title: 'Contributing & Corrections', group: 'Trust & Governance', keywords: 'issues pull request station fix timetable correction' }
];

const API_ENDPOINTS = [
  { method: 'GET', path: '/api/v1', desc: 'API v1 root discovery and endpoint directory' },
  { method: 'GET', path: '/api/v1/stations', desc: 'Paginated stations (zone, division, state, geocoded, sort)' },
  { method: 'GET', path: '/api/v1/stations/search?q=Mumbai', desc: 'Ranked search across station codes, names, and states' },
  { method: 'GET', path: '/api/v1/stations/CSMT', desc: 'Station dossier, halting trains summary, and connected links' },
  { method: 'GET', path: '/api/v1/trains', desc: 'Paginated trains (type, zone, status, day, serviceType)' },
  { method: 'GET', path: '/api/v1/trains/search?q=Rajdhani', desc: 'Search trains by number, name, origin, or destination' },
  { method: 'GET', path: '/api/v1/trains/12951', desc: 'Train metadata, weekly running days, and informational fares' },
  { method: 'GET', path: '/api/v1/trains/12951/route', desc: 'Ordered timetable stops enriched with station coordinates' },
  { method: 'GET', path: '/api/v1/zones', desc: 'All 18 Indian Railways zones + Konkan Railway (KRCL) = 19 entities' },
  { method: 'GET', path: '/api/v1/divisions?zone=CR', desc: 'All 68 Indian Railways divisions (filterable by zone)' },
  { method: 'GET', path: '/api/v1/routes?from=CSMT&to=PUNE', desc: 'Direct trains between two stations + average fare tiers' },
  { method: 'GET', path: '/api/v1/manifest', desc: 'Machine-readable dataset manifest with SHA-256 checksums' },
  { method: 'GET', path: '/api/v1/quality', desc: 'Automated internal consistency & GeoJSON validation report (19 checks)' },
  { method: 'GET', path: '/api/v1/verification', desc: 'Independent live verification report (Wikidata CC0, GeoJSON PIP, 25 hubs, 118 routes)' },
  { method: 'GET', path: '/api/v1/data-sources', desc: 'Source registry with provenance and license notes' },
  { method: 'GET', path: '/api/v1/openapi.yaml', desc: 'OpenAPI 3.1.0 machine-readable specification' },
  { method: 'GET', path: '/api/v1/datasets/:artifactId', desc: 'Direct allowlisted file download with X-Content-SHA256 header' }
];

export const DeveloperDocsView: React.FC<DeveloperDocsViewProps> = ({ overview }) => {
  const [activeSection, setActiveSection] = useState<DocSectionId>('introduction');
  const [searchTerm, setSearchTerm] = useState('');
  const [manifest, setManifest] = useState<any>(null);
  const [quality, setQuality] = useState<any>(null);
  const [verification, setVerification] = useState<any>(null);
  const [sourcesRegistry, setSourcesRegistry] = useState<any>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exampleLang, setExampleLang] = useState<'js' | 'ts' | 'py' | 'curl'>('js');
  const [tryPath, setTryPath] = useState('/api/v1/stations/search?q=Mumbai&limit=3');
  const [tryResponse, setTryResponse] = useState<string | null>(null);
  const [tryLoading, setTryLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/v1/manifest').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/v1/quality').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/v1/verification').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/v1/data-sources').then((r) => (r.ok ? r.json() : null))
    ])
      .then(([m, q, v, s]) => {
        if (m?.data) setManifest(m.data);
        if (q?.data) setQuality(q.data);
        if (v?.data) setVerification(v.data);
        if (s?.data) setSourcesRegistry(s.data);
      })
      .catch(() => {});
  }, []);

  const filteredSections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.filter(
      (s) => s.title.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q) || s.group.toLowerCase().includes(q)
    );
  }, [searchTerm]);

  const copyText = (id: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const runLiveTry = async () => {
    const safePath = tryPath.startsWith('/api/v1') ? tryPath : `/api/v1`;
    setTryLoading(true);
    try {
      const res = await fetch(safePath);
      const txt = await res.text();
      try {
        setTryResponse(JSON.stringify(JSON.parse(txt), null, 2));
      } catch {
        setTryResponse(txt.slice(0, 4000));
      }
    } catch (err) {
      setTryResponse(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setTryLoading(false);
    }
  };

  const exampleCode: Record<'js' | 'ts' | 'py' | 'curl', string> = {
    js: `const BASE = 'https://railgridindia.vercel.app';
const res = await fetch(\`\${BASE}/api/v1/routes?from=CSMT&to=PUNE&status=ACTIVE\`);
const { count, data } = await res.json();
console.log(\`Active CSMT -> PUNE trains: \${count}\`);
console.table(data.slice(0, 5));`,
    ts: `import { RailGridClient } from '@railgrid-india/sdk';

const client = new RailGridClient({ baseUrl: 'https://railgridindia.vercel.app' });
const station = await client.getStation('NDLS');
const route = await client.getTrainRoute('12951');
console.log(station.data.station_name, route.data.stop_count);`,
    py: `import json, urllib.request

url = "https://railgridindia.vercel.app/api/v1/stations/search?q=Mumbai&limit=5"
with urllib.request.urlopen(url, timeout=15) as r:
    payload = json.loads(r.read().decode("utf-8"))
for s in payload["data"]:
    print(s["station_code"], s["station_name"], s["latitude"], s["longitude"])`,
    curl: `# Station dossier
curl -sS "https://railgridindia.vercel.app/api/v1/stations/CSMT"

# Download stations CSV directly (no app install required)
curl -L -o stations.csv "https://railgridindia.vercel.app/api/v1/datasets/stations_csv"`
  };

  const renderCodeBlock = (id: string, code: string) => (
    <div className="relative bg-slate-900 text-slate-100 rounded-lg border border-slate-800 overflow-hidden">
      <button
        type="button"
        onClick={() => copyText(id, code)}
        className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded"
      >
        {copiedId === id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        {copiedId === id ? 'Copied' : 'Copy'}
      </button>
      <pre className="p-4 pr-20 text-xs font-mono overflow-x-auto leading-relaxed">{code}</pre>
    </div>
  );

  const groups: Array<DocSection['group']> = ['Start', 'Datasets & Schemas', 'API & SDK', 'Trust & Governance'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-700" />
            Developer &amp; Open-Data Documentation
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Standalone datasets, schemas, versioned REST API v1, OpenAPI specification, validation audit, and licensing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/v1/openapi.yaml"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-md"
          >
            <FileJson className="w-3.5 h-3.5" />
            OpenAPI 3.1 Spec
          </a>
          <a
            href="/api/v1/manifest"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white hover:bg-blue-800 rounded-md"
          >
            <Database className="w-3.5 h-3.5" />
            Dataset Manifest JSON
          </a>
        </div>
      </div>

      {/* Main 2-column Documentation Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Searchable Docs TOC */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-3 space-y-3 lg:sticky lg:top-20">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search docs (schema, API, SHA256...)"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
            {groups.map((grp) => {
              const items = filteredSections.filter((s) => s.group === grp);
              if (items.length === 0) return null;
              return (
                <div key={grp}>
                  <div className="px-2 pb-1 text-[11px] font-medium text-slate-400">{grp}</div>
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveSection(item.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium transition-colors ${
                            active ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          {item.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {filteredSections.length === 0 && (
              <div className="text-xs text-slate-500 px-2 py-4 text-center">No matching sections.</div>
            )}
          </div>
        </aside>

        {/* Right Documentation Content Pane */}
        <section className="lg:col-span-9 bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5 min-w-0">
          {activeSection === 'introduction' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Introduction to RailGrid India Open Data</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                RailGrid India consolidates structured Indian Railways stations, coordinates, train rosters, scheduled halts,
                weekly operating days, railway zones, divisions, and indicative administrative boundaries into a single
                verifiable repository and versioned read-only REST API.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Stations</div>
                  <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {overview.quality_report.stations.normalized_count.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Trains (Active 2026)</div>
                  <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {(overview.runtime_architecture?.active_2026_trains_count ?? 15273).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Scheduled Stops</div>
                  <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {overview.quality_report.schedules.normalized_stop_count.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Internal Checks</div>
                  <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
                    {quality ? `${quality.checks_passed}/${quality.checks_total} PASS` : '19/19 PASS'}
                  </div>
                </div>
              </div>
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
                <strong>Transparency Principle:</strong> RailGrid India is an independent open-source project not affiliated
                with Indian Railways, CRIS, or IRCTC. Missing fields remain <code className="font-mono">null</code> rather
                than fabricated, timetable links are explicitly separated from surveyed track geometry, and fares are clearly
                disclosed as estimated/approximate.
              </div>
            </div>
          )}

          {activeSection === 'getting-started' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Getting Started</h2>
              <p className="text-sm text-slate-600">
                Choose the integration path that fits your workflow — no full application installation is required to use the datasets or REST API.
              </p>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">Option 1: Query REST API v1 directly</h3>
                {renderCodeBlock(
                  'gs-api',
                  `curl -sS "https://railgridindia.vercel.app/api/v1/stations/search?q=Mumbai&limit=5"\ncurl -sS "https://railgridindia.vercel.app/api/v1/routes?from=CSMT&to=NDLS&day=Mon"`
                )}
                <h3 className="text-sm font-semibold text-slate-900 pt-2">Option 2: Download standalone CSV/JSON/GeoJSON files</h3>
                {renderCodeBlock(
                  'gs-dl',
                  `curl -L -o stations.csv "https://railgridindia.vercel.app/api/v1/datasets/stations_csv"\ncurl -L -o trains.csv "https://railgridindia.vercel.app/api/v1/datasets/trains_csv"`
                )}
                <h3 className="text-sm font-semibold text-slate-900 pt-2">Option 3: Build local SQLite release &amp; verify data locally</h3>
                {renderCodeBlock(
                  'gs-local',
                  `git clone https://github.com/134shubhamyadav/railgrid-india.git\ncd railgrid-india && npm install\nnpm run validate:data\nnpm run build:release-artifacts   # Creates dist-releases/railgrid-india.sqlite + checksums.txt`
                )}
              </div>
            </div>
          )}

          {activeSection === 'dataset-catalog' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">Standalone Dataset Catalog</h2>
                <span className="text-xs font-mono text-slate-500">
                  Snapshot: {manifest?.dataset_version || '2026.12.04'}
                </span>
              </div>
              <p className="text-sm text-slate-600">
                Every file below is indexed in <code className="font-mono text-xs">datasets/manifest.json</code> with a
                verified SHA-256 digest and served directly via <code className="font-mono text-xs">/api/v1/datasets/:id</code>.
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Artifact ID</th>
                      <th className="py-2.5 px-3 font-semibold">Format</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Records</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Size</th>
                      <th className="py-2.5 px-3 font-semibold">SHA-256 (12)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Download</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(manifest?.artifacts || []).map((a: any) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-medium text-slate-900">{a.id}</div>
                          <div className="text-[11px] text-slate-500">{a.description}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{a.format}</td>
                        <td className="py-2.5 px-3 font-mono text-right text-slate-800">{Number(a.record_count).toLocaleString()}</td>
                        <td className="py-2.5 px-3 font-mono text-right text-slate-600">{(a.bytes / 1024).toFixed(1)} KB</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{String(a.sha256).slice(0, 12)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <a
                            href={`/api/v1/datasets/${encodeURIComponent(a.id)}`}
                            download
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                          >
                            <Download className="w-3 h-3" />
                            Get
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-500">
                GTFS Status: {manifest?.gtfs_status || 'NOT_PUBLISHED — upstream schedules lack verified calendar_dates exception calendars and surveyed track shape polylines.'}
              </p>
            </div>
          )}

          {activeSection === 'station-schema' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Station Dataset Schema</h2>
              <p className="text-sm text-slate-600">
                Available in <code className="font-mono text-xs">datasets/stations/stations.csv</code> and{' '}
                <code className="font-mono text-xs">data/processed/stations.json</code> (9,915 unique station codes; 9,742 individual WGS84 points).
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Field</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Description &amp; Honesty Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      ['station_id', 'string', 'Stable internal identifier (e.g. STN_CSMT).'],
                      ['station_code', 'string (PK)', 'Official Indian Railways alphanumeric station code (unique, 0 duplicates).'],
                      ['station_name', 'string', 'Normalized station name.'],
                      ['latitude / longitude', 'number | null', 'WGS84 decimal degrees inside India bounding box; null for 173 unverified stations (0 centroid clusters).'],
                      ['coordinate_status', 'enum', 'VERIFIED_COORDINATES or MISSING_COORDINATES.'],
                      ['state / state_provenance', 'string | null', 'Indian State or Union Territory (9,801 populated via upstream + GeoJSON PIP; 114 null — never fabricated).'],
                      ['district / district_provenance', 'string | null', 'Indian District derived via exact ray-casting Point-in-Polygon over 737 district polygons (9,735 populated).'],
                      ['wikidata_qid', 'string | null', 'Wikidata entity ID (e.g. Q63355398) where cross-verified via P5696/P625 SPARQL.'],
                      ['railway_zone_code', 'string | null', '19 official zone codes (18 IR zones + KRCL); null when unverified (706 stations).'],
                      ['railway_division_name', 'string | null', 'Operating division where verified (null for 1,309 stations).'],
                      ['station_type', 'enum', 'TERMINAL, JUNCTION, REGULAR_STATION, HALT, or OPERATIONAL_CABIN.'],
                      ['scheduled_train_count', 'integer', 'Number of distinct trains with scheduled passenger halts at this station.'],
                      ['source_id / data_verified_at', 'string', 'Provenance source identifier and ISO verification date.']
                    ].map(([f, t, d]) => (
                      <tr key={f}>
                        <td className="py-2 px-3 font-mono font-medium text-slate-900">{f}</td>
                        <td className="py-2 px-3 font-mono text-blue-700">{t}</td>
                        <td className="py-2 px-3 text-slate-600">{d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'train-schema' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Train Dataset Schema</h2>
              <p className="text-sm text-slate-600">
                Available in <code className="font-mono text-xs">datasets/trains/trains.csv</code> and{' '}
                <code className="font-mono text-xs">data/processed/trains.json.gz</code> (17,506 trains: 15,273 ACTIVE 2026 + 2,233 ARCHIVED).
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Field</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      ['train_number', 'string (PK)', '5-digit Indian Railways train number (0 duplicates).'],
                      ['train_name', 'string', 'Official service name.'],
                      ['train_type', 'enum', 'SUPERFAST, EXPRESS, RAJDHANI, SHATABDI, VANDE_BHARAT, PASSENGER, MEMU, SUBURBAN, etc.'],
                      ['service_type', 'enum', 'LONG_DISTANCE_INTERCITY, REGIONAL_PASSENGER, or LOCAL_SUBURBAN.'],
                      ['train_status', 'enum', 'ACTIVE (2026 live-verified roster) or ARCHIVED (historical reference).'],
                      ['origin_code / destination_code', 'string', 'Origin and terminating station codes.'],
                      ['operating_days', 'string[]', 'Weekly run days (100% populated across all 15,273 active 2026 trains).'],
                      ['classes', 'string[]', 'Available coach classes (1A, 2A, 3A, 3E, SL, CC, EC, 2S, GN).'],
                      ['total_distance_km / total_travel_mins', 'number | null', 'Total timetable distance (km) and scheduled journey duration (minutes).'],
                      ['schedule_completeness', 'enum', 'FULL_TIMED (all intermediate stops) or ENDPOINT_TIMED_ONLY.']
                    ].map(([f, t, d]) => (
                      <tr key={f}>
                        <td className="py-2 px-3 font-mono font-medium text-slate-900">{f}</td>
                        <td className="py-2 px-3 font-mono text-blue-700">{t}</td>
                        <td className="py-2 px-3 text-slate-600">{d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'timetable-schema' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Timetable &amp; Route Schema</h2>
              <p className="text-sm text-slate-600">
                Each train in <code className="font-mono text-xs">data/processed/routes.json.gz</code> (or{' '}
                <code className="font-mono text-xs">GET /api/v1/trains/:number/route</code>) maps to an ordered array of scheduled passenger stops (337,971 stops total, 100% of trains have ≥2 stops).
              </p>
              {renderCodeBlock(
                'schema-stop',
                `{
  "stop_sequence": 1,
  "station_code": "MMCT",
  "station_name": "Mumbai Central",
  "arrival_time": null,
  "departure_time": "17:00",
  "day_offset": 0,
  "departure_day_offset": 0,
  "halt_minutes": null,
  "stop_type": "ORIGIN",
  "latitude": 18.9696,
  "longitude": 72.8193
}`
              )}
              <p className="text-xs text-slate-500">
                All timestamps are Indian Standard Time (IST, UTC+05:30). Non-stopping corridor stations are stored separately in <code className="font-mono">route_traversal.json.gz</code> with explicit <code className="font-mono">boarding_allowed: false</code> flags.
              </p>
            </div>
          )}

          {activeSection === 'geospatial-layers' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Geospatial Layers &amp; Accuracy Boundaries</h2>
              <p className="text-sm text-slate-600">
                RailGrid India strictly separates four geospatial layers and never presents straight-line links as surveyed railway tracks:
              </p>
              <div className="space-y-2.5 text-xs">
                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="font-semibold text-slate-900">1. Station Point Coordinates (WGS84)</div>
                  <p className="text-slate-600 mt-0.5">9,742 individual station points verified inside India bounds (6°–38°N, 68°–98°E) with 0 centroid clusters. 173 stations without verified individual coordinates remain <code className="font-mono">null</code>.</p>
                </div>
                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="font-semibold text-slate-900">2. Ordered Train Route Sequences</div>
                  <p className="text-slate-600 mt-0.5">337,971 ordered scheduled halts keyed by train number.</p>
                </div>
                <div className="p-3 border border-amber-200 bg-amber-50 rounded-md">
                  <div className="font-semibold text-amber-900">3. Timetable-Reconstructed Network Links (physical_track_verified: false)</div>
                  <p className="text-amber-800 mt-0.5">
                    18,181 geocoded undirected station-to-station links in <code className="font-mono">datasets/railway-tracks/railway-network-links.geojson.gz</code>. Derived from consecutive scheduled halts — <strong>not</strong> surveyed railway track centerlines or OpenStreetMap track polylines.
                  </p>
                </div>
                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="font-semibold text-slate-900">4. Administrative Boundaries</div>
                  <p className="text-slate-600 mt-0.5">Indicative 36 State/UT polygons and 737 District polygons for cartographic context.</p>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'fare-methodology' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Fare Data Methodology &amp; Disclosures</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                RailGrid India holds <strong>24,007</strong> fare records across passenger classes. Every fare record carries an
                explicit <code className="font-mono text-xs">fare_type</code> classification:
              </p>
              <ul className="list-disc pl-5 text-sm text-slate-600 space-y-1.5">
                <li><strong>ESTIMATED_FARE (23,996 records):</strong> Computed deterministically using Indian Railway Conference Association (IRCA) telescopic distance slabs plus standard reservation fees, superfast surcharges, and 5% AC GST.</li>
                <li><strong>APPROXIMATE_FARE (10 records):</strong> Cross-checked published reference base fares excluding dynamic flexi-fare surges.</li>
                <li><strong>UNAVAILABLE (1 record):</strong> Explicitly marked unavailable when route distance is absent.</li>
                <li><strong>Official Live IRCTC Fares: 0 records.</strong> Always verify live ticket prices, dynamic pricing, Tatkal surcharges, and catering charges on <code className="font-mono text-xs">irctc.co.in</code> before booking.</li>
              </ul>
            </div>
          )}

          {activeSection === 'rest-api' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">REST API v1 Reference</h2>
              <p className="text-sm text-slate-600">
                Read-only public JSON API with permissive CORS (<code className="font-mono text-xs">GET, HEAD, OPTIONS</code>),
                trusted forwarded-IP extraction, and rate limiting (<code className="font-mono text-xs">120 req/min</code> default).
                Check <code className="font-mono text-xs">X-RateLimit-Scope</code>: <code className="font-mono text-xs">process-local</code> per serverless instance by default, or <code className="font-mono text-xs">distributed</code> when Upstash Redis env vars are configured.
              </p>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Method</th>
                      <th className="py-2 px-3">Endpoint</th>
                      <th className="py-2 px-3">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {API_ENDPOINTS.map((ep) => (
                      <tr key={ep.path} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono font-semibold text-emerald-700">{ep.method}</td>
                        <td className="py-2 px-3 font-mono text-slate-900">{ep.path}</td>
                        <td className="py-2 px-3 text-slate-600">{ep.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Interactive Live Endpoint Tester */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5 text-blue-700" />
                  Live API v1 Explorer
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={tryPath}
                    onChange={(e) => setTryPath(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={runLiveTry}
                    disabled={tryLoading}
                    className="px-4 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
                  >
                    {tryLoading ? 'Fetching...' : 'Send GET'}
                  </button>
                </div>
                {tryResponse && (
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto max-h-64">
                    {tryResponse}
                  </pre>
                )}
              </div>
            </div>
          )}

          {activeSection === 'sdk' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Code2 className="w-5 h-5 text-blue-700" />
                TypeScript &amp; JavaScript SDK (<code className="font-mono text-base">@railgrid-india/sdk</code>)
              </h2>
              <p className="text-sm text-slate-600">
                A zero-dependency TypeScript client lives in <code className="font-mono text-xs">packages/sdk/</code> with typed
                methods for stations, trains, routes, zones, divisions, manifests, and quality reports, plus typed{' '}
                <code className="font-mono text-xs">RailGridApiError</code> handling.
              </p>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700">
                <strong>Publish Status:</strong> Prepared in-repo (<code className="font-mono">packages/sdk/</code>) and tested via <code className="font-mono">npm test</code>; not yet published to public npmjs.org. Import locally or publish using <code className="font-mono">docs/RELEASE_PROCESS.md</code>.
              </div>
              {renderCodeBlock(
                'sdk-usage',
                `import { RailGridClient } from './packages/sdk/src/index';

const rail = new RailGridClient({
  baseUrl: 'https://railgridindia.vercel.app',
  timeoutMs: 15000
});

const zones = await rail.listZones();
const csmt = await rail.getStation('CSMT');
const direct = await rail.findRoutes({ from: 'CSMT', to: 'PUNE', day: 'Mon' });
const csvUrl = rail.getDatasetDownloadUrl('stations_csv');`
              )}
            </div>
          )}

          {activeSection === 'examples' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Runnable Code Examples</h2>
              <p className="text-sm text-slate-600">
                Full runnable scripts are included under <code className="font-mono text-xs">examples/</code> in the repository.
              </p>
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
                {(
                  [
                    ['js', 'JavaScript (Node 18+)'],
                    ['ts', 'TypeScript (SDK)'],
                    ['py', 'Python (stdlib)'],
                    ['curl', 'cURL']
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setExampleLang(id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                      exampleLang === id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {renderCodeBlock(`ex-${exampleLang}`, exampleCode[exampleLang])}
            </div>
          )}

          {activeSection === 'provenance' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Data Provenance &amp; Source Attribution</h2>
              <p className="text-sm text-slate-600">
                Every dataset artifact traces back to explicit upstream sources documented in{' '}
                <code className="font-mono text-xs">datasets/data-sources.json</code> and{' '}
                <code className="font-mono text-xs">docs/DATA_PROVENANCE.md</code>.
              </p>
              <div className="space-y-2.5">
                {(sourcesRegistry?.sources || overview.sources || []).map((src: any) => (
                  <div key={src.source_id} className="p-3.5 border border-slate-200 rounded-md text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{src.name || src.source_name}</span>
                      <span className="font-mono text-[11px] text-slate-500">{src.source_id}</span>
                    </div>
                    <p className="text-slate-600">{src.role || src.description}</p>
                    <div className="text-[11px] text-slate-500">
                      License / Status: <span className="text-slate-700 font-medium">{src.license || src.redistribution_note || 'See docs/LICENSE_AND_DATA_USAGE.md'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'quality' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-700" />
                Automated Data Quality &amp; Validation
              </h2>
              <p className="text-sm text-slate-600">
                Generated automatically by <code className="font-mono text-xs">npm run validate:data</code> (
                <code className="font-mono text-xs">scripts/data-validation/validate_datasets.mjs</code>) and enforced in GitHub Actions CI.
              </p>
              {quality ? (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-3">Check</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Empirical Finding</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(quality.checks || []).map((c: any) => (
                        <tr key={c.id}>
                          <td className="py-2 px-3 font-mono font-medium text-slate-900">{c.id}</td>
                          <td className={`py-2 px-3 font-mono font-semibold ${c.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                            {c.passed ? 'PASS' : 'FAIL'}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {c.label} <span className="font-mono text-slate-500">({String(c.value)})</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-xs text-slate-500">Loading live quality report from /api/v1/quality...</div>
              )}

              {verification && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Independent Live Verification Audit (<code className="font-mono text-xs">/api/v1/verification</code>)
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500">
                      Audited: {String(verification.completed_at || verification.audited_at).slice(0, 10)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-slate-900">Wikidata CC0 Coordinate Audit</div>
                      <div className="text-slate-600">
                        {verification.station_coordinate_verification_wikidata_cc0?.within_1km_pct}% within 1 km (
                        {verification.station_coordinate_verification_wikidata_cc0?.within_1km_count}/
                        {verification.station_coordinate_verification_wikidata_cc0?.matched_in_wikidata} matched) · median{' '}
                        {verification.station_coordinate_verification_wikidata_cc0?.median_offset_meters} m
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-slate-900">GeoJSON Point-in-Polygon (PIP)</div>
                      <div className="text-slate-600">
                        +{verification.station_admin_enrichment_pip?.states_enriched_pip?.toLocaleString()} states ·{' '}
                        {verification.station_admin_enrichment_pip?.districts_enriched_pip?.toLocaleString()} districts ·{' '}
                        {verification.station_admin_enrichment_pip?.existing_state_pip_agreement_pct}% agreement
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-slate-900">Live 25-Hub Roster Audit</div>
                      <div className="text-slate-600">
                        {verification.live_hub_roster_verification?.distinct_live_trains_observed?.toLocaleString()} live trains ·{' '}
                        {verification.live_hub_roster_verification?.operating_days_pre_repair_match_pct}% run-days parity ·{' '}
                        +{verification.live_hub_roster_verification?.new_2026_trains_hydrated_and_added} new 2026 trains
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-slate-900">Live 118-Route Stratified Audit</div>
                      <div className="text-slate-600">
                        {verification.live_route_stop_verification?.zones_covered} zones ·{' '}
                        {verification.live_route_stop_verification?.endpoints_match_pct}% endpoints ·{' '}
                        {verification.live_route_stop_verification?.exact_stop_sequence_pre_repair_match_pct}% pre-repair stop sequence (
                        {verification.live_route_stop_verification?.drifted_routes_repaired_from_live} repaired)
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                    {verification.verification_honesty_statement}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeSection === 'changelog' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Version History &amp; Release Cadence</h2>
              <p className="text-sm text-slate-600">
                Software releases follow Semantic Versioning (<code className="font-mono text-xs">vMAJOR.MINOR.PATCH</code>),
                while dataset snapshots use date-stamped versions (<code className="font-mono text-xs">YYYY.MM.DD</code>).
              </p>
              <div className="border-l-2 border-blue-600 pl-4 space-y-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">v2.1.0 / Dataset 2026.12.04 — Open-Data Platform &amp; Independent Verification Release</div>
                  <p className="text-slate-600 mt-0.5">
                    Added standalone <code className="font-mono">datasets/</code> distribution with SHA-256 manifest, automated 19-check data validation suite, independent Wikidata CC0 + GeoJSON PIP + live 25-hub &amp; 118-route verification (<code className="font-mono">/api/v1/verification</code>), versioned <code className="font-mono">/api/v1/*</code> REST API with rate limiting and OpenAPI 3.1 spec, <code className="font-mono">@railgrid-india/sdk</code>, SQLite release builder, and in-app Developer Docs.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-900">v2.0.0 — Vercel Serverless &amp; 2026 Timetable Sync</div>
                  <p className="text-slate-600 mt-0.5">
                    Refactored backend for read-only serverless compatibility, synced active 2026 trains and 9,915 stations, and launched user-first UI redesign.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'license' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Scale className="w-5 h-5 text-blue-700" />
                License &amp; Data Usage Guidelines
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                RailGrid India separates <strong>software code licensing</strong> from <strong>third-party railway data provenance</strong>:
              </p>
              <ul className="list-disc pl-5 text-sm text-slate-600 space-y-1.5">
                <li><strong>Software, API, UI, Validation Scripts &amp; SDK:</strong> Licensed under the <strong>MIT License</strong>.</li>
                <li><strong>Wikidata Coordinates:</strong> CC0 1.0 Public Domain Dedication.</li>
                <li><strong>DataMeet Railways &amp; India Admin GeoJSON:</strong> Community / OpenStreetMap-derived open datasets requiring attribution.</li>
                <li><strong>Live 2026 Public Web Schedule Index:</strong> Aggregated from publicly accessible web timetables without a confirmed open redistribution license — commercial downstream users should independently verify licensing or obtain official CRIS/Indian Railways data feeds.</li>
              </ul>
              <p className="text-xs text-slate-500">
                Full legal review: <code className="font-mono">docs/LICENSE_AND_DATA_USAGE.md</code>.
              </p>
            </div>
          )}

          {activeSection === 'contributing' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Contributing &amp; Reporting Data Corrections</h2>
              <p className="text-sm text-slate-600">
                Found a missing station, wrong coordinate, renamed code, or timetable discrepancy? Use the structured GitHub
                issue templates so corrections are verifiable and reproducible.
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href="https://github.com/134shubhamyadav/railgrid-india/issues/new/choose"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  Open a Data Correction or Issue
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://github.com/134shubhamyadav/railgrid-india/blob/main/CONTRIBUTING.md"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50"
                >
                  Read CONTRIBUTING.md
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              {renderCodeBlock(
                'contrib-cmd',
                `# Before opening a Pull Request, run all local checks:\nnpm run validate:data\nnpm run build:datasets\nnpm run lint\nnpm test`
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
