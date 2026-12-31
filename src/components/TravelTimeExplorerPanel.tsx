import React, { useEffect, useState } from 'react';
import { ArrowRight, Clock, Compass, LocateFixed, MapPin, Search, TrainFront } from 'lucide-react';
import { toast } from 'sonner';
import { StationAutocompleteInput } from './StationAutocompleteInput';
import { SurfacePrimary, SurfaceSecondary } from './ui/card';
import { ShimmerSkeleton } from './MotionPrimitives';
import { formatMinutes } from '../types/railway';

interface ReachableDestination {
  station_code: string;
  station_name: string;
  state: string | null;
  railway_zone_code: string | null;
  latitude: number | null;
  longitude: number | null;
  scheduled_train_count: number;
  fastest_mins: number;
  service_count: number;
  sample_train: {
    train_number: string;
    train_name: string;
    train_type: string;
    departure_time: string | null;
    arrival_time: string | null;
    stops_between: number;
    classes: string[];
  };
}

interface ReachableResponse {
  from: {
    station_code: string;
    station_name: string;
    state: string | null;
  };
  query: {
    maxHours: number;
    window: string;
    day: string;
  };
  total_reachable: number;
  destinations: ReachableDestination[];
}

interface TravelTimeExplorerPanelProps {
  defaultOrigin?: string;
  onLaunchRoute: (from: string, to: string) => void;
  onInspectStation: (code: string) => void;
  onInspectTrain: (trainNumber: string) => void;
}

const DURATION_PRESETS = [4, 8, 12, 24] as const;

export const TravelTimeExplorerPanel: React.FC<TravelTimeExplorerPanelProps> = ({
  defaultOrigin,
  onLaunchRoute,
  onInspectStation,
  onInspectTrain
}) => {
  const [originCode, setOriginCode] = useState(defaultOrigin || 'NDLS');
  const [maxHours, setMaxHours] = useState<number>(8);
  const [timeWindow, setTimeWindow] = useState<'any' | 'morning' | 'afternoon' | 'evening' | 'overnight'>('any');
  const [dayFilter, setDayFilter] = useState<string>('all');
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ReachableResponse | null>(null);

  const fetchReachable = React.useCallback(
    async (
      code = originCode,
      hours = maxHours,
      win = timeWindow,
      day = dayFilter
    ) => {
      const clean = code.trim().toUpperCase();
      if (!clean) {
        setError('Please select an origin station.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          from: clean,
          maxHours: String(hours),
          window: win,
          day,
          limit: '48'
        });
        const res = await fetch(`/api/explore/reachable?${params.toString()}`);
        const json = (await res.json()) as ReachableResponse & { error?: string };
        if (!res.ok) {
          setError(json.error || 'Could not compute reachable stations.');
          setData(null);
        } else {
          setData(json);
        }
      } catch {
        setError('Network error while querying reachable destinations.');
      } finally {
        setLoading(false);
      }
    },
    [originCode, maxHours, timeWindow, dayFilter]
  );

  useEffect(() => {
    fetchReachable(originCode, maxHours, timeWindow, dayFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const params = new URLSearchParams({
            lat: String(pos.coords.latitude),
            lng: String(pos.coords.longitude),
            radiusKm: '45'
          });
          const res = await fetch(`/api/stations/nearby?${params.toString()}`);
          const json = (await res.json()) as {
            items?: Array<{ station_code: string; station_name: string; geodesic_distance_km: number; scheduled_train_count: number }>;
          };
          const items = json.items || [];
          const best =
            items.find((s) => s.scheduled_train_count >= 15) || items[0];
          if (!best) {
            toast.error('No railway station found within 45 km of your coordinates.');
          } else {
            setOriginCode(best.station_code);
            toast.success(
              `Nearest junction: ${best.station_code} (${best.station_name}, ${best.geodesic_distance_km} km away)`
            );
            fetchReachable(best.station_code, maxHours, timeWindow, dayFilter);
          }
        } catch {
          toast.error('Failed to look up nearby stations.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        toast.error('Location access denied or unavailable.');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="space-y-5">
      <SurfacePrimary className="rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#e3c28d]">
              <Compass className="w-3.5 h-3.5" />
              <span>Travel-Time Reachability Explorer</span>
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#f5f3ef] mt-0.5">
              Where can you travel within {maxHours} hours?
            </h2>
          </div>

          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-xs font-medium text-[#e3c28d] transition-colors cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{locating ? 'Locating...' : 'Use My Location'}</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchReachable();
          }}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4">
            <StationAutocompleteInput
              id="explore-origin-station"
              label="Departing From"
              value={originCode}
              onChange={(code) => setOriginCode(code)}
              placeholder="Origin station or code"
            />
          </div>

          <div className="md:col-span-3">
            <div className="text-xs font-medium text-[#f5f3ef]/68 mb-1.5">Max Travel Time</div>
            <div className="flex items-center gap-1 p-1 bg-black/40 border border-white/[0.10] rounded-xl">
              {DURATION_PRESETS.map((hrs) => {
                const active = maxHours === hrs;
                return (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => {
                      setMaxHours(hrs);
                      fetchReachable(originCode, hrs, timeWindow, dayFilter);
                    }}
                    className={`flex-1 py-1.5 text-xs font-mono font-medium rounded-lg transition-colors cursor-pointer ${
                      active ? 'bg-[#f3f0e8] text-[#17161a]' : 'text-[#f5f3ef]/70 hover:text-[#f5f3ef]'
                    }`}
                  >
                    {hrs}h
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-3 grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="explore-dep-window" className="block text-xs font-medium text-[#f5f3ef]/68 mb-1.5">
                Departure
              </label>
              <select
                id="explore-dep-window"
                value={timeWindow}
                onChange={(e) => {
                  const nextWin = e.target.value as typeof timeWindow;
                  setTimeWindow(nextWin);
                  fetchReachable(originCode, maxHours, nextWin, dayFilter);
                }}
                className="hg-select w-full h-[38px] px-2.5 text-xs rounded-xl"
              >
                <option value="any">Any Time</option>
                <option value="morning">Morning (05–12h)</option>
                <option value="afternoon">Afternoon (12–17h)</option>
                <option value="evening">Evening (17–22h)</option>
                <option value="overnight">Night (22–05h)</option>
              </select>
            </div>
            <div>
              <label htmlFor="explore-day-filter" className="block text-xs font-medium text-[#f5f3ef]/68 mb-1.5">
                Weekday
              </label>
              <select
                id="explore-day-filter"
                value={dayFilter}
                onChange={(e) => {
                  const nextDay = e.target.value;
                  setDayFilter(nextDay);
                  fetchReachable(originCode, maxHours, timeWindow, nextDay);
                }}
                className="hg-select w-full h-[38px] px-2.5 text-xs rounded-xl"
              >
                <option value="all">All Days</option>
                <option value="Friday">Friday</option>
                <option value="Saturday">Saturday</option>
                <option value="Sunday">Sunday</option>
                <option value="Monday">Monday</option>
                <option value="Tuesday">Tuesday</option>
                <option value="Wednesday">Wednesday</option>
                <option value="Thursday">Thursday</option>
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="hg-paper-cta w-full h-[38px] rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{loading ? 'Scanning...' : 'Explore'}</span>
            </button>
          </div>
        </form>
      </SurfacePrimary>

      {error && (
        <SurfaceSecondary className="rounded-2xl p-4 text-xs text-[#f08a6b] border border-[#f08a6b]/30">
          {error}
        </SurfaceSecondary>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ShimmerSkeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : data && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#f5f3ef]/62">
            <span>
              Direct passenger stations reachable from{' '}
              <strong className="font-mono text-[#e3c28d]">{data.from.station_code}</strong> ({data.from.station_name})
              within {data.query.maxHours}h
            </span>
            <span className="font-mono tabular-nums">
              Showing {data.destinations.length} of {data.total_reachable.toLocaleString()} reachable destinations
            </span>
          </div>

          {data.destinations.length === 0 ? (
            <SurfaceSecondary className="rounded-2xl p-8 text-center text-xs text-[#f5f3ef]/55">
              No direct active long-distance destinations matched this duration/time filter from {data.from.station_code}. Try expanding hours or switching to &ldquo;Any Time&rdquo;.
            </SurfaceSecondary>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {data.destinations.map((dest) => (
                <SurfaceSecondary
                  key={dest.station_code}
                  className="rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[#e3c28d]/35 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectStation(dest.station_code)}
                        className="text-left min-w-0 group cursor-pointer"
                      >
                        <div className="font-mono text-xs font-semibold text-[#e3c28d] flex items-center gap-1.5">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>{dest.station_code}</span>
                          {dest.railway_zone_code && (
                            <span className="text-[#f5f3ef]/45 font-normal">· {dest.railway_zone_code}</span>
                          )}
                        </div>
                        <div className="font-serif text-lg text-[#f5f3ef] group-hover:text-[#e3c28d] transition-colors truncate mt-0.5">
                          {dest.station_name}
                        </div>
                        {dest.state && (
                          <div className="text-[11px] text-[#f5f3ef]/50 truncate">{dest.state}</div>
                        )}
                      </button>

                      <div className="text-right shrink-0">
                        <div className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>{formatMinutes(dest.fastest_mins)}</span>
                        </div>
                        <div className="text-[11px] font-mono text-[#f5f3ef]/48 mt-0.5">
                          {dest.service_count} train{dest.service_count > 1 ? 's' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="px-3 py-2 rounded-xl bg-black/35 border border-white/[0.07] text-xs space-y-1">
                      <button
                        type="button"
                        onClick={() => onInspectTrain(dest.sample_train.train_number)}
                        className="flex items-center gap-1.5 text-left hover:text-[#e3c28d] w-full truncate cursor-pointer"
                      >
                        <TrainFront className="w-3 h-3 text-[#e3c28d] shrink-0" />
                        <span className="font-mono font-semibold text-[#e3c28d]">
                          {dest.sample_train.train_number}
                        </span>
                        <span className="text-[#f5f3ef]/85 truncate">{dest.sample_train.train_name}</span>
                      </button>
                      <div className="flex items-center justify-between font-mono text-[11px] text-[#f5f3ef]/58">
                        <span>
                          Dep {dest.sample_train.departure_time || '--'} → Arr{' '}
                          {dest.sample_train.arrival_time || '--'}
                        </span>
                        <span>{dest.sample_train.stops_between} stops</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onLaunchRoute(data.from.station_code, dest.station_code)}
                    className="w-full h-9 rounded-full bg-white/[0.06] hover:bg-[#f3f0e8] text-[#f5f3ef] hover:text-[#17161a] border border-white/[0.12] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Compare all trains</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </SurfaceSecondary>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
