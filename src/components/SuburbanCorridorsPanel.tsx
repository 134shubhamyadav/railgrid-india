import React, { useEffect, useState } from 'react';
import { ArrowRight, Clock, TrainFront } from 'lucide-react';
import { SurfacePrimary, SurfaceSecondary } from './ui/card';
import { ShimmerSkeleton } from './MotionPrimitives';
import { formatMinutes } from '../types/railway';

interface SuburbanNetworkStat {
  network: string;
  train_count: number;
  corridor_count: number;
}

interface SuburbanCorridorItem {
  network: string;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  train_count: number;
  first_departure: string | null;
  last_departure: string | null;
  avg_duration_mins: number | null;
  sample_trains: Array<{
    train_number: string;
    train_name: string;
    departure_time: string | null;
    arrival_time: string | null;
    total_travel_mins: number | null;
  }>;
}

interface SuburbanCorridorsPayload {
  network_filter: string;
  total_corridors_matched: number;
  networks: SuburbanNetworkStat[];
  corridors: SuburbanCorridorItem[];
}

interface SuburbanCorridorsPanelProps {
  onLaunchRoute: (from: string, to: string) => void;
  onInspectTrain: (trainNumber: string) => void;
  onInspectStation: (code: string) => void;
}

export const SuburbanCorridorsPanel: React.FC<SuburbanCorridorsPanelProps> = ({
  onLaunchRoute,
  onInspectTrain,
  onInspectStation
}) => {
  const [selectedNetwork, setSelectedNetwork] = useState<string>('ALL');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SuburbanCorridorsPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/suburban/corridors?network=${encodeURIComponent(selectedNetwork)}&limit=60`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: SuburbanCorridorsPayload | null) => {
        if (!cancelled) setData(json);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedNetwork]);

  return (
    <div className="space-y-5">
      <SurfacePrimary className="rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#e3c28d]">
            <TrainFront className="w-3.5 h-3.5" />
            <span>LOCAL_SUBURBAN &amp; MEMU Commuter Directory</span>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#f5f3ef] mt-0.5">
            City Suburban Rail &amp; EMU Corridors
          </h2>
          <p className="text-xs text-[#f5f3ef]/62 mt-1">
            Dedicated commuter rail timetable view separated from long-distance Express &amp; Superfast services.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedNetwork('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              selectedNetwork === 'ALL'
                ? 'bg-[#f3f0e8] text-[#17161a]'
                : 'bg-white/[0.06] text-[#f5f3ef]/75 hover:bg-white/[0.12]'
            }`}
          >
            All Networks
          </button>
          {(data?.networks || []).map((net) => {
            const active = selectedNetwork === net.network;
            return (
              <button
                key={net.network}
                type="button"
                onClick={() => setSelectedNetwork(net.network)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#f3f0e8] text-[#17161a]'
                    : 'bg-white/[0.06] text-[#f5f3ef]/75 hover:bg-white/[0.12]'
                }`}
              >
                {net.network.replace(/_/g, ' ')}{' '}
                <span className="font-mono text-[11px] opacity-75">({net.train_count})</span>
              </button>
            );
          })}
        </div>
      </SurfacePrimary>

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[0, 1, 2, 3].map((i) => (
            <ShimmerSkeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {data.corridors.map((c) => (
            <SurfaceSecondary
              key={`${c.network}-${c.origin_code}-${c.destination_code}`}
              className="rounded-2xl p-4 space-y-3 hover:border-[#e3c28d]/35 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] text-[#e3c28d] uppercase">
                    {c.network.replace(/_/g, ' ')}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-sm font-medium text-[#f5f3ef]">
                    <button
                      type="button"
                      onClick={() => onInspectStation(c.origin_code)}
                      className="hover:text-[#e3c28d] cursor-pointer"
                    >
                      <span className="font-mono text-[#e3c28d]">{c.origin_code}</span> {c.origin_name}
                    </button>
                    <ArrowRight className="w-3.5 h-3.5 text-[#f5f3ef]/45" />
                    <button
                      type="button"
                      onClick={() => onInspectStation(c.destination_code)}
                      className="hover:text-[#e3c28d] cursor-pointer"
                    >
                      <span className="font-mono text-[#e3c28d]">{c.destination_code}</span> {c.destination_name}
                    </button>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                    {c.train_count} services
                  </div>
                  {c.avg_duration_mins && (
                    <div className="font-mono text-[11px] text-[#f5f3ef]/55 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      avg {formatMinutes(c.avg_duration_mins)}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/[0.07] font-mono text-[11px] text-[#f5f3ef]/72">
                <span>First: {c.first_departure || '—'} IST</span>
                <span>Last: {c.last_departure || '—'} IST</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {c.sample_trains.slice(0, 4).map((tr) => (
                    <button
                      key={tr.train_number}
                      type="button"
                      onClick={() => onInspectTrain(tr.train_number)}
                      title={`${tr.train_name} (${tr.departure_time || '--'})`}
                      className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.10] text-[#f5f3ef]/80 hover:border-[#e3c28d]/50 hover:text-[#e3c28d] cursor-pointer"
                    >
                      {tr.train_number} · {tr.departure_time || '--'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onLaunchRoute(c.origin_code, c.destination_code)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#e3c28d] hover:text-[#f5f3ef] whitespace-nowrap cursor-pointer"
                >
                  <span>Full timetable</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </SurfaceSecondary>
          ))}
        </div>
      )}
    </div>
  );
};
