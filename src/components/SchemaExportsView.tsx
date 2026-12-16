import React, { useEffect, useState } from 'react';
import { Download, Copy, Check, FileArchive } from 'lucide-react';
import type { OverviewResponse } from '../types/railway';

interface SchemaExportsViewProps {
  overview: OverviewResponse;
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
  const [activeDoc, setActiveDoc] = useState<
    'sql' | 'dictionary' | 'readme' | 'source' | 'quality' | 'correction' | 'implementation'
  >('sql');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/schema')
      .then((r) => r.json())
      .then((j) => setDocs(j))
      .catch(() => {});
  }, []);

  const q = overview.quality_report;

  const artifacts = [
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
      desc: 'Full normalized Indian Railways station master with codes, types, WGS84 coordinates, coordinate quality flags, and verification levels.'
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
      desc: 'API-ready JSON array of all normalized station master records.'
    },
    {
      file: 'railway_zones.csv',
      format: 'CSV',
      records: `${overview.zones.length} rows`,
      desc: 'All 18 official Indian Railway zones (including SCoR & Metro Railway Kolkata) plus Konkan Railway Corporation Ltd PSU.'
    },
    {
      file: 'railway_divisions.csv',
      format: 'CSV',
      records: `${overview.divisions.length} rows`,
      desc: 'Complete Ministry of Railways 68-division roster mapped cleanly to parent railway zones.'
    },
    {
      file: 'trains.csv',
      format: 'CSV',
      records: `${q.trains.normalized_count.toLocaleString()} rows`,
      desc: 'Train master preserving leading-zero VARCHAR numbers, standardized train types, classes, distances, and source status.'
    },
    {
      file: 'train_scheduled_stops.csv',
      format: 'CSV',
      records: `${(
        (q.halt_audit?.origin_nodes || 0) +
        (q.halt_audit?.destination_nodes || 0) +
        (q.halt_audit?.verified_scheduled_halts || 0) || q.schedules.normalized_stop_count
      ).toLocaleString()} rows`,
      desc: 'Audited scheduled passenger stops ONLY (ORIGIN, SCHEDULED_HALT, DESTINATION) with 24-hour IST timings and boarding_allowed=true.'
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
      file: 'train_fares.csv',
      format: 'CSV',
      records: `${(q.fares?.total_records || 0).toLocaleString()} rows`,
      desc: 'Validated class-level train fare records with itemized components (Base, Reservation, SF, 5% AC GST, Catering, Total) and explicit fare_type classification.'
    },
    {
      file: 'data_correction_log.csv',
      format: 'CSV',
      records: `${(q.halt_audit?.total_corrections_applied || 0).toLocaleString()} audited`,
      desc: 'Immutable audit log sample documenting original_value -> corrected_value halt reclassifications and validation rationales.'
    },
    {
      file: 'train_skipped_stations.csv',
      format: 'CSV',
      records: 'Corridor-verified',
      desc: 'Non-stopping intermediate stations reconstructed from stopping services along verified corridors with confidence metadata.'
    },
    {
      file: 'railway_sections.csv',
      format: 'CSV',
      records: `${q.graph.verified_undirected_sections.toLocaleString()} edges`,
      desc: 'Schedule-verified railway graph sections connecting adjacent station nodes with combined train frequency.'
    },
    {
      file: 'historical_stations.csv',
      format: 'CSV',
      records: `${overview.station_renamings.length} renamings`,
      desc: 'Official legacy-to-modern station code transitions (MGS→DDU, ALD→PRYJ, JHS→VGLJ, HBJ→RKMP, BCT→MMCT, FD→AYC, SMVB).'
    },
    {
      file: 'data_sources.csv',
      format: 'CSV',
      records: `${overview.sources.length} sources`,
      desc: 'Phase 1 Tier 1–3 source provenance metadata, URLs, accessibility status, and conflict notes.'
    },
    {
      file: 'india_states.geojson',
      format: 'GeoJSON (RFC 7946)',
      records: '36 States & UTs',
      desc: 'Detailed India administrative boundary polygons covering all 28 States and 8 Union Territories in WGS84 with primary railway zone mapping.'
    },
    {
      file: 'india_districts.geojson',
      format: 'GeoJSON (RFC 7946)',
      records: '737 Districts',
      desc: 'Complete post-2019 India district administrative boundary polygons across all 36 States & Union Territories in WGS84.'
    },
    {
      file: 'forensic_audit_report.json',
      format: 'JSON',
      records: '15-Point Audit',
      desc: 'Machine-readable forensic audit report documenting exact counts, runtime architecture, feed reachability, fare exclusions, and remediation metrics.'
    },
    {
      file: 'railway_correction_report.md',
      format: 'Markdown',
      records: 'Audit Report',
      desc: 'Complete remediation log of safe verifiable corrections applied without fabricating missing operational data.'
    },
    {
      file: 'railway_implementation_report.md',
      format: 'Markdown',
      records: 'Engineering Plan',
      desc: 'Prioritized 15-point remediation plan with exact files, scripts, functions, datasets, and honest verification boundaries.'
    },
    {
      file: 'railway_schema.sql',
      format: 'PostgreSQL DDL Blueprint',
      records: '35 tables (Export Only)',
      desc: 'Exportable PostgreSQL 16 + PostGIS 3 DDL blueprint. Current live application runtime is JSON flat-file in-memory backed (PostgreSQL not connected).'
    },
    {
      file: 'README.md',
      format: 'Markdown',
      records: 'Documentation',
      desc: 'Complete dataset documentation, coverage counts, PostGIS import commands, and transparent data limitations.'
    }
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

  const handleCopy = () => {
    if (!activeContent) return;
    navigator.clipboard.writeText(activeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-white/[0.10]">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
            PostgreSQL + PostGIS DDL Blueprint &amp; Forensic Export Center
          </h1>
          <p className="mt-1 text-sm text-[#f5f3ef]/62">
            Download normalized datasets, 36-state &amp; 737-district India GeoJSON boundaries, forensic audit reports, or the exportable
            35-table PostgreSQL 16 / PostGIS 3 DDL blueprint.{' '}
            <strong className="font-medium text-[#f5f3ef]/88">
              Runtime Disclosure: The running web server loads JSON flat files in memory; PostgreSQL/PostGIS is not live-connected.
            </strong>
          </p>
        </div>
        <a
          href="https://github.com/134shubhamyadav/railgrid-india"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap shrink-0"
        >
          <FileArchive className="w-4 h-4" />
          Open Exports on GitHub
        </a>
      </div>

      {/* Downloadable Artifacts Table */}
      <section className="space-y-2.5">
        <h2 className="font-serif text-xl font-normal tracking-tight text-[#f5f3ef]">Phase 9. Exportable Dataset Files</h2>
        <div className="hg-glass-flat rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.10] bg-white/[0.035] text-[#f5f3ef]/50 font-medium">
                <th className="py-2.5 px-4">Filename</th>
                <th className="py-2.5 px-4">Format</th>
                <th className="py-2.5 px-4">Scale</th>
                <th className="py-2.5 px-4">Contents</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {artifacts.map((art) => (
                <tr key={art.file} className={art.primary ? 'bg-[#e3c28d]/[0.08]' : 'hover:bg-white/[0.03]'}>
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#f5f3ef] whitespace-nowrap">
                    {art.file}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[#f5f3ef]/62 whitespace-nowrap">{art.format}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[#f5f3ef]/78 whitespace-nowrap">
                    {art.records}
                  </td>
                  <td className="py-2.5 px-4 text-[#f5f3ef]/62 max-w-md">{art.desc}</td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <a
                      href="https://github.com/134shubhamyadav/railgrid-india"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-white/[0.10] bg-[#131419] hover:border-[#e3c28d]/60 hover:text-[#e3c28d] rounded transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      GitHub Repo
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Schema & Documentation Code Inspector */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-lg overflow-x-auto">
            {[
              { id: 'sql', label: 'railway_schema.sql (DDL Blueprint)' },
              { id: 'quality', label: 'Quality Report' },
              { id: 'correction', label: 'Correction Report' },
              { id: 'source', label: 'Source Report' },
              { id: 'implementation', label: 'Implementation Report' },
              { id: 'dictionary', label: 'Field Dictionary' },
              { id: 'readme', label: 'README.md' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveDoc(tab.id as any)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeDoc === tab.id ? 'bg-[#f3f0e8] text-[#17161a]' : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/[0.10] bg-[#131419] rounded-md hover:bg-white/[0.03] text-[#f5f3ef]/78 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Contents'}
          </button>
        </div>

        <div className="bg-[#050507] text-[#f5f3ef]/88 rounded-xl border border-white/[0.10] overflow-hidden">
          <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto max-h-[540px]">
            {activeContent || 'Loading schema and documentation...'}
          </pre>
        </div>
      </section>
    </div>
  );
};
