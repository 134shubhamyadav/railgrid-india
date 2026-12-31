import React, { useState } from 'react';
import { ArrowUpRight, Bookmark, Check, Copy, X } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { RG_EASE_SETTLE, RG_SPRING_LENS, ShimmerSkeleton } from './MotionPrimitives';
import { StationCongestionCard, type PlatformCongestionMetrics } from './StationCongestionCard';
import { useBookmarks } from '../hooks/useBookmarks';
import type { StationRecord, StationRenamingItem } from '../types/railway';

export interface StationDossier {
  station: StationRecord;
  passenger_boarding_eligible?: boolean;
  rename_history: StationRenamingItem | null;
  halting_train_count: number;
  halting_trains: Array<{
    train_number: string;
    train_name: string;
    train_type: string;
    train_status: string;
    origin_code: string;
    destination_code: string;
    arrival: string | null;
    departure: string | null;
    day_offset: number;
    halt_duration_minutes: number | null;
    stop_type: string;
    verification_status: string;
  }>;
  passing_train_count?: number;
  passing_trains?: Array<{
    train_number: string;
    train_name: string;
    train_type: string;
    train_status: string;
    origin_code: string;
    destination_code: string;
    passing_time: string | null;
    day_offset: number | null;
    status: string;
    boarding_allowed: boolean;
    verification_status: string;
  }>;
  connected_sections: Array<{
    neighbor_code: string;
    neighbor_name: string;
    neighbor_zone: string | null;
    combined_trains: number;
    sample_trains: string[];
  }>;
  platform_congestion?: PlatformCongestionMetrics;
}

interface StationDossierPanelProps {
  selectedCode: string;
  dossier: StationDossier | null;
  dossierLoading: boolean;
  dossierTrainTab: 'halting' | 'passing';
  prefersReducedMotion: boolean | null;
  isModal?: boolean;
  onChangeTrainTab: (tab: 'halting' | 'passing') => void;
  onSelectStation: (code: string) => void;
  onClose: () => void;
  onInspectTrain: (trainNumber: string) => void;
}

export const StationDossierPanel: React.FC<StationDossierPanelProps> = ({
  selectedCode,
  dossier,
  dossierLoading,
  dossierTrainTab,
  prefersReducedMotion,
  isModal = false,
  onChangeTrainTab,
  onSelectStation,
  onClose,
  onInspectTrain
}) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const { isStationSaved, toggleStation } = useBookmarks();
  const saved = isStationSaved(selectedCode);

  const handleCopyStation = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(selectedCode).catch(() => {});
    }
    setCopiedCode(selectedCode);
    toast.success(`Copied station ${selectedCode}`);
    setTimeout(() => setCopiedCode((prev) => (prev === selectedCode ? null : prev)), 1500);
  };

  return (
    <div className="space-y-5">
      {!isModal && (
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
          <div>
            <div className="font-mono text-xs text-[#e3c28d] font-semibold flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyStation}
                title="Copy station code"
                className="inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>{selectedCode}</span>
                {copiedCode === selectedCode ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 opacity-65" />
                )}
              </button>
              <span className="text-white/20">·</span>
              <span>{dossier?.station.station_id || 'Loading...'}</span>
            </div>
            <h2 className="font-serif text-xl font-normal tracking-tight text-[#f5f3ef] mt-0.5">
              {dossier?.station.station_name || selectedCode}
            </h2>
            {dossier && (
              <div className="mt-1 text-xs text-[#f5f3ef]/55">
                Zone {dossier.station.railway_zone_code || 'Unmapped'} · {dossier.station.state || 'State unmapped'} ·{' '}
                {dossier.station.verification_status}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const added = toggleStation({
                  code: selectedCode,
                  name: dossier?.station.station_name || selectedCode,
                  zone: dossier?.station.railway_zone_code ?? null
                });
                toast.success(added ? `Saved station ${selectedCode}` : `Removed ${selectedCode} from saved`);
              }}
              aria-pressed={saved}
              aria-label={saved ? `Remove ${selectedCode} from saved stations` : `Save station ${selectedCode}`}
              title={saved ? 'Remove from saved stations' : 'Save station to browser'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                saved
                  ? 'bg-[#e3c28d]/15 border-[#e3c28d]/45 text-[#e3c28d]'
                  : 'bg-white/[0.04] border-white/[0.10] text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
              <span>{saved ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close station dossier"
              className="p-1 text-[#f5f3ef]/45 hover:text-[#f5f3ef] rounded hover:bg-white/[0.06] rg-cta cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {dossierLoading && (
        <div className="space-y-3">
          <ShimmerSkeleton className="h-44 w-full rounded-lg" />
          <div className="grid grid-cols-2 gap-3">
            <ShimmerSkeleton className="h-14 rounded" />
            <ShimmerSkeleton className="h-14 rounded" />
          </div>
          <ShimmerSkeleton className="h-40 w-full rounded-md" />
        </div>
      )}

      {dossier && !dossierLoading && (
        <>
          {dossier.platform_congestion && (
            <StationCongestionCard
              stationCode={dossier.station.station_code}
              congestion={dossier.platform_congestion}
            />
          )}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-2.5 bg-white/[0.03] rounded border border-white/[0.07]">
              <div className="text-[#f5f3ef]/55">WGS84 Coordinates</div>
              <div className="font-mono tabular-nums text-[#f5f3ef] mt-0.5">
                {dossier.station.latitude !== null
                  ? `${dossier.station.latitude.toFixed(6)}, ${dossier.station.longitude?.toFixed(6)}`
                  : 'Missing in source'}
              </div>
            </div>
            <div className="p-2.5 bg-white/[0.03] rounded border border-white/[0.07]">
              <div className="text-[#f5f3ef]/55">Coordinate Quality</div>
              <div className="font-mono text-[#f5f3ef] mt-0.5">{dossier.station.coordinate_status}</div>
            </div>
          </div>

          {dossier.station.remarks && (
            <div className="text-xs text-[#e3c28d] bg-[#e3c28d]/10 border border-[#e3c28d]/30 rounded-md p-2.5">
              {dossier.station.remarks}
            </div>
          )}

          {/* Connected Timetable Sections */}
          <div>
            <div className="text-xs font-semibold text-[#f5f3ef]/90 mb-2">
              Timetable-Reconstructed Connectivity Sections ({dossier.connected_sections.length})
            </div>
            <div className="max-h-36 overflow-y-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md divide-y divide-white/[0.06]">
              {dossier.connected_sections.slice(0, 15).map((sec) => (
                <motion.button
                  key={sec.neighbor_code}
                  type="button"
                  onClick={() => onSelectStation(sec.neighbor_code)}
                  whileHover={prefersReducedMotion ? undefined : { x: 3 }}
                  transition={{ duration: 0.14, ease: RG_EASE_SETTLE }}
                  className="w-full px-3 py-1.5 text-left hover:bg-white/[0.04] flex items-center justify-between text-xs transition-colors cursor-pointer"
                >
                  <div>
                    <span className="font-mono font-semibold text-[#f5f3ef] mr-1.5">{sec.neighbor_code}</span>
                    <span className="text-[#f5f3ef]/68">{sec.neighbor_name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[#f5f3ef]/55">
                    {sec.combined_trains} trains
                  </span>
                </motion.button>
              ))}
              {dossier.connected_sections.length === 0 && (
                <div className="p-3 text-xs text-[#f5f3ef]/55">No timetable-reconstructed adjacent edges.</div>
              )}
            </div>
          </div>

          {dossier.passenger_boarding_eligible === false && (
            <div className="text-xs text-[#f08a6b] bg-[#f08a6b]/12 border border-[#f08a6b]/35 rounded-md p-2.5">
              <strong>Non-Passenger Node:</strong> Operational cabin or freight/goods yard. Passenger boarding,
              alighting, and interchange are disabled for this node.
            </div>
          )}

          {/* Separated Scheduled Halting vs Passing-Through Trains */}
          <div className="space-y-2">
            <div role="tablist" aria-label="Station train breakdown" className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-full text-xs">
              {(
                [
                  { id: 'halting', label: `Scheduled Halts (${dossier.halting_train_count.toLocaleString()})` },
                  { id: 'passing', label: `Passing-Through (${(dossier.passing_train_count ?? 0).toLocaleString()})` }
                ] as const
              ).map((tab) => {
                const active = dossierTrainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => onChangeTrainTab(tab.id)}
                    className={`relative flex-1 px-2.5 py-1.5 rounded-full font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                      active ? 'text-[#17161a]' : 'text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={isModal ? 'station-modal-tab-lens' : 'station-dossier-tab-lens'}
                        transition={RG_SPRING_LENS}
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#f3f0e8] rounded-full"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {dossierTrainTab === 'halting' ? (
              <div className="max-h-72 overflow-y-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                    <tr>
                      <th className="py-1.5 px-2.5">Train (Boarding Permitted)</th>
                      <th className="py-1.5 px-2.5">Arr</th>
                      <th className="py-1.5 px-2.5">Dep</th>
                      <th className="py-1.5 px-2.5 text-right">Halt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {dossier.halting_trains.map((tr) => (
                      <tr
                        key={tr.train_number}
                        tabIndex={0}
                        onClick={() => onInspectTrain(tr.train_number)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onInspectTrain(tr.train_number);
                          }
                        }}
                        className="hover:bg-[#e3c28d]/[0.09] cursor-pointer focus-visible:outline-none focus-visible:bg-[#e3c28d]/[0.12]"
                      >
                        <td className="py-1.5 px-2.5">
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-semibold text-[#e3c28d]">{tr.train_number}</span>
                            <span className="text-[#f5f3ef]/90 truncate max-w-[170px]">{tr.train_name}</span>
                            <ArrowUpRight className="w-3 h-3 text-[#f5f3ef]/45 shrink-0" />
                          </div>
                          <div className="text-[10px] text-[#f5f3ef]/55">
                            {tr.origin_code} → {tr.destination_code} · {tr.train_type}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#f5f3ef]/80">
                          {tr.arrival || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#f5f3ef]/80">
                          {tr.departure || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#f5f3ef]/55">
                          {tr.halt_duration_minutes !== null
                            ? `${tr.halt_duration_minutes}m`
                            : tr.stop_type === 'ORIGIN'
                              ? 'Orig'
                              : 'Dest'}
                        </td>
                      </tr>
                    ))}
                    {dossier.halting_trains.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#f5f3ef]/55">
                          No verified scheduled passenger halts at this station.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                    <tr>
                      <th className="py-1.5 px-2.5">Non-Stop Train (No Boarding)</th>
                      <th className="py-1.5 px-2.5">Pass (IST)</th>
                      <th className="py-1.5 px-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {(dossier.passing_trains || []).map((tr) => (
                      <tr
                        key={tr.train_number}
                        tabIndex={0}
                        onClick={() => onInspectTrain(tr.train_number)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onInspectTrain(tr.train_number);
                          }
                        }}
                        className="hover:bg-white/[0.04] cursor-pointer focus-visible:outline-none focus-visible:bg-white/[0.08]"
                      >
                        <td className="py-1.5 px-2.5">
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-semibold text-[#f5f3ef]/85">{tr.train_number}</span>
                            <span className="text-[#f5f3ef]/80 truncate max-w-[170px]">{tr.train_name}</span>
                            <ArrowUpRight className="w-3 h-3 text-[#f5f3ef]/45 shrink-0" />
                          </div>
                          <div className="text-[10px] text-[#f5f3ef]/45">
                            {tr.origin_code} → {tr.destination_code} · {tr.train_type}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#f5f3ef]/68">
                          {tr.passing_time || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-[10px] text-[#f5f3ef]/55">
                          {tr.status === 'PASSING_THROUGH' ? 'PASSING' : tr.status}
                        </td>
                      </tr>
                    ))}
                    {(!dossier.passing_trains || dossier.passing_trains.length === 0) && (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-[#f5f3ef]/55">
                          No non-stopping passing-through trains logged at this station.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
