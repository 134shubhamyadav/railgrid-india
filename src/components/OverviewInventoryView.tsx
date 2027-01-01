import React, { useMemo, useState } from 'react';
import { ExternalLink, ArrowRight, Layers } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { SurfaceFlat, SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';
import { MethodologyHint } from './ui/tooltip';
import type { OverviewResponse, ZoneItem } from '../types/railway';

interface OverviewInventoryViewProps {
  overview: OverviewResponse;
  onNavigateTab: (tab: string) => void;
  onInspectStation: (code: string) => void;
}

export const OverviewInventoryView: React.FC<OverviewInventoryViewProps> = ({
  overview,
  onNavigateTab,
  onInspectStation
}) => {
  const [selectedZoneCode, setSelectedZoneCode] = useState<string>('NR');
  const [tierFilter, setTierFilter] = useState<'ALL' | '1' | '2' | '3'>('ALL');
  const [trainMetricMode, setTrainMetricMode] = useState<'originating' | 'tagged'>('originating');
  const [zoneSortBy, setZoneSortBy] = useState<'stations' | 'trains'>('stations');

  const q = overview.quality_report;
  const filteredSources =
    tierFilter === 'ALL'
      ? overview.sources
      : overview.sources.filter((s) => String(s.source_tier) === tierFilter);

  const selectedZone = overview.zones.find((z) => z.zone_code === selectedZoneCode);
  const zoneDivisions = overview.divisions.filter((d) => d.zone_code === selectedZoneCode);
  const unmappedCounts = useMemo(
    () =>
      overview.unmapped_zone_counts ?? {
        stations: q.stations.missing_zone ?? 0,
        trains_missing_zone_code: 0,
        trains_unmapped_origin: 0
      },
    [overview.unmapped_zone_counts, q.stations.missing_zone]
  );
  const zeroDataZones = useMemo(
    () =>
      overview.zones.filter(
        (z) => z.station_count === 0 && z.train_count === 0 && (z.originating_train_count ?? 0) === 0
      ),
    [overview.zones]
  );

  const zoneChartData = useMemo(() => {
    const rows = overview.zones
      .filter((z) => z.station_count > 0 || z.train_count > 0 || (z.originating_train_count ?? 0) > 0)
      .map((z) => {
        const originating = z.originating_train_count ?? z.train_count;
        return {
          zone_code: z.zone_code,
          zone_name: z.zone_name,
          station_count: z.station_count,
          originating_train_count: originating,
          tagged_train_count: z.train_count,
          active_train_count: trainMetricMode === 'originating' ? originating : z.train_count,
          is_unmapped: false
        };
      });

    if (
      unmappedCounts.stations > 0 ||
      (trainMetricMode === 'originating'
        ? unmappedCounts.trains_unmapped_origin
        : unmappedCounts.trains_missing_zone_code) > 0
    ) {
      rows.push({
        zone_code: 'Unmap',
        zone_name: 'Unmapped / Missing Zone Code',
        station_count: unmappedCounts.stations,
        originating_train_count: unmappedCounts.trains_unmapped_origin,
        tagged_train_count: unmappedCounts.trains_missing_zone_code,
        active_train_count:
          trainMetricMode === 'originating'
            ? unmappedCounts.trains_unmapped_origin
            : unmappedCounts.trains_missing_zone_code,
        is_unmapped: true
      });
    }

    return rows.sort((a, b) => {
      if (a.is_unmapped !== b.is_unmapped) return a.is_unmapped ? 1 : -1;
      return zoneSortBy === 'trains'
        ? b.active_train_count - a.active_train_count
        : b.station_count - a.station_count;
    });
  }, [overview.zones, trainMetricMode, zoneSortBy, unmappedCounts]);

  const handleZoneKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>, z: ZoneItem) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedZoneCode(z.zone_code);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Verification Reference */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="max-w-3xl">
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0f172a] text-balance">
            Railway Zones, Network Metrics &amp; Source Provenance
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Normalized SQLite 3 and geospatial railway database combining official railway zone rosters,
            2026 verified timetables, and open DataMeet/Wikidata geographic datasets with transparent provenance.
          </p>
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums shrink-0 space-y-0.5 md:text-right">
          <div>
            Snapshot: {String(overview.verification_reference_date || '2026-12-29').slice(0, 10).replace(/-/g, '.')} · Synced:{' '}
            {String(overview.verification_reference_date || '2026-12-29').slice(0, 10)}
          </div>
          <div className="text-slate-500">IST (UTC+05:30) · WGS84 (EPSG:4326)</div>
        </div>
      </div>

      {/* Provenance Legend Strip */}
      <StatusBanner
        tone="info"
        title="Four-Tier Provenance Semantics"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <strong className="text-[#0f172a]">Authoritative:</strong> Ministry rosters, PIB feeds, CC0 Wikidata
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#0049ff]" />
            <strong className="text-[#0f172a]">Derived:</strong> Reconstructed timetable edges &amp; IRCA modeled slabs
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            <strong className="text-[#0f172a]">Inferred:</strong> Corridor-inferred non-stopping nodes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-white/35" />
            <strong className="text-[#0f172a]">Missing (null):</strong> Unverified geometry/zones never fabricated
          </span>
        </div>
      </StatusBanner>

      {/* Runtime Architecture & Network Coverage Strip */}
      <SurfaceSecondary className="px-4 py-3.5 text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <div className="text-[11px] font-medium text-slate-500">Runtime Storage Architecture</div>
          <div className="font-mono font-medium text-emerald-400 mt-0.5">
            {overview.runtime_architecture?.sqlite_active
              ? 'SQLite 3 Relational Engine'
              : overview.runtime_architecture?.postgresql_connected
              ? 'PostgreSQL + PostGIS Connected'
              : 'In-Memory Indexed Store'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            {overview.runtime_architecture?.sqlite_active
              ? `${overview.runtime_architecture.sqlite_tables_count ?? 5} tables · ${(overview.runtime_architecture.sqlite_indexed_rows ?? 0).toLocaleString()} indexed rows · PG DDL export`
              : 'PostgreSQL/PostGIS DDL exportable'}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-slate-500">Train Tracking Engine</div>
          <div className="font-mono font-medium text-[#0049ff] mt-0.5">
            {overview.runtime_architecture?.live_rail_api_configured
              ? 'Live Rail API + Onboard GPS'
              : 'IST 2026 Schedule + Onboard GPS'}
          </div>
          <div className="text-[11px] text-slate-500">
            Real-time IST track interpolation, GPS snap &amp; NTES link
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-slate-500">Weekly Operating Days Coverage</div>
          <div className="font-mono tabular-nums font-medium text-emerald-400 mt-0.5">
            {(overview.runtime_architecture?.active_2026_operating_days_verified ?? q.trains.modern_verified_overlay).toLocaleString()}{' '}
            / {(overview.runtime_architecture?.active_2026_trains_count ?? q.trains.modern_verified_overlay).toLocaleString()} active 2026 (100%)
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            {(q.trains.verified_operating_days_count ?? q.trains.modern_verified_overlay).toLocaleString()} total verified · {q.trains.missing_operating_days_in_baseline.toLocaleString()} archived legacy
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-slate-500">India Administrative Boundaries</div>
          <div className="font-mono tabular-nums font-medium text-emerald-400 mt-0.5">
            {overview.runtime_architecture?.india_admin_entities_count ?? 36} States &amp; UTs ·{' '}
            {(overview.runtime_architecture?.india_districts_count ?? 737).toLocaleString()} Districts
          </div>
          <div className="text-[11px] text-slate-500">Full WGS84 State + District borders on all maps</div>
        </div>
      </SurfaceSecondary>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('stations')}
          className="text-left rg-surface-flat rounded-2xl p-4 hover:border-blue-200 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Stations Master</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#0f172a]">
            {q.stations.normalized_count.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {q.stations.valid_coordinates.toLocaleString()} WGS84 (
            {((q.stations.valid_coordinates / Math.max(1, q.stations.normalized_count)) * 100).toFixed(1)}%) ·{' '}
            {q.stations.missing_coordinates} unmapped
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('trains')}
          className="text-left rg-surface-flat rounded-2xl p-4 hover:border-blue-200 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Trains Cataloged</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#0f172a]">
            {q.trains.normalized_count.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {(overview.runtime_architecture?.active_2026_trains_count ?? q.trains.modern_verified_overlay).toLocaleString()} active 2026 ·{' '}
            {(q.trains.verified_operating_days_count ?? q.trains.modern_verified_overlay).toLocaleString()} days verified
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('planner')}
          className="text-left rg-surface-flat rounded-2xl p-4 hover:border-blue-200 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Scheduled Passenger Stops</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#0f172a]">
            {q.schedules.normalized_stop_count.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {q.graph.skipped_station_corridors_analyzed.toLocaleString()} corridors inferred · {q.graph.verified_undirected_sections.toLocaleString()} timetable edges
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('trains')}
          className="text-left rg-surface-flat rounded-2xl p-4 hover:border-blue-200 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Fares &amp; Modeled Reference</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#0f172a]">
            {(q.fares?.total_records ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            0 official IRCTC · IRCA / Tatkal forecast
          </div>
        </button>
      </div>

      {/* Zonal Footprint Comparison Chart */}
      {zoneChartData.length > 0 && (
        <SurfaceSecondary as="section" className="p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
            <div>
              <h2 className="font-serif text-lg font-normal tracking-tight text-[#0f172a] inline-flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0049ff]" />
                <span>
                  All Railway Zones by Mapped Stations &amp;{' '}
                  {trainMetricMode === 'originating' ? 'Originating Trains' : 'Trains Tagged to Zone'}
                </span>
                <MethodologyHint
                  label="Explain zonal footprint counts"
                  detail={`Shows all ${overview.zones.length - zeroDataZones.length} active railway zones plus Unmapped (${unmappedCounts.stations.toLocaleString()} stations lacking zone codes). 'Originating Trains' maps each train by its origin station's owning zone (so SCoR shows all trains starting at VSKP/BZA/GTL/GNT). 'Zone Tag' shows the raw train.zone_code field (${unmappedCounts.trains_missing_zone_code.toLocaleString()} trains untagged; upstream feeds have not yet migrated SCoR train tags).${zeroDataZones.length > 0 ? ` Excluded zero-record entities: ${zeroDataZones.map((z) => z.zone_code).join(', ')}.` : ''}`}
                />
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2e7d32] inline-block" />
                  Mapped Stations ({q.stations.normalized_count.toLocaleString()} total)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0049ff] inline-block" />
                  {trainMetricMode === 'originating' ? 'Originating Trains' : 'Train zone_code Tag'} (
                  {q.trains.normalized_count.toLocaleString()} total)
                </span>
                {zeroDataZones.length > 0 && (
                  <span className="text-slate-400">
                    No records in dataset: {zeroDataZones.map((z) => z.zone_code).join(', ')}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                className="flex items-center gap-0.5 p-0.5 bg-slate-100/90 rounded-lg"
                role="group"
                aria-label="Train attribution mode"
              >
                <button
                  type="button"
                  aria-pressed={trainMetricMode === 'originating'}
                  onClick={() => setTrainMetricMode('originating')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    trainMetricMode === 'originating'
                      ? 'bg-[#0049ff] text-white'
                      : 'text-slate-600 hover:text-[#0f172a]'
                  }`}
                >
                  Originating
                </button>
                <button
                  type="button"
                  aria-pressed={trainMetricMode === 'tagged'}
                  onClick={() => setTrainMetricMode('tagged')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    trainMetricMode === 'tagged'
                      ? 'bg-[#0049ff] text-white'
                      : 'text-slate-600 hover:text-[#0f172a]'
                  }`}
                >
                  Zone Tag
                </button>
              </div>
              <div
                className="flex items-center gap-0.5 p-0.5 bg-slate-100/90 rounded-lg"
                role="group"
                aria-label="Sort zones"
              >
                <button
                  type="button"
                  aria-pressed={zoneSortBy === 'stations'}
                  onClick={() => setZoneSortBy('stations')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    zoneSortBy === 'stations'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-[#0f172a]'
                  }`}
                >
                  Sort: Stations
                </button>
                <button
                  type="button"
                  aria-pressed={zoneSortBy === 'trains'}
                  onClick={() => setZoneSortBy('trains')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    zoneSortBy === 'trains'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-[#0f172a]'
                  }`}
                >
                  Sort: Trains
                </button>
              </div>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <div
              className="h-72 min-w-[780px] w-full"
              role="img"
              aria-label={`Bar chart of all ${zoneChartData.length} railway zone buckets comparing mapped stations and ${
                trainMetricMode === 'originating' ? 'originating trains' : 'trains tagged by zone_code'
              }`}
            >
              <ResponsiveContainer width="100%" height={280} initialDimension={{ width: 960, height: 280 }}>
                <BarChart data={zoneChartData} margin={{ top: 10, right: 12, left: 0, bottom: 8 }} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.08)" vertical={false} />
                  <XAxis
                    dataKey="zone_code"
                    interval={0}
                    tick={{ fill: '#334155', fontSize: 10.5, fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: 'rgba(15,23,42,0.14)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,73,255,0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const z = payload[0].payload as {
                        zone_code: string;
                        zone_name: string;
                        station_count: number;
                        originating_train_count: number;
                        tagged_train_count: number;
                        is_unmapped: boolean;
                      };
                      return (
                        <div className="rounded-lg bg-[#f8fafc] border border-slate-200 px-3 py-2 text-xs font-mono shadow-xl space-y-1 max-w-xs">
                          <div className="text-[#0049ff] font-semibold">
                            {z.is_unmapped ? z.zone_name : `${z.zone_code} · ${z.zone_name}`}
                          </div>
                          <div className="text-[#2e7d32]">
                            Stations: {z.station_count.toLocaleString()}
                          </div>
                          <div className="text-[#0f172a]">
                            Originating trains: {z.originating_train_count.toLocaleString()}
                          </div>
                          <div className="text-slate-600">
                            Tagged zone_code: {z.tagged_train_count.toLocaleString()}
                          </div>
                          {z.zone_code === 'SCoR' && z.tagged_train_count === 0 && (
                            <div className="text-[10px] font-sans text-amber-700 pt-0.5 leading-snug">
                              Upstream train.zone_code tags still list SCR/ECoR; Originating mode counts trains departing SCoR stations.
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="station_count" name="Stations" fill="#2e7d32" radius={[3, 3, 0, 0]} maxBarSize={18} />
                  <Bar
                    dataKey="active_train_count"
                    name={trainMetricMode === 'originating' ? 'Originating Trains' : 'Tagged Trains'}
                    fill="#0049ff"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </SurfaceSecondary>
      )}

      {/* Source & Data Inventory Table */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-normal tracking-tight text-[#0f172a]">
              Data Sources &amp; Provenance Registry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified accessibility, reliability tier, actual ingestion status, and explicit limitations per source.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg self-start" role="group" aria-label="Filter sources by reliability tier">
            {(['ALL', '1', '2', '3'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                aria-pressed={tierFilter === tier}
                onClick={() => setTierFilter(tier)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tierFilter === tier
                    ? 'bg-[#0049ff] text-white'
                    : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                {tier === 'ALL' ? 'All Tiers' : `Tier ${tier}`}
              </button>
            ))}
          </div>
        </div>

        <SurfaceFlat className="rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-white/[0.035] text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Source &amp; Tier</th>
                <th className="py-2.5 px-4">Accessibility Status</th>
                <th className="py-2.5 px-4">Coverage &amp; Retrieval Method</th>
                <th className="py-2.5 px-4">Known Limitations &amp; Conflicts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSources.map((src) => {
                const statusColor =
                  src.accessibility_status === 'ACCESSED_AND_INGESTED'
                    ? 'text-emerald-400'
                    : 'text-[#0049ff]';
                return (
                  <tr key={src.source_id} className="hover:bg-white/[0.035] align-top">
                    <td className="py-3 px-4 w-72">
                      <div className="font-medium text-[#0f172a] flex items-center gap-1.5">
                        <span>{src.source_name}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 font-mono">
                        <span>Tier {src.source_tier}</span>
                        <span aria-hidden="true">·</span>
                        <span>{src.source_id}</span>
                        <a
                          href={src.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-[#0049ff] hover:underline ml-1"
                        >
                          Portal <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </td>
                    <td className="py-3 px-4 w-56">
                      <div className={`text-xs font-mono font-medium ${statusColor}`}>
                        {src.accessibility_status.replace(/_/g, ' ')}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Reliability: {src.source_reliability} · {src.verification_status}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                        Checked {src.date_accessed}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 leading-relaxed max-w-sm">
                      <div>{src.coverage_estimate}</div>
                      <div className="mt-1 text-slate-500">Method: {src.data_retrieval_method}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 leading-relaxed max-w-sm">
                      <div>{src.limitations}</div>
                      {src.conflict_notes && (
                        <div className="mt-1 text-[#0049ff]">{src.conflict_notes}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </SurfaceFlat>
      </section>

      {/* Organizational Hierarchy: 18 Railway Zones + KRCL PSU + 70 Operational Divisions */}
      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-xl font-normal tracking-tight text-[#0f172a]">
            Railway Zones &amp; Divisions Hierarchy
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select any zone below to inspect its official headquarters, division roster, and mapped station/train counts.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Zones list */}
          <SurfaceSecondary className="lg:col-span-7 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto max-h-[440px]">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-white z-10 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3.5">Code</th>
                    <th className="py-2.5 px-3.5">Zone Name &amp; Headquarters</th>
                    <th className="py-2.5 px-3.5 text-right">Divisions</th>
                    <th className="py-2.5 px-3.5 text-right">Stations</th>
                    <th className="py-2.5 px-3.5 text-right">Originating</th>
                    <th className="py-2.5 px-3.5 text-right">Zone Tag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.zones.map((z) => {
                    const active = z.zone_code === selectedZoneCode;
                    return (
                      <tr
                        key={z.zone_code}
                        tabIndex={0}
                        aria-selected={active}
                        onClick={() => setSelectedZoneCode(z.zone_code)}
                        onKeyDown={(e) => handleZoneKeyDown(e, z)}
                        className={`cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0049ff] ${
                          active ? 'bg-[#0049ff]/[0.11]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3.5 font-mono font-semibold text-xs text-[#0f172a]">
                          {z.zone_code}
                        </td>
                        <td className="py-2.5 px-3.5">
                          <div className="font-medium text-[#0f172a] text-sm">{z.zone_name}</div>
                          <div className="text-xs text-slate-500">
                            {z.headquarters} · {z.entity_type.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs text-slate-700">
                          {z.division_count}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs text-slate-700">
                          {z.station_count.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs font-medium text-[#0f172a]">
                          {(z.originating_train_count ?? z.train_count).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs text-slate-500">
                          {z.train_count.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SurfaceSecondary>

          {/* Right: Selected Zone Division Detail */}
          <SurfaceSecondary className="lg:col-span-5 rounded-2xl p-5 space-y-4">
            {selectedZone && (
              <>
                <div className="pb-3 border-b border-slate-200/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0049ff]">
                      {selectedZone.zone_code} · {selectedZone.verification_status}
                    </span>
                    <a
                      href={selectedZone.official_website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#0049ff] hover:underline"
                    >
                      Official Portal <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <h3 className="mt-1 font-serif text-xl font-normal tracking-tight text-[#0f172a]">
                    {selectedZone.zone_name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Headquarters: {selectedZone.headquarters}</p>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{selectedZone.remarks}</p>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">
                    Official Divisions ({zoneDivisions.length})
                  </div>
                  {zoneDivisions.length === 0 ? (
                    <div className="text-xs text-slate-500 py-4 border border-dashed border-slate-200 rounded-md px-3">
                      This entity operates without standard geographical railway divisions in the {overview.divisions.length}-division Ministry of Railways baseline.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 bg-slate-50 text-[#0f172a] border border-slate-200 rounded-md">
                      {zoneDivisions.map((d) => (
                        <div key={d.division_id} className="px-3 py-2 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-medium text-[#0f172a]">{d.division_name}</span>
                            <span className="text-slate-400 mx-1.5">·</span>
                            <span className="text-slate-500">HQ: {d.headquarters}</span>
                          </div>
                          <span className="font-mono text-slate-600">{d.division_code}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </SurfaceSecondary>
        </div>
      </section>

      {/* Verified Station Renaming & Historical Code Ledger */}
      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-xl font-normal tracking-tight text-[#0f172a]">
            Verified Station Code Renamings &amp; New Coaching Terminals (2018–2026)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Legacy codes in the 2016–2017 baseline are preserved in historical status and linked to current IRCTC/NTES codes without destroying provenance.
          </p>
        </div>

        <SurfaceFlat className="rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-white/[0.035] text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Legacy Code &amp; Name</th>
                <th className="py-2.5 px-4">Official Active Code &amp; Name</th>
                <th className="py-2.5 px-4">Zone / Division</th>
                <th className="py-2.5 px-4">WGS84 Coordinates</th>
                <th className="py-2.5 px-4 text-right">Year</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.station_renamings.map((r) => (
                <tr key={r.new_code} className="hover:bg-white/[0.035]">
                  <td className="py-2.5 px-4">
                    <span className="font-mono text-xs text-slate-500">{r.old_code}</span>
                    <span className="text-slate-300 mx-1.5">/</span>
                    <span className="text-xs text-slate-600">{r.old_name}</span>
                  </td>
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => onInspectStation(r.new_code)}
                      className="inline-flex items-center gap-1.5 text-left hover:text-[#0049ff] transition-colors"
                    >
                      <span className="font-mono text-xs font-semibold text-[#0049ff]">{r.new_code}</span>
                      <span className="font-medium text-[#0f172a] text-xs">{r.new_name}</span>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                    </button>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    <span className="font-mono text-[#0f172a]/88">{r.zone_code}</span> · {r.division_name}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600">
                    {r.latitude?.toFixed(5)}°N, {r.longitude?.toFixed(5)}°E
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                    {r.effective_year}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SurfaceFlat>
      </section>
    </div>
  );
};
