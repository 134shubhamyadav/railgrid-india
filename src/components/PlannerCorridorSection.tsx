import React from 'react';
import { SurfaceSecondary } from './ui/card';

export interface PlannerCorridorNode {
  section_seq: number;
  code: string;
  name: string;
  arr: string | null;
  dep: string | null;
  pass: string | null;
  day: number | null;
  halt: number | null;
  status: string;
}

export interface PlannerCorridorPayload {
  train: { train_number: string; train_name: string };
  from: { code: string };
  to: { code: string };
  summary: {
    total_corridor_nodes: number;
    scheduled_halt_count: number;
    passing_through_count: number;
    passing_with_verified_time: number;
    operational_stop_count: number;
  };
  nodes: PlannerCorridorNode[];
}

interface PlannerCorridorSectionProps {
  corridorData: PlannerCorridorPayload | null;
  corridorLoading: boolean;
  corridorFilter: 'ALL' | 'HALTS' | 'PASSING';
  onChangeFilter: (mode: 'ALL' | 'HALTS' | 'PASSING') => void;
  onInspectStation: (code: string) => void;
  onHoverStation: (code: string | null) => void;
}

export const PlannerCorridorSection: React.FC<PlannerCorridorSectionProps> = ({
  corridorData,
  corridorLoading,
  corridorFilter,
  onChangeFilter,
  onInspectStation,
  onHoverStation
}) => {
  if (!corridorData && !corridorLoading) return null;

  return (
    <SurfaceSecondary as="section" className="rounded-2xl p-4 sm:p-5 space-y-3">
      {corridorLoading ? (
        <div className="py-8 text-center text-xs text-[#f5f3ef]/55">
          Analyzing audited corridor traversal sequence between stations...
        </div>
      ) : (
        corridorData && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-white/[0.07]">
              <div>
                <h2 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                  Train-Specific Corridor Traversal:{' '}
                  <span className="font-mono text-[#e3c28d]">{corridorData.train.train_number}</span>{' '}
                  {corridorData.train.train_name} ({corridorData.from.code} → {corridorData.to.code})
                </h2>
                <p className="text-xs text-[#f5f3ef]/55 mt-0.5 font-mono tabular-nums">
                  {corridorData.summary.total_corridor_nodes} corridor nodes ·{' '}
                  <span className="text-emerald-400 font-medium">
                    {corridorData.summary.scheduled_halt_count} scheduled halts
                  </span>{' '}
                  ·{' '}
                  <span className="text-[#f5f3ef]/80 font-medium">
                    {corridorData.summary.passing_through_count} passing-through (non-stop
                    {corridorData.summary.passing_with_verified_time > 0
                      ? `, ${corridorData.summary.passing_with_verified_time} timed`
                      : ''}
                    )
                  </span>
                  {corridorData.summary.operational_stop_count > 0 &&
                    ` · ${corridorData.summary.operational_stop_count} operational`}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-md text-xs">
                {(
                  [
                    ['ALL', `All (${corridorData.summary.total_corridor_nodes})`],
                    ['HALTS', `Scheduled Halts (${corridorData.summary.scheduled_halt_count})`],
                    ['PASSING', `Passing-Through (${corridorData.summary.passing_through_count})`]
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeFilter(mode)}
                    aria-pressed={corridorFilter === mode}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                      corridorFilter === mode
                        ? 'bg-[#f3f0e8] text-[#17161a]'
                        : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[380px] bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                  <tr>
                    <th className="py-2 px-3">Seq</th>
                    <th className="py-2 px-3">Station</th>
                    <th className="py-2 px-3">Arrival</th>
                    <th className="py-2 px-3">Departure</th>
                    <th className="py-2 px-3">Passing Time</th>
                    <th className="py-2 px-3 text-right">Day</th>
                    <th className="py-2 px-3 text-right">Halt</th>
                    <th className="py-2 px-3">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]" onMouseLeave={() => onHoverStation(null)}>
                  {corridorData.nodes
                    .filter((n) => {
                      if (corridorFilter === 'HALTS')
                        return n.status === 'ORIGIN' || n.status === 'DESTINATION' || n.status === 'SCHEDULED_HALT';
                      if (corridorFilter === 'PASSING')
                        return n.status === 'PASSING_THROUGH' || n.status === 'OPERATIONAL_STOP';
                      return true;
                    })
                    .map((n) => {
                      const isHalt =
                        n.status === 'ORIGIN' || n.status === 'DESTINATION' || n.status === 'SCHEDULED_HALT';
                      return (
                        <tr
                          key={`${n.section_seq}-${n.code}`}
                          onMouseEnter={() => onHoverStation(n.code)}
                          className={
                            isHalt
                              ? 'bg-transparent hover:bg-white/[0.04]'
                              : 'bg-white/[0.025] text-[#f5f3ef]/55 hover:bg-white/[0.06]'
                          }
                        >
                          <td className="py-1.5 px-3 font-mono tabular-nums text-[#f5f3ef]/45">{n.section_seq}</td>
                          <td className="py-1.5 px-3">
                            <button
                              type="button"
                              onClick={() => onInspectStation(n.code)}
                              className="inline-flex items-center gap-1.5 hover:text-[#e3c28d] text-left cursor-pointer"
                            >
                              <span
                                className={`font-mono ${isHalt ? 'font-semibold text-[#e3c28d]' : 'text-[#f5f3ef]/68'}`}
                              >
                                {n.code}
                              </span>
                              <span className={isHalt ? 'font-medium text-[#f5f3ef]' : 'text-[#f5f3ef]/62'}>
                                {n.name}
                              </span>
                            </button>
                          </td>
                          <td className="py-1.5 px-3 font-mono tabular-nums">{n.arr || '—'}</td>
                          <td className="py-1.5 px-3 font-mono tabular-nums">{n.dep || '—'}</td>
                          <td className="py-1.5 px-3 font-mono tabular-nums text-[#f5f3ef]/62">{n.pass || '—'}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                            {n.day !== null && n.day !== undefined ? `+${n.day}` : '—'}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                            {n.halt !== null ? `${n.halt}m` : '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            <span
                              className={
                                isHalt
                                  ? 'text-emerald-400 font-medium'
                                  : n.status === 'PASSING_THROUGH'
                                    ? 'text-[#f5f3ef]/55'
                                    : 'text-[#e3c28d]'
                              }
                            >
                              {n.status === 'PASSING_THROUGH'
                                ? 'Passes Without Halt'
                                : n.status === 'SCHEDULED_HALT'
                                  ? 'Scheduled Halt'
                                  : n.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </SurfaceSecondary>
  );
};
