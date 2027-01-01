import React, { useEffect, useState } from 'react';
import { Download, Copy, Check, FileArchive, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';
import { REPO_URL } from '../lib/utils';
import metrics from '../data/generated_metrics.json';
import type { OverviewResponse } from '../types/railway';

interface SchemaExportsViewProps {
  overview: OverviewResponse;
}

type DocTabId =
  | 'sql'
  | 'dictionary'
  | 'readme'
  | 'source'
  | 'quality'
  | 'correction'
  | 'implementation';

interface ExportArtifactRow {
  file: string;
  format: string;
  records: string;
  desc: string;
  primary?: boolean;
  apiArtifactId?: string;
}

export const SchemaExportsView: React.FC<SchemaExportsViewProps> = ({ overview }) => {
  const [docs, setDocs] = useState<{
    railway_schema_sql: string;
    dictionary_md: string;
    readme_md: string;
    source_report_md: string;
    quality_report_md: string;
    correction_report_md?: string;
    implementation_report_md?: string;
  } | null>(null);
  const [activeDoc, setActiveDoc] = useState<DocTabId>('sql');
  const [copied, setCopied] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    setDocsError(null);
    fetch('/api/schema')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((j) => {
        if (!active) return;
        if (j) setDocs(j);
        else setDocsError('Schema response was empty.');
      })
      .catch((err) => {
        if (!active) return;
        setDocsError(err instanceof Error ? err.message : 'Unable to load schema and documentation.');
      });
    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const q = overview.quality_report;

  const artifacts: ExportArtifactRow[] = [
    {
      file: 'indian_railways_dataset.zip',
      format: 'ZIP Archive',
      records: '23 bundled files',
      desc: 'Complete compressed package containing stations CSV/GeoJSON, India 36-state & 737-district GeoJSONs, zones, divisions, trains, scheduled stops, corridor-inferred passing nodes, fares, correction log, SQL blueprint, and all 4 forensic reports.',
      primary: true
    },
    {
      file: 'stations.csv',
      format: 'CSV',
      records: `${q.stations.normalized_count.toLocaleString()} rows`,
      desc: 'Full normalized Indian Railways station master with codes, types, WGS84 coordinates, coordinate quality flags, and verification levels.',
      apiArtifactId: 'stations_csv'
    },
    {
      file: 'stations.geojson',
      format: 'GeoJSON (RFC 7946)',
      records: `${q.stations.valid_coordinates.toLocaleString()} features`,
      desc: 'Geocoded station points strictly in [longitude, latitude] WGS84 order for PostGIS, QGIS, Mapbox, or Leaflet.'
    },
    {
      file: 'stations.json',
      format: 'JSON',
      records: `${q.stations.normalized_count.toLocaleString()} objects`,
      desc: 'API-ready JSON array of all normalized station master records.',
      apiArtifactId: 'stations_json'
    },
    {
      file: 'railway_zones.csv',
      format: 'CSV / JSON',
      records: `${overview.zones.length} rows`,
      desc: 'All 18 official Indian Railway zones (including SCoR & Metro Railway Kolkata) plus Konkan Railway Corporation Ltd PSU.',
      apiArtifactId: 'railway_zones_json'
    },
    {
      file: 'railway_divisions.csv',
      format: 'CSV / JSON',
      records: `${overview.divisions.length} rows`,
      desc: `Complete Ministry of Railways ${overview.divisions.length}-division roster mapped cleanly to parent railway zones.`,
      apiArtifactId: 'railway_divisions_json'
    },
    {
      file: 'trains.csv',
      format: 'CSV',
      records: `${q.trains.normalized_count.toLocaleString()} rows`,
      desc: 'Train master preserving leading-zero VARCHAR numbers, standardized train types, classes, distances, and source status.',
      apiArtifactId: 'trains_csv'
    },
    {
      file: 'routes.json.gz',
      format: 'JSON (gzip)',
      records: `${(
        (q.halt_audit?.origin_nodes || 0) +
        (q.halt_audit?.destination_nodes || 0) +
        (q.halt_audit?.verified_scheduled_halts || 0) || q.schedules.normalized_stop_count
      ).toLocaleString()} rows`,
      desc: 'Audited scheduled passenger stops ONLY (ORIGIN, SCHEDULED_HALT, DESTINATION) with 24-hour IST timings and boarding_allowed=true.',
      apiArtifactId: 'train_routes_json_gz'
    },
    {
      file: 'train_passing_stations.csv',
      format: 'CSV',
      records: `${(
        (q.halt_audit?.reclassified_to_passing_through_zero_halt || 0) +
        (q.halt_audit?.reclassified_to_passing_through_untimed || 0)
      ).toLocaleString()} nodes`,
      desc: 'Audited non-stop passing-through stations and operational stops separated from passenger timetables (with verified passing time where recorded).'
    },
    {
      file: 'train_fares.json.gz',
      format: 'JSON (gzip)',
      records: `${(q.fares?.total_records || 0).toLocaleString()} rows`,
      desc: 'Validated class-level train fare records with itemized components (Base, Reservation, SF, 5% AC GST, Catering, Total) and explicit fare_type classification.',
      apiArtifactId: 'train_fares_json_gz'
    },
    {
      file: 'data_correction_log.csv',
      format: 'CSV',
      records: `${(q.halt_audit?.total_corrections_applied || 0).toLocaleString()} audited`,
      desc: 'Immutable audit log sample documenting original_value -> corrected_value halt reclassifications and validation rationales.'
    },
    {
      file: 'railway-network-links.geojson.gz',
      format: 'GeoJSON (gzip)',
      records: `${q.graph.verified_undirected_sections.toLocaleString()} edges`,
      desc: 'Timetable-reconstructed railway graph links connecting adjacent station halts (physical_track_verified: false).',
      apiArtifactId: 'network_links_geojson_gz'
    },
    {
      file: 'historical_stations.csv',
      format: 'CSV',
      records: `${overview.station_renamings.length} renamings`,
      desc: 'Official legacy-to-modern station code transitions (MGS→DDU, ALD→PRYJ, JHS→VGLJ, HBJ→RKMP, BCT→MMCT, FD→AYC, SMVB).'
    },
    {
      file: 'india_states.geojson',
      format: 'GeoJSON (RFC 7946)',
      records: '36 States & UTs',
      desc: 'Detailed India administrative boundary polygons covering all 28 States and 8 Union Territories in WGS84.',
      apiArtifactId: 'india_states_geojson'
    },
    {
      file: 'india_districts.geojson.gz',
      format: 'GeoJSON (gzip)',
      records: '737 Districts',
      desc: 'Complete post-2019 India district administrative boundary polygons across all 36 States & Union Territories in WGS84.',
      apiArtifactId: 'india_districts_geojson_gz'
    },
    {
      file: 'dataset-quality.json',
      format: 'JSON',
      records: `${metrics.validation_checks_total} Checks`,
      desc: 'Machine-readable dataset validation audit documenting exact bounds, integrity checks, and fare provenance counts.',
      apiArtifactId: 'dataset_quality_json'
    },
    {
      file: 'independent-verification.json',
      format: 'JSON',
      records: '4 Live Audits',
      desc: 'Empirical cross-verification audit across Wikidata CC0 coordinates, GeoJSON PIP, 25 hubs, and 118 stratified routes.',
      apiArtifactId: 'independent_verification_json'
    },
    {
      file: 'railway_schema.sql',
      format: 'PostgreSQL DDL Blueprint',
      records: '35 tables (Export Only)',
      desc: 'Exportable PostgreSQL 16 + PostGIS 3 DDL blueprint for external deployment.'
    }
  ];

  const docTabs: Array<{ id: DocTabId; label: string }> = [
    { id: 'sql', label: 'railway_schema.sql (DDL Blueprint)' },
    { id: 'quality', label: 'Quality Report' },
    { id: 'correction', label: 'Correction Report' },
    { id: 'source', label: 'Source Report' },
    { id: 'implementation', label: 'Implementation Report' },
    { id: 'dictionary', label: 'Field Dictionary' },
    { id: 'readme', label: 'README.md' }
  ];

  const activeContent =
    activeDoc === 'sql'
      ? docs?.railway_schema_sql
      : activeDoc === 'dictionary'
      ? docs?.dictionary_md
      : activeDoc === 'readme'
      ? docs?.readme_md
      : activeDoc === 'source'
      ? docs?.source_report_md
      : activeDoc === 'quality'
      ? docs?.quality_report_md
      : activeDoc === 'correction'
      ? docs?.correction_report_md
      : docs?.implementation_report_md;

  const handleCopy = async () => {
    if (!activeContent) return;
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopied(true);
      toast.success('Copied blueprint text to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Clipboard permission unavailable in this browser context');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0f172a]">
            PostgreSQL + PostGIS DDL Blueprint &amp; Forensic Export Center
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Download standalone CSV/JSON/GeoJSON datasets, 36-state &amp; 737-district India boundaries, or inspect the exportable
            35-table PostgreSQL 16 / PostGIS 3 DDL blueprint.
          </p>
        </div>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap shrink-0"
        >
          <FileArchive className="w-4 h-4" />
          Open Exports on GitHub
        </a>
      </div>

      <StatusBanner tone="info" title="Runtime Storage Disclosure">
        The running web server queries SQLite 3 / in-memory indexes loaded from compressed flat files in{' '}
        <code className="font-mono text-[#0049ff]">data/processed/</code>. PostgreSQL + PostGIS is provided here solely as
        an exportable schema blueprint and is not connected at runtime.
      </StatusBanner>

      {/* Downloadable Artifacts Table */}
      <section className="space-y-2.5">
        <h2 className="font-serif text-xl font-normal tracking-tight text-[#0f172a]">
          Exportable Dataset Files &amp; Checksums
        </h2>
        <SurfaceSecondary className="rounded-2xl overflow-hidden">
          <div className="overflow-x-auto w-full">
          <table className="w-full min-w-[680px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-2.5 px-4">Filename</th>
                <th className="py-2.5 px-4">Format</th>
                <th className="py-2.5 px-4">Scale</th>
                <th className="py-2.5 px-4">Contents</th>
                <th className="py-2.5 px-4 text-right">Download / Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {artifacts.map((art) => (
                <tr key={art.file} className={art.primary ? 'bg-blue-50' : 'hover:bg-slate-50'}>
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#0f172a] whitespace-nowrap">
                    {art.file}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{art.format}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {art.records}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 max-w-md">{art.desc}</td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    {art.apiArtifactId ? (
                      <a
                        href={`/api/v1/datasets/${encodeURIComponent(art.apiArtifactId)}`}
                        download
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium hg-paper-cta rounded-full transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </a>
                    ) : (
                      <a
                        href={REPO_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-200 bg-white hover:border-blue-200 hover:text-[#0049ff] rounded transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        GitHub Repo
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </SurfaceSecondary>
      </section>

      {/* Schema & Documentation Code Inspector */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Schema and documentation inspector"
            className="flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg overflow-x-auto"
          >
            {docTabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeDoc === tab.id}
                type="button"
                onClick={() => setActiveDoc(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeDoc === tab.id ? 'bg-[#0049ff] text-white' : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 bg-white rounded-md hover:bg-slate-50 text-slate-700 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Contents'}
          </button>
        </div>

        <div
          role="tabpanel"
          className="bg-slate-50 text-[#0f172a] rounded-xl border border-slate-200 overflow-hidden"
        >
          {docsError ? (
            <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-700">
              <span>Failed to load schema and documentation ({docsError}).</span>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium bg-[#0049ff] text-white rounded-md hover:bg-[#0039cc] transition-colors shrink-0"
              >
                Retry
              </button>
            </div>
          ) : (
            <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto max-h-[540px]">
              {activeContent || (docs ? 'No content available for this document.' : 'Loading schema and documentation...')}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
};
