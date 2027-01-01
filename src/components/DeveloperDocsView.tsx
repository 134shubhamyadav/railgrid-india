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
  Scale,
  ChevronLeft,
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { RG_EASE_SETTLE, RG_EASE_SHEET, RG_SPRING_LENS } from './MotionPrimitives';
import { SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';
import { REPO_CONTRIBUTING_URL, REPO_GIT_CLONE_URL, REPO_ISSUES_URL } from '../lib/utils';
import metrics from '../data/generated_metrics.json';
import type {
  DataSourceItem,
  DatasetManifestResponse,
  DatasetQualityReportResponse,
  IndependentVerificationResponse,
  OverviewResponse
} from '../types/railway';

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
  { method: 'GET', path: '/api/v1/health', desc: 'API v1 health and readiness check with loaded dataset counts' },
  { method: 'GET', path: '/api/v1/stations', desc: 'Paginated stations (zone, division, state, geocoded, sort)' },
  { method: 'GET', path: '/api/v1/stations/search?q=Mumbai', desc: 'Alias-aware ranked search across codes, names, legacy/new names, and states' },
  { method: 'GET', path: '/api/v1/stations/CSMT', desc: 'Station dossier, halting trains summary, and connected links' },
  { method: 'GET', path: '/api/v1/trains', desc: 'Paginated trains (type, zone, status, day, serviceType)' },
  { method: 'GET', path: '/api/v1/trains/search?q=Rajdhani', desc: 'Search trains by number, name, origin, or destination' },
  { method: 'GET', path: '/api/v1/trains/12951', desc: 'Train metadata, weekly running days, and informational fares' },
  { method: 'GET', path: '/api/v1/trains/12951/route', desc: 'Ordered timetable stops enriched with station coordinates' },
  { method: 'GET', path: '/api/v1/zones', desc: `All ${metrics.zones_count - 1} Indian Railways zones + Konkan Railway (KRCL) = ${metrics.zones_count} entities` },
  { method: 'GET', path: '/api/v1/divisions?zone=CR', desc: `All ${metrics.divisions_count} operational divisions (filterable by zone)` },
  { method: 'GET', path: '/api/v1/routes?from=CSMT&to=PUNE', desc: 'Direct trains between two stations + average fare tiers' },
  { method: 'GET', path: '/api/v1/manifest', desc: 'Machine-readable dataset manifest with SHA-256 checksums' },
  { method: 'GET', path: '/api/v1/quality', desc: `Automated internal consistency & GeoJSON validation report (${metrics.validation_checks_total} checks)` },
  { method: 'GET', path: '/api/v1/verification', desc: 'Independent live verification report (Wikidata CC0, GeoJSON PIP, 25 hubs, 118 routes)' },
  { method: 'GET', path: '/api/v1/changes?since=2026-12-01', desc: 'Incremental Change Intelligence feed (added trains, repairs, renamings, audit logs)' },
  { method: 'GET', path: '/api/v1/reconciliation?issue=missing_coords', desc: 'Proposal-only station reconciliation queue (zero auto-overwrites)' },
  { method: 'GET', path: '/api/v1/topology', desc: 'ODbL 1.0 physical OSM track layer vs CC BY 4.0 timetable link graph analysis' },
  { method: 'GET', path: '/api/v1/history?kind=all', desc: 'Retained historical trains (2,233) and official station renaming transitions' },
  { method: 'GET', path: '/api/v1/data-sources', desc: 'Source registry with provenance and license notes' },
  { method: 'GET', path: '/api/v1/openapi.yaml', desc: 'OpenAPI 3.1.0 machine-readable specification' },
  { method: 'GET', path: '/api/v1/datasets/:artifactId', desc: 'Direct allowlisted file download with X-Content-SHA256 header' }
];

interface RegistrySourceEntry extends Partial<DataSourceItem> {
  source_id: string;
  classification?: string;
  url?: string;
  retrieval_method?: string;
  redistribution_permission?: string;
  collection_date?: string;
  last_update?: string;
}

interface PlaygroundResult {
  meta: {
    status: number;
    ok: boolean;
    durationMs: number;
    contentType: string;
    rateLimit: string | null;
  } | null;
  body: string;
}

async function executePlaygroundRequest(safePath: string): Promise<PlaygroundResult> {
  const t0 = performance.now();
  const res = await fetch(safePath);
  const durationMs = Math.round(performance.now() - t0);
  const rlRemaining = res.headers.get('X-RateLimit-Remaining');
  const rlLimit = res.headers.get('X-RateLimit-Limit');
  const rlScope = res.headers.get('X-RateLimit-Scope');
  const txt = await res.text();
  let formatted = txt.slice(0, 4000);
  try {
    formatted = JSON.stringify(JSON.parse(txt), null, 2);
  } catch {
    // Keep raw text preview for YAML/CSV responses
  }
  return {
    meta: {
      status: res.status,
      ok: res.ok,
      durationMs,
      contentType: res.headers.get('Content-Type') || 'application/json',
      rateLimit:
        rlRemaining && rlLimit
          ? `${rlRemaining}/${rlLimit} (${rlScope || 'process-local'})`
          : null
    },
    body: formatted
  };
}

export const DeveloperDocsView: React.FC<DeveloperDocsViewProps> = ({ overview }) => {
  const [activeSection, setActiveSection] = useState<DocSectionId>('introduction');
  const [searchTerm, setSearchTerm] = useState('');
  const [manifest, setManifest] = useState<DatasetManifestResponse | null>(null);
  const [quality, setQuality] = useState<DatasetQualityReportResponse | null>(null);
  const [verification, setVerification] = useState<IndependentVerificationResponse | null>(null);
  const [sourcesRegistry, setSourcesRegistry] = useState<{ sources?: RegistrySourceEntry[] } | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaErrors, setMetaErrors] = useState<string[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exampleLang, setExampleLang] = useState<'js' | 'ts' | 'py' | 'curl'>('js');
  const [tryPath, setTryPath] = useState('/api/v1/stations/CSMT');
  const [tryResponse, setTryResponse] = useState<string | null>(null);
  const [tryLoading, setTryLoading] = useState(false);
  const [tryMeta, setTryMeta] = useState<{
    status: number;
    ok: boolean;
    durationMs: number;
    contentType: string;
    rateLimit: string | null;
  } | null>(null);

  const selectSection = (id: DocSectionId) => {
    setActiveSection(id);
    if (typeof window !== 'undefined') {
      const panel = document.getElementById('docs-content-panel');
      if (panel && panel.getBoundingClientRect().top < 0) {
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    setMetaLoading(true);
    setMetaErrors([]);
    const fetchJson = async (url: string, label: string) => {
      try {
        const r = await fetch(url);
        if (!r.ok) return { ok: false as const, label, data: null };
        const j = await r.json();
        return { ok: true as const, label, data: j?.data ?? null };
      } catch {
        return { ok: false as const, label, data: null };
      }
    };
    Promise.all([
      fetchJson('/api/v1/manifest', 'Manifest'),
      fetchJson('/api/v1/quality', 'Quality Report'),
      fetchJson('/api/v1/verification', 'Verification Audit'),
      fetchJson('/api/v1/data-sources', 'Data Sources')
    ]).then(([m, q, v, s]) => {
      if (cancelled) return;
      const failed: string[] = [];
      if (m.ok && m.data) setManifest(m.data as DatasetManifestResponse);
      else failed.push(m.label);
      if (q.ok && q.data) setQuality(q.data as DatasetQualityReportResponse);
      else failed.push(q.label);
      if (v.ok && v.data) setVerification(v.data as IndependentVerificationResponse);
      else failed.push(v.label);
      if (s.ok && s.data) setSourcesRegistry(s.data as { sources?: RegistrySourceEntry[] });
      else failed.push(s.label);
      setMetaErrors(failed);
      setMetaLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  const activeSectionIdx = DOC_SECTIONS.findIndex((s) => s.id === activeSection);
  const prevSection = activeSectionIdx > 0 ? DOC_SECTIONS[activeSectionIdx - 1] : null;
  const nextSection = activeSectionIdx >= 0 && activeSectionIdx < DOC_SECTIONS.length - 1 ? DOC_SECTIONS[activeSectionIdx + 1] : null;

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
    toast.success('Copied snippet to clipboard');
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const runLiveTry = async (overridePath?: string) => {
    const trimmed = (overridePath ?? tryPath).trim();
    if (!trimmed) {
      setTryResponse('Enter an API path (starting with /api/) to send a live request.');
      setTryMeta(null);
      return;
    }
    const safePath = trimmed.startsWith('/api/') ? trimmed : '/api/v1';
    if (overridePath) setTryPath(safePath);
    setTryLoading(true);
    try {
      const outcome = await executePlaygroundRequest(safePath);
      setTryMeta(outcome.meta);
      setTryResponse(outcome.body);
    } catch (err) {
      setTryMeta(null);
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
    <div className="relative bg-slate-50 text-[#0f172a] rounded-xl border border-slate-200 overflow-hidden">
      <button
        type="button"
        onClick={() => copyText(id, code)}
        className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-[#0f172a] rounded-md shadow-xs cursor-pointer transition-colors"
      >
        {copiedId === id ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
        {copiedId === id ? 'Copied' : 'Copy'}
      </button>
      <pre className="p-4 pr-24 text-xs font-mono overflow-x-auto leading-relaxed">{code}</pre>
    </div>
  );

  const groups: Array<DocSection['group']> = ['Start', 'Datasets & Schemas', 'API & SDK', 'Trust & Governance'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-[#0f172a] tracking-tight flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#0049ff]" />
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
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0049ff] text-white hover:bg-[#0039cc] rounded-full transition-colors"
          >
            <Database className="w-3.5 h-3.5" />
            Dataset Manifest JSON
          </a>
        </div>
      </div>

      {/* Mobile compact section switcher (< lg) */}
      <div className="lg:hidden space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Documentation sections quick switcher">
          {DOC_SECTIONS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0049ff] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                {item.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-column Documentation Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Searchable Docs TOC (desktop) */}
        <SurfaceSecondary as="aside" className="hidden lg:block lg:col-span-3 rounded-2xl p-3 space-y-3 lg:sticky lg:top-20">
          <div className="rg-search-field">
            <Search className="rg-search-icon w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search documentation sections"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search documentation sections"
              className="rg-search-input w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Documentation sections"
            className="space-y-3 max-h-[68vh] overflow-y-auto pr-1"
          >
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
                          role="tab"
                          aria-selected={active}
                          type="button"
                          onClick={() => selectSection(item.id)}
                          className={`relative w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                            active ? 'text-[#0049ff]' : 'text-slate-600 hover:bg-slate-50 hover:text-[#0f172a]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="docs-toc-active-lens"
                              transition={RG_SPRING_LENS}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-md bg-blue-50 border border-blue-200"
                            />
                          )}
                          <span className="relative z-10">{item.title}</span>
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
        </SurfaceSecondary>

        {/* Right Documentation Content Pane */}
        <SurfaceSecondary as="section" id="docs-content-panel" className="lg:col-span-9 rounded-2xl p-5 sm:p-6 min-w-0 scroll-mt-20">
          {metaErrors.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
              <span>Live metadata unavailable for: {metaErrors.join(', ')}. Showing bundled snapshot metrics where possible.</span>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-medium cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            </div>
          )}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.16, ease: RG_EASE_SETTLE } }}
              exit={{ opacity: 0, y: -4, transition: { duration: 0.09, ease: RG_EASE_SHEET } }}
              className="space-y-5"
            >
          {activeSection === 'introduction' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a]">Introduction to RailGrid India Open Data</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                RailGrid India consolidates structured Indian Railways stations, coordinates, train rosters, scheduled halts,
                weekly operating days, railway zones, divisions, and indicative administrative boundaries into a single
                verifiable repository and versioned read-only REST API.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Stations</div>
                  <div className="text-lg font-bold font-mono text-[#0f172a] mt-0.5">
                    {overview.quality_report.stations.normalized_count.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Trains (Active 2026)</div>
                  <div className="text-lg font-bold font-mono text-[#0f172a] mt-0.5">
                    {(overview.runtime_architecture?.active_2026_trains_count ?? metrics.trains_active).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Scheduled Stops</div>
                  <div className="text-lg font-bold font-mono text-[#0f172a] mt-0.5">
                    {overview.quality_report.schedules.normalized_stop_count.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-xs text-slate-500">Internal Checks</div>
                  <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
                    {quality
                      ? `${quality.checks_passed}/${quality.checks_total} PASS`
                      : `${metrics.validation_checks_passed}/${metrics.validation_checks_total} PASS`}
                  </div>
                </div>
              </div>
              <StatusBanner tone="warning" title="Transparency Principle">
                RailGrid India is an independent open-source project not affiliated with Indian Railways, CRIS, or IRCTC.
                Missing fields remain <code className="font-mono">null</code> rather than fabricated, timetable links are
                explicitly separated from surveyed track geometry, and fares are disclosed as modeled/approximate estimates.
              </StatusBanner>
            </div>
          )}

          {activeSection === 'getting-started' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a]">Getting Started</h2>
              <p className="text-sm text-slate-600">
                Choose the integration path that fits your workflow — no full application installation is required to use the datasets or REST API.
              </p>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#0f172a]">Option 1: Query REST API v1 directly</h3>
                {renderCodeBlock(
                  'gs-api',
                  `curl -sS "https://railgridindia.vercel.app/api/v1/stations/search?q=Mumbai&limit=5"\ncurl -sS "https://railgridindia.vercel.app/api/v1/routes?from=CSMT&to=NDLS&day=Mon"`
                )}
                <h3 className="text-sm font-semibold text-[#0f172a] pt-2">Option 2: Download standalone CSV/JSON/GeoJSON files</h3>
                {renderCodeBlock(
                  'gs-dl',
                  `curl -L -o stations.csv "https://railgridindia.vercel.app/api/v1/datasets/stations_csv"\ncurl -L -o trains.csv "https://railgridindia.vercel.app/api/v1/datasets/trains_csv"`
                )}
                <h3 className="text-sm font-semibold text-[#0f172a] pt-2">Option 3: Build local SQLite release &amp; verify data locally</h3>
                {renderCodeBlock(
                  'gs-local',
                  `git clone ${REPO_GIT_CLONE_URL}\ncd railgrid-india && npm install\nnpm run validate:data\nnpm run build:release-artifacts   # Creates dist-releases/railgrid-india.sqlite + checksums.txt`
                )}
              </div>
            </div>
          )}

          {activeSection === 'dataset-catalog' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#0f172a]">Standalone Dataset Catalog</h2>
                <span className="text-xs font-mono text-slate-500">
                  Snapshot: {manifest?.dataset_version || metrics.dataset_version}
                </span>
              </div>
              <p className="text-sm text-slate-600">
                Every file below is indexed in <code className="font-mono text-xs">datasets/manifest.json</code> with a
                verified SHA-256 digest and served directly via <code className="font-mono text-xs">/api/v1/datasets/:id</code>.
              </p>
              {metaLoading && !manifest ? (
                <div className="p-4 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                  Loading dataset manifest from /api/v1/manifest...
                </div>
              ) : !manifest || (manifest.artifacts || []).length === 0 ? (
                <div className="p-4 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                  <span>Dataset manifest could not be loaded. Download directly or retry.</span>
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto bg-white text-[#0f172a] border border-slate-200 rounded-lg">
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
                      {manifest.artifacts.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-medium text-[#0f172a]">{a.id}</div>
                            <div className="text-[11px] text-slate-500">{a.description}</div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{a.format}</td>
                          <td className="py-2.5 px-3 font-mono text-right text-[#0f172a]">{Number(a.record_count).toLocaleString()}</td>
                          <td className="py-2.5 px-3 font-mono text-right text-slate-600">{(a.bytes / 1024).toFixed(1)} KB</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{String(a.sha256).slice(0, 12)}</td>
                          <td className="py-2.5 px-3 text-right">
                            <a
                              href={`/api/v1/datasets/${encodeURIComponent(a.id)}`}
                              download
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium hg-paper-cta rounded-full"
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
              )}
              <p className="text-xs text-slate-500">
                GTFS Status: {manifest?.gtfs_status || 'NOT_PUBLISHED — upstream schedules lack verified calendar_dates exception calendars and surveyed track shape polylines.'}
              </p>
            </div>
          )}

          {activeSection === 'station-schema' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a]">Station Dataset Schema</h2>
              <p className="text-sm text-slate-600">
                Available in <code className="font-mono text-xs">datasets/stations/stations.csv</code> and{' '}
                <code className="font-mono text-xs">data/processed/stations.json</code> ({metrics.stations_total.toLocaleString()} unique codes: {metrics.stations_india.toLocaleString()} India + {metrics.stations_cross_border} cross-border BD/NP; {metrics.stations_geocoded.toLocaleString()} WGS84 points).
              </p>
              <div className="overflow-x-auto bg-slate-50 text-[#0f172a] border border-slate-200 rounded-lg">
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
                      ['station_name', 'string', 'Normalized station name (raw_station_name preserved).'],
                      ['country_code', 'enum', `ISO-2 code: IN (${metrics.stations_india.toLocaleString()}), BD (2), NP (1).`],
                      ['latitude / longitude', 'number | null', `WGS84 decimal degrees inside India bounding box; null for ${metrics.stations_missing_coords} unverified stations (0 centroid clusters).`],
                      ['coordinate_status', 'enum', 'VERIFIED_COORDINATES, MISSING_COORDINATES, or OUTLIER_FLAGGED_WIKIDATA_9KM (KTNA).'],
                      ['state / state_provenance', 'string | null', `Standardized State/UT (${metrics.stations_state_mapped.toLocaleString()} populated; ${metrics.stations_missing_state} null — raw_state preserved).`],
                      ['district / district_provenance', 'string | null', `District derived via ray-casting Point-in-Polygon over ${metrics.districts_count} post-2019 static polygons (${metrics.stations_district_mapped.toLocaleString()} populated).`],
                      ['wikidata_qid', 'string | null', 'Wikidata entity ID (e.g. Q63355398) where cross-verified via P5696/P625 SPARQL.'],
                      ['railway_zone_code', 'string | null', `${metrics.zones_count} official zone codes (${metrics.zones_count - 1} IR zones incl. SCoR + KRCL); null when unverified (${metrics.stations_missing_zone} stations).`],
                      ['railway_division_name', 'string | null', `Operating division across ${metrics.divisions_count} operational divisions (null for ${metrics.stations_missing_division.toLocaleString()} stations).`],
                      ['station_type', 'enum', 'TERMINAL, JUNCTION, REGULAR_STATION, HALT, or OPERATIONAL_CABIN.'],
                      ['scheduled_train_count', 'integer', 'Number of distinct trains with scheduled passenger halts at this station.'],
                      ['source_id / data_verified_at', 'string', 'Provenance source identifier and ISO verification date.']
                    ].map(([f, t, d]) => (
                      <tr key={f}>
                        <td className="py-2 px-3 font-mono font-medium text-[#0f172a]">{f}</td>
                        <td className="py-2 px-3 font-mono text-[#0049ff]">{t}</td>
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
              <h2 className="text-lg font-bold text-[#0f172a]">Train Dataset Schema</h2>
              <p className="text-sm text-slate-600">
                Available in <code className="font-mono text-xs">datasets/trains/trains.csv</code> and{' '}
                <code className="font-mono text-xs">data/processed/trains.json.gz</code> ({metrics.trains_total.toLocaleString()} trains: {metrics.trains_active.toLocaleString()} ACTIVE + {metrics.trains_historical.toLocaleString()} HISTORICAL).
              </p>
              <div className="overflow-x-auto bg-slate-50 text-[#0f172a] border border-slate-200 rounded-lg">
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
                      ['train_name', 'string', 'Normalized service name (raw_train_name preserved where corrected).'],
                      ['train_type', 'enum', 'SUPERFAST, EXPRESS, RAJDHANI, SHATABDI, VANDE_BHARAT, PASSENGER, MEMU, SUBURBAN, etc.'],
                      ['service_type', 'enum', 'LOCAL_SUBURBAN, REGULAR, SPECIAL, or MAINLINE.'],
                      ['train_status', 'enum', 'ACTIVE (verified roster) or HISTORICAL (preserved archival reference).'],
                      ['valid_from / valid_until', 'string | null', 'Effective-dated validity window (valid_until remains null unless officially discontinued).'],
                      ['origin_code / destination_code', 'string', 'Origin and terminating station codes.'],
                      ['operating_days', 'string[]', `Weekly run days (populated across all ${metrics.trains_active.toLocaleString()} active trains).`],
                      ['classes', 'string[]', 'Available coach classes (1A, 2A, 3A, 3E, SL, CC, EC, 2S, GN).'],
                      ['total_distance_km / total_travel_mins', 'number | null', 'Total timetable distance (km) and scheduled journey duration (minutes).'],
                      ['schedule_completeness', 'enum', 'FULL_TIMED (all intermediate stops) or ENDPOINT_TIMED_ONLY.']
                    ].map(([f, t, d]) => (
                      <tr key={f}>
                        <td className="py-2 px-3 font-mono font-medium text-[#0f172a]">{f}</td>
                        <td className="py-2 px-3 font-mono text-[#0049ff]">{t}</td>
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
              <h2 className="text-lg font-bold text-[#0f172a]">Timetable &amp; Route Schema</h2>
              <p className="text-sm text-slate-600">
                Each train in <code className="font-mono text-xs">data/processed/routes.json.gz</code> (or{' '}
                <code className="font-mono text-xs">GET /api/v1/trains/:number/route</code>) maps to an ordered array of scheduled passenger stops ({metrics.scheduled_stops_total.toLocaleString()} stops total, 100% of trains have ≥2 stops).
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
              <h2 className="text-lg font-bold text-[#0f172a]">Geospatial Layers &amp; Accuracy Boundaries</h2>
              <p className="text-sm text-slate-600">
                RailGrid India strictly separates four geospatial layers and never presents straight-line links as surveyed railway tracks:
              </p>
              <div className="space-y-2.5 text-xs">
                <div className="p-3 bg-slate-50 text-[#0f172a] border border-slate-200 rounded-md">
                  <div className="font-semibold text-[#0f172a]">1. Station Point Coordinates (WGS84)</div>
                  <p className="text-slate-600 mt-0.5">
                    {overview.quality_report.stations.valid_coordinates.toLocaleString()} individual station points verified inside India bounds (6°–38°N, 68°–98°E) via Wikidata CC0 &amp; OpenStreetMap ODbL with 0 centroid clusters.{' '}
                    {overview.quality_report.stations.missing_coordinates.toLocaleString()} stations without verified coordinates remain <code className="font-mono">null</code>.
                  </p>
                </div>
                <div className="p-3 bg-slate-50 text-[#0f172a] border border-slate-200 rounded-md">
                  <div className="font-semibold text-[#0f172a]">2. Ordered Train Route Sequences</div>
                  <p className="text-slate-600 mt-0.5">
                    {overview.quality_report.schedules.normalized_stop_count.toLocaleString()} ordered scheduled halts keyed by train number.
                  </p>
                </div>
                <div className="p-3 border border-blue-200 bg-blue-50 rounded-md">
                  <div className="font-semibold text-[#0f172a]">3. Timetable-Reconstructed Network Links (physical_track_verified: false)</div>
                  <p className="text-[#0049ff] mt-0.5">
                    Undirected station-to-station corridor edges in <code className="font-mono">datasets/railway-tracks/railway-network-links.geojson.gz</code> derived from consecutive scheduled halts — visually &amp; schema-separated from physical track polylines.
                  </p>
                </div>
                <div className="p-3 border border-sky-200 bg-sky-50 rounded-md">
                  <div className="font-semibold text-[#0f172a]">4. OpenStreetMap Mainline Physical Track Centerlines (ODbL · physical_track_verified: true)</div>
                  <p className="text-sky-900 mt-0.5">
                    {metrics.osm_track_segments.toLocaleString()} non-zero-length physical mainline rail centerlines (<code className="font-mono">GET /api/geo/osm-tracks</code>) sourced from OpenStreetMap Overpass (<code className="font-mono">way[railway=rail][usage=main]</code>) and toggleable independently in the map.
                  </p>
                </div>
                <div className="p-3 bg-slate-50 text-[#0f172a] border border-slate-200 rounded-md">
                  <div className="font-semibold text-[#0f172a]">5. Administrative Boundaries</div>
                  <p className="text-slate-600 mt-0.5">Indicative {metrics.states_ut_count} State/UT polygons and {metrics.districts_count} District polygons for cartographic context.</p>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'fare-methodology' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a]">Fare Data Methodology &amp; Disclosures</h2>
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
              <h2 className="text-lg font-bold text-[#0f172a]">REST API v1 Reference</h2>
              <p className="text-sm text-slate-600">
                Read-only public JSON API with permissive CORS (<code className="font-mono text-xs">GET, HEAD, OPTIONS</code>),
                trusted forwarded-IP extraction, and rate limiting (<code className="font-mono text-xs">120 req/min</code> default).
                Check <code className="font-mono text-xs">X-RateLimit-Scope</code>: <code className="font-mono text-xs">process-local</code> per serverless instance by default, or <code className="font-mono text-xs">distributed</code> when Upstash Redis env vars are configured.
              </p>

              <div className="overflow-x-auto bg-slate-50 text-[#0f172a] border border-slate-200 rounded-lg">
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
                      <tr key={ep.path} className="hover:bg-white">
                        <td className="py-2 px-3 font-mono font-semibold text-emerald-700">{ep.method}</td>
                        <td className="py-2 px-3 font-mono text-[#0f172a]">{ep.path}</td>
                        <td className="py-2 px-3 text-slate-600">{ep.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Interactive Live API Explorer */}
              <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#0f172a] flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5 text-[#0049ff]" />
                    Live Interactive API Playground
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://railgridindia.vercel.app';
                      const safe = tryPath.trim().startsWith('/api/') ? tryPath.trim() : '/api/v1';
                      copyText('try-curl', `curl -s "${origin}${safe}"`);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100/80 hover:bg-slate-100 text-[11px] font-mono text-slate-800 cursor-pointer"
                  >
                    {copiedId === 'try-curl' ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                    <span>Copy cURL</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500 mr-1">Try presets:</span>
                  {[
                    '/api/v1/stations/CSMT',
                    '/api/v1/trains/12951',
                    '/api/v1/routes?from=CSMT&to=PUNE',
                    '/api/explore/reachable?from=NDLS&maxHours=8',
                    '/api/suburban/corridors?network=MUMBAI',
                    '/api/v1/manifest',
                    '/api/v1/quality'
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => runLiveTry(preset)}
                      className={`px-2 py-0.5 rounded-full font-mono transition-colors cursor-pointer ${
                        tryPath === preset
                          ? 'bg-blue-100 border border-blue-200 text-[#0049ff]'
                          : 'bg-slate-50 border border-slate-200 text-slate-700 hover:text-[#0f172a]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    aria-label="API endpoint path"
                    value={tryPath}
                    onChange={(e) => setTryPath(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') runLiveTry();
                    }}
                    placeholder="Enter /api/v1/... or /api/... endpoint path"
                    className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => runLiveTry()}
                    disabled={tryLoading}
                    className="px-4 py-1.5 text-xs font-medium hg-paper-cta rounded-full disabled:opacity-50 cursor-pointer"
                  >
                    {tryLoading ? 'Fetching...' : 'Send GET'}
                  </button>
                </div>

                {tryMeta && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono px-3 py-1.5 rounded-lg bg-white border border-slate-200/80">
                    <span className={tryMeta.ok ? 'text-emerald-700 font-semibold' : 'text-red-600 font-semibold'}>
                      HTTP {tryMeta.status}
                    </span>
                    <span className="text-slate-700">{tryMeta.durationMs} ms</span>
                    <span className="text-slate-500 truncate">{tryMeta.contentType}</span>
                    {tryMeta.rateLimit && (
                      <span className="text-[#0049ff]">RateLimit: {tryMeta.rateLimit}</span>
                    )}
                  </div>
                )}

                {tryResponse && (
                  <pre className="p-3 bg-slate-50 text-[#0f172a] border border-slate-200 rounded text-[11px] font-mono overflow-x-auto max-h-72">
                    {tryResponse}
                  </pre>
                )}
              </div>
            </div>
          )}

          {activeSection === 'sdk' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a] flex items-center gap-2">
                <Code2 className="w-5 h-5 text-[#0049ff]" />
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
              <h2 className="text-lg font-bold text-[#0f172a]">Runnable Code Examples</h2>
              <p className="text-sm text-slate-600">
                Full runnable scripts are included under <code className="font-mono text-xs">examples/</code> in the repository.
              </p>
              <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-100/80 rounded-lg" role="tablist" aria-label="Code example languages">
                {(
                  [
                    ['js', 'JavaScript (Node 18+)'],
                    ['ts', 'TypeScript (SDK)'],
                    ['py', 'Python (stdlib)'],
                    ['curl', 'cURL']
                  ] as const
                ).map(([id, label]) => {
                  const isSelected = exampleLang === id;
                  return (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={isSelected}
                      type="button"
                      onClick={() => setExampleLang(id)}
                      className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 cursor-pointer ${
                        isSelected ? 'text-white' : 'text-slate-700 hover:text-[#0f172a]'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="docs-lang-active-lens"
                          transition={RG_SPRING_LENS}
                          aria-hidden="true"
                          className="absolute inset-0 bg-[#0049ff] rounded-md shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>
              {renderCodeBlock(`ex-${exampleLang}`, exampleCode[exampleLang])}
            </div>
          )}

          {activeSection === 'provenance' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a]">Data Provenance &amp; Source Attribution</h2>
              <p className="text-sm text-slate-600">
                Every dataset artifact traces back to explicit upstream sources documented in{' '}
                <code className="font-mono text-xs">datasets/data-sources.json</code> and{' '}
                <code className="font-mono text-xs">docs/DATA_PROVENANCE.md</code>.
              </p>
              <div className="space-y-2.5">
                {(sourcesRegistry?.sources || overview.sources || []).map((src: RegistrySourceEntry) => (
                  <div key={src.source_id} className="p-3.5 bg-slate-50 text-[#0f172a] border border-slate-200 rounded-lg text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0f172a]">{src.name || src.source_name}</span>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
                        {src.classification && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                            {src.classification}
                          </span>
                        )}
                        <span>{src.source_id}</span>
                      </div>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {src.role || src.description || src.limitations || 'Upstream source entry registered in datasets/data-sources.json.'}
                    </p>
                    {(src.retrieval_method || src.data_retrieval_method) && (
                      <div className="text-[11px] text-slate-500">
                        Retrieval: <span className="text-slate-700">{src.retrieval_method || src.data_retrieval_method}</span>
                        {src.last_update ? ` · Updated ${src.last_update}` : ''}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
                      <span>
                        License / Status:{' '}
                        <span className="text-slate-700 font-medium">
                          {src.license || src.redistribution_permission || src.redistribution_note || 'See docs/LICENSE_AND_DATA_USAGE.md'}
                        </span>
                      </span>
                      {(src.url || src.source_url) && (
                        <a
                          href={src.url || src.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#0049ff] hover:underline font-medium"
                        >
                          Source <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'quality' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-700" />
                Automated Data Quality &amp; Validation
              </h2>
              <p className="text-sm text-slate-600">
                Generated automatically by <code className="font-mono text-xs">npm run validate:data</code> (
                <code className="font-mono text-xs">scripts/data-validation/validate_datasets.mjs</code>) and enforced in GitHub Actions CI.
              </p>
              {quality ? (
                <div className="overflow-x-auto bg-white text-[#0f172a] border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-3">Check</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Empirical Finding</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(quality.checks || []).map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-medium text-[#0f172a]">{c.id}</td>
                          <td className={`py-2 px-3 font-mono font-semibold ${c.passed ? 'text-emerald-700' : 'text-red-600'}`}>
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
              ) : metaLoading ? (
                <div className="text-xs text-slate-500">Loading live quality report from /api/v1/quality...</div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 flex items-center justify-between gap-2">
                  <span>Live quality report unavailable. Last bundled status: {metrics.validation_checks_passed}/{metrics.validation_checks_total} {metrics.validation_status}.</span>
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              )}

              {verification && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0f172a]">
                      Independent Live Verification Audit (<code className="font-mono text-xs">/api/v1/verification</code>)
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500">
                      Audited: {String(verification.completed_at || verification.audited_at).slice(0, 10)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-[#0f172a]">Wikidata CC0 Coordinate Audit</div>
                      <div className="text-slate-600">
                        {verification.station_coordinate_verification_wikidata_cc0?.within_1km_pct}% within 1 km (
                        {verification.station_coordinate_verification_wikidata_cc0?.within_1km_count}/
                        {verification.station_coordinate_verification_wikidata_cc0?.matched_in_wikidata} matched) · median{' '}
                        {verification.station_coordinate_verification_wikidata_cc0?.median_offset_meters} m
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-[#0f172a]">GeoJSON Point-in-Polygon (PIP)</div>
                      <div className="text-slate-600">
                        +{verification.station_admin_enrichment_pip?.states_enriched_pip?.toLocaleString()} states ·{' '}
                        {verification.station_admin_enrichment_pip?.districts_enriched_pip?.toLocaleString()} districts ·{' '}
                        {verification.station_admin_enrichment_pip?.existing_state_pip_agreement_pct}% agreement
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-[#0f172a]">Live 25-Hub Roster Audit</div>
                      <div className="text-slate-600">
                        {verification.live_hub_roster_verification?.distinct_live_trains_observed?.toLocaleString()} live trains ·{' '}
                        {verification.live_hub_roster_verification?.operating_days_pre_repair_match_pct}% run-days parity ·{' '}
                        +{verification.live_hub_roster_verification?.new_2026_trains_hydrated_and_added} new 2026 trains
                      </div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-[#0f172a]">Live 118-Route Stratified Audit</div>
                      <div className="text-slate-600">
                        {verification.live_route_stop_verification?.zones_covered} zones ·{' '}
                        {verification.live_route_stop_verification?.endpoints_match_pct}% endpoints ·{' '}
                        {verification.live_route_stop_verification?.exact_stop_sequence_pre_repair_match_pct}% pre-repair stop sequence (
                        {verification.live_route_stop_verification?.drifted_routes_repaired_from_live} repaired)
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#0f172a] bg-blue-50 border border-blue-200 rounded-md p-2.5">
                    {verification.verification_honesty_statement}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeSection === 'changelog' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a]">Version History &amp; Release Cadence</h2>
              <p className="text-sm text-slate-600">
                Software releases follow Semantic Versioning (<code className="font-mono text-xs">vMAJOR.MINOR.PATCH</code>),
                while dataset snapshots use date-stamped versions (<code className="font-mono text-xs">YYYY.MM.DD</code>).
              </p>
              <div className="divide-y divide-slate-100 bg-slate-50 text-[#0f172a] border border-slate-200 rounded-lg overflow-hidden text-xs">
                <div className="p-3.5 bg-blue-50/40">
                  <div className="font-semibold text-[#0f172a]">Dataset {metrics.dataset_version} — Suburban Expansion, Forensic Repair &amp; {metrics.validation_checks_total}-Gate Validation</div>
                  <p className="text-slate-600 mt-1 leading-relaxed">
                    Added 528 live-verified suburban, EMU, MEMU, DEMU, and local trains across 834 hubs nationwide (434 Mumbai WR, 26 CR, 7 Harbour, 9 Kolkata ER, 34 regional MEMU/DEMU/Passenger/MMTS, 18 commuter specials). Remediated station zone/division ownership via an effective-dated registry ({metrics.divisions_count} operational divisions including SCoR and JAT), tagged ISO country codes ({metrics.stations_india.toLocaleString()} IN + {metrics.stations_cross_border} cross-border BD/NP), added non-destructive alias registry (13 legacy codes, BYPL ≠ SMVB kept distinct), standardized 109 state names and 9 station names, added train validity metadata ({metrics.trains_total.toLocaleString()} trains / {metrics.trains_active.toLocaleString()} active, {metrics.scheduled_stops_total.toLocaleString()} stops), synced route traversal and skipped stations 1:1 ({metrics.corridor_inferred_passing_nodes.toLocaleString()} inferred passing nodes), deduplicated OSM tracks to {metrics.osm_track_segments.toLocaleString()} non-zero-length ODbL bbox segments, and expanded validation to {metrics.validation_checks_passed}/{metrics.validation_checks_total} automated hard gates.
                  </p>
                </div>
                <div className="p-3.5 bg-white">
                  <div className="font-semibold text-[#0f172a]">Dataset 2026.12.29 — Daily Live Sync, Verified Wikimedia Media &amp; Code Cleanup</div>
                  <p className="text-slate-600 mt-1 leading-relaxed">
                    Synced 61 national junctions live (6,372 active trains observed), updated 6,352 existing schedules, added 7 newly discovered late-December 2026 trains (17,624 total / 15,391 active, 338,285 stops), rebuilt 18,476 timetable sections, achieved 100% operating-day and stop-sequence parity across 25 hubs / 118 stratified routes, and replaced showcase imagery with verified Wikimedia Commons Indian Railways photographs.
                  </p>
                </div>
                <div className="p-3.5">
                  <div className="font-semibold text-[#0f172a]">Dataset 2026.12.28 — Late-December Live Sync &amp; Verification</div>
                  <p className="text-slate-600 mt-1 leading-relaxed">
                    Scanned 61 major national hubs live (6,361 active trains observed), synced 6,282 existing services (182 run-day updates, 948 time updates, 83 class updates), added 66 newly discovered December 2026 trains (17,617 total / 15,384 active, 338,271 stops), rebuilt 18,472 timetable sections, and repaired 9 drifted routes across 118 live stratified route checks (100% operating-day parity across 25 hubs).
                  </p>
                </div>
                <div className="p-3.5">
                  <div className="font-semibold text-[#0f172a]">Dataset 2026.12.15 — Mid-December Live Sync &amp; Corridor Graph Rebuild</div>
                  <p className="text-slate-600 mt-1 leading-relaxed">
                    Scanned 61 major national hubs live (6,765 active trains observed), synced 6,705 existing services (34 run-day fixes, 114 time fixes, 3,333 class updates), added 45 newly launched December 2026 trains (17,551 total / 15,318 active, 338,070 stops), rebuilt 18,423 timetable sections &amp; 699,840 corridor-inferred passing nodes, and re-verified against Wikidata CC0 + 118 live stratified routes.
                  </p>
                </div>
                <div className="p-3.5">
                  <div className="font-semibold text-[#0f172a]">v2.1.0 / Dataset 2026.12.04 — Open-Data Platform &amp; Independent Verification Release</div>
                  <p className="text-slate-600 mt-1 leading-relaxed">
                    Added standalone <code className="font-mono">datasets/</code> distribution with SHA-256 manifest, automated 19-check data validation suite, independent Wikidata CC0 + GeoJSON PIP + live 25-hub &amp; 118-route verification (<code className="font-mono">/api/v1/verification</code>), versioned <code className="font-mono">/api/v1/*</code> REST API with rate limiting and OpenAPI 3.1 spec, <code className="font-mono">@railgrid-india/sdk</code>, SQLite release builder, and in-app Developer Docs.
                  </p>
                </div>
                <div className="p-3.5">
                  <div className="font-semibold text-[#0f172a]">v2.0.0 — Vercel Serverless &amp; 2026 Timetable Sync</div>
                  <p className="text-slate-600 mt-1 leading-relaxed">
                    Refactored backend for read-only serverless compatibility, synced active 2026 trains and 9,915 stations, and launched user-first UI redesign.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'license' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#0f172a] flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#0049ff]" />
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
              <h2 className="text-lg font-bold text-[#0f172a]">Contributing &amp; Reporting Data Corrections</h2>
              <p className="text-sm text-slate-600">
                Found a missing station, wrong coordinate, renamed code, or timetable discrepancy? Use the structured GitHub
                issue templates so corrections are verifiable and reproducible.
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={REPO_ISSUES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium hg-paper-cta rounded-full"
                >
                  Open a Data Correction or Issue
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={REPO_CONTRIBUTING_URL}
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
            </motion.div>
          </AnimatePresence>

          {/* Previous / Next Section Footer */}
          <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            {prevSection ? (
              <button
                type="button"
                onClick={() => selectSection(prevSection.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0049ff] cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{prevSection.title}</span>
              </button>
            ) : (
              <span />
            )}
            {nextSection ? (
              <button
                type="button"
                onClick={() => selectSection(nextSection.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0049ff] hover:underline cursor-pointer"
              >
                <span>{nextSection.title}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span />
            )}
          </div>
        </SurfaceSecondary>
      </div>
    </div>
  );
};
