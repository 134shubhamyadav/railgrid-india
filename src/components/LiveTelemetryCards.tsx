import React from 'react';
import { ExternalLink, Navigation, Square } from 'lucide-react';
import { formatMinutes } from '../types/railway';
import { SurfaceSecondary } from './ui/card';
import { MethodologyHint } from './ui/tooltip';

export interface LiveTelemetryPosition {
  phase: 'NOT_YET_DEPARTED' | 'AT_HALT' | 'IN_TRANSIT' | 'COMPLETED' | 'TIMETABLE_UNAVAILABLE';
  progress_percent: number;
  last_stop: { code: string; name: string } | null;
  next_stop: { code: string; name: string } | null;
  eta_next_stop_mins: number | null;
  nearest_passing_node: { code: string; name: string; status: string; pass: string | null } | null;
}

export interface LiveTelemetryApiState {
  provider_configured: boolean;
  provider_live: boolean;
  delay_mins: number;
  status_message: string | null;
  current_station_code: string | null;
  current_station_name: string | null;
  provider_host: string | null;
  error: string | null;
}

export interface LiveTelemetryGpsState {
  off_corridor_notice: string | null;
  gps_speed_kmh: number | null;
  off_track_km: number;
  on_corridor: boolean;
  nearest_corridor_station: { code: string; name: string; status: string; distance_km: number } | null;
  next_scheduled_halt: { code: string; name: string; arr: string | null } | null;
  distance_to_next_halt_km: number | null;
  schedule_variance_mins: number | null;
}

interface LiveTelemetryCardsProps {
  trackingMode: 'LIVE_API_TRACKING' | 'SCHEDULED_ESTIMATE';
  position: LiveTelemetryPosition;
  vertexCount: number;
  liveApi: LiveTelemetryApiState;
  ntesVerifyUrl: string;
  gpsActive: boolean;
  gpsStatusText: string;
  gpsError: string | null;
  gpsData: LiveTelemetryGpsState | null;
  onStartGps: () => void;
  onStopGps: () => void;
  formatPhaseLabel: (phase: LiveTelemetryPosition['phase']) => string;
}

export const LiveTelemetryCards: React.FC<LiveTelemetryCardsProps> = ({
  trackingMode,
  position,
  vertexCount,
  liveApi,
  ntesVerifyUrl,
  gpsActive,
  gpsStatusText,
  gpsError,
  gpsData,
  onStartGps,
  onStopGps,
  formatPhaseLabel
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
      {/* Mode 1: Scheduled Timetable Position (IST Simulation) */}
      <SurfaceSecondary as="section" className="rounded-2xl p-4 flex flex-col justify-between space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
            <h3 className="text-sm font-semibold text-[#f5f3ef] inline-flex items-center gap-1.5">
              <span>1. Scheduled IST Simulation</span>
              <MethodologyHint
                label="Explain Mode 1 telemetry"
                content="Computes progress linearly along published IST station times and station-to-station vertices. Does not measure physical train delays unless an external API is active."
              />
            </h3>
            <span
              className={`font-mono text-[11px] font-medium ${
                trackingMode === 'LIVE_API_TRACKING' ? 'text-emerald-400' : 'text-[#e3c28d]'
              }`}
            >
              {trackingMode === 'LIVE_API_TRACKING' ? 'LIVE OFFSET' : 'SIMULATED IST'}
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[#f5f3ef]/55">Current Phase</span>
              <span className="font-medium text-[#f5f3ef]">{formatPhaseLabel(position.phase)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#f5f3ef]/55">Schedule Progress</span>
              <span className="font-mono tabular-nums font-semibold text-[#f5f3ef]">
                {position.progress_percent}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  trackingMode === 'LIVE_API_TRACKING' ? 'bg-emerald-400' : 'bg-[#e3c28d]'
                }`}
                style={{ width: `${position.progress_percent}%` }}
              />
            </div>
            <div className="flex justify-between gap-2 pt-1">
              <span className="text-[#f5f3ef]/55">Last → Next Halt</span>
              <span className="font-mono text-[#f5f3ef]/90 text-right">
                {position.last_stop?.code || '--'} → {position.next_stop?.code || '--'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#f5f3ef]/55">Next Scheduled Halt</span>
              <span className="font-mono tabular-nums text-[#f5f3ef]/90 text-right">
                {position.next_stop
                  ? `${position.next_stop.name} (${position.eta_next_stop_mins !== null ? `in ${formatMinutes(position.eta_next_stop_mins)}` : '--'})`
                  : '--'}
              </span>
            </div>
            {position.nearest_passing_node && (
              <div className="flex justify-between gap-2">
                <span className="text-[#f5f3ef]/55">Near Passing Node</span>
                <span className="font-mono text-[#f5f3ef]/80 text-right">
                  {position.nearest_passing_node.code} · {position.nearest_passing_node.name}
                </span>
              </div>
            )}
          </div>
        </div>

        <p className="text-[11px] text-[#f5f3ef]/55 pt-2 border-t border-white/[0.07]">
          Interpolated from IST timetable &amp; {vertexCount}-node corridor path. Refreshes every 20s.
        </p>
      </SurfaceSecondary>

      {/* Mode 2: On-Board Device GPS Snap */}
      <SurfaceSecondary as="section" className="rounded-2xl p-4 flex flex-col justify-between space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
            <h3 className="text-sm font-semibold text-[#f5f3ef]">2. On-Board Device GPS Snap</h3>
            <span className={`font-mono text-[11px] font-medium ${gpsActive ? 'text-sky-300' : 'text-[#f5f3ef]/55'}`}>
              {gpsActive ? 'GPS ACTIVE' : 'STANDBY'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!gpsActive ? (
              <button
                type="button"
                onClick={onStartGps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                Start Device GPS Snap
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopGps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#f08a6b]/20 border border-[#f08a6b]/45 text-[#f08a6b] rounded-full hover:bg-[#f08a6b]/30 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Stop GPS
              </button>
            )}
            {gpsStatusText && (
              <span className="text-[11px] font-mono text-[#f5f3ef]/62 truncate">{gpsStatusText}</span>
            )}
          </div>

          {gpsError && (
            <p className="text-xs text-[#f08a6b] bg-[#f08a6b]/12 border border-[#f08a6b]/35 rounded px-2.5 py-1.5">
              {gpsError}
            </p>
          )}

          {gpsData ? (
            <div className="space-y-1.5 text-xs">
              {gpsData.off_corridor_notice && (
                <p className="text-[11px] text-[#e3c28d] bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded px-2.5 py-1.5">
                  {gpsData.off_corridor_notice}
                </p>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[#f5f3ef]/55">Device GPS Speed</span>
                <span className="font-mono tabular-nums font-semibold text-[#f5f3ef]">
                  {gpsData.gps_speed_kmh !== null ? `${gpsData.gps_speed_kmh} km/h` : 'Unavailable'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#f5f3ef]/55">Corridor Offset</span>
                <span className="font-mono tabular-nums text-[#f5f3ef]/90">
                  {gpsData.off_track_km} km ({gpsData.on_corridor ? 'On Corridor' : 'Off Corridor'})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#f5f3ef]/55">Nearest Station</span>
                <span className="font-mono text-[#f5f3ef]/90 text-right">
                  {gpsData.nearest_corridor_station
                    ? `${gpsData.nearest_corridor_station.code} (${gpsData.nearest_corridor_station.distance_km} km · ${gpsData.nearest_corridor_station.status})`
                    : '--'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#f5f3ef]/55">To Next Halt</span>
                <span className="font-mono tabular-nums text-[#f5f3ef]/90">
                  {gpsData.next_scheduled_halt
                    ? `${gpsData.next_scheduled_halt.code} · ${gpsData.distance_to_next_halt_km ?? '--'} km`
                    : '--'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#f5f3ef]/55">Schedule Variance</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    gpsData.schedule_variance_mins === null
                      ? 'text-[#f5f3ef]/55'
                      : gpsData.schedule_variance_mins > 5
                        ? 'text-[#e3c28d]'
                        : gpsData.schedule_variance_mins < -5
                          ? 'text-emerald-400'
                          : 'text-[#f5f3ef]'
                  }`}
                >
                  {gpsData.schedule_variance_mins === null
                    ? 'Outside window'
                    : gpsData.schedule_variance_mins > 0
                      ? `+${gpsData.schedule_variance_mins} min late`
                      : gpsData.schedule_variance_mins < 0
                        ? `${gpsData.schedule_variance_mins} min early`
                        : 'On Schedule'}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#f5f3ef]/62 leading-relaxed">
              When aboard the train, device Geolocation snaps your GPS coordinates onto the timetable-reconstructed station path to compute speed, nearest node, distance to next halt, and actual schedule variance.
            </p>
          )}
        </div>

        <p className="text-[11px] text-[#f5f3ef]/55 pt-2 border-t border-white/[0.07]">
          Ephemeral browser Geolocation API · Coordinates never stored.
        </p>
      </SurfaceSecondary>

      {/* Mode 3: External Live Delay API Adapter */}
      <SurfaceSecondary as="section" className="rounded-2xl p-4 flex flex-col justify-between space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
            <h3 className="text-sm font-semibold text-[#f5f3ef]">3. External Live API Proxy</h3>
            <span
              className={`font-mono text-[11px] font-medium ${
                liveApi.provider_live
                  ? 'text-emerald-400'
                  : liveApi.provider_configured
                    ? 'text-[#e3c28d]'
                    : 'text-[#f5f3ef]/55'
              }`}
            >
              {liveApi.provider_live
                ? 'CONNECTED'
                : liveApi.provider_configured
                  ? 'FALLBACK'
                  : 'UNCONFIGURED'}
            </span>
          </div>

          {liveApi.provider_live ? (
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#f5f3ef]/55">Live Reported Delay</span>
                <span className="font-mono tabular-nums font-semibold text-[#f5f3ef]">
                  {liveApi.delay_mins > 0
                    ? `+${liveApi.delay_mins} min late`
                    : liveApi.delay_mins < 0
                      ? `${liveApi.delay_mins} min early`
                      : 'Right Time'}
                </span>
              </div>
              {liveApi.current_station_name && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#f5f3ef]/55">Reported Station</span>
                  <span className="font-mono text-[#f5f3ef]/90 text-right">
                    {liveApi.current_station_code ? `${liveApi.current_station_code} · ` : ''}
                    {liveApi.current_station_name}
                  </span>
                </div>
              )}
              {liveApi.status_message && (
                <p className="text-xs text-[#f5f3ef]/80 bg-white/[0.03] border border-white/[0.10] rounded px-2.5 py-1.5">
                  {liveApi.status_message}
                </p>
              )}
              {liveApi.provider_host && (
                <div className="text-[11px] font-mono text-[#f5f3ef]/55">
                  Source: {liveApi.provider_host}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2 text-xs text-[#f5f3ef]/65 leading-relaxed">
              {liveApi.error && (
                <p className="text-[#e3c28d] bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded px-2.5 py-1.5">
                  {liveApi.error}
                </p>
              )}
              <p>
                Official CRIS/NTES does not publish a public bulk running-status feed. Configure server-side secrets (
                <code className="font-mono text-[11px] text-[#f5f3ef]/90">LIVE_RAIL_API_URL</code> &amp;{' '}
                <code className="font-mono text-[11px] text-[#f5f3ef]/90">LIVE_RAIL_API_KEY</code>) to shift map coordinates by upstream live delay minutes.
              </p>
              <p>
                Otherwise, Mode 1 displays scheduled IST position alongside the direct NTES verification link.
              </p>
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between text-[11px]">
          <span className="text-[#f5f3ef]/55">Server-side proxy only</span>
          <a
            href={ntesVerifyUrl}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[#e3c28d] hover:underline inline-flex items-center gap-1"
          >
            Open NTES <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </SurfaceSecondary>
    </div>
  );
};
