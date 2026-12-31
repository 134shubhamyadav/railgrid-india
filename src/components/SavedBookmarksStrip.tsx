import React from 'react';
import { ArrowRight, Bookmark, MapPin, Route, TrainFront, Trash2, X } from 'lucide-react';
import { SurfaceSecondary } from './ui/card';
import { useBookmarks } from '../hooks/useBookmarks';
import type { JourneyLaunchParams } from './HomeHubView';

interface SavedBookmarksStripProps {
  onLaunchJourney: (params: JourneyLaunchParams) => void;
  onInspectTrain: (trainNumber: string) => void;
  onInspectStation: (stationCode: string) => void;
}

export const SavedBookmarksStrip: React.FC<SavedBookmarksStripProps> = ({
  onLaunchJourney,
  onInspectTrain,
  onInspectStation
}) => {
  const { bookmarks, totalCount, toggleStation, toggleTrain, toggleTrip, clearAll } =
    useBookmarks();

  if (totalCount === 0) {
    return null;
  }

  return (
    <section aria-label="Saved browser bookmarks" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-[#e3c28d]" />
          <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#f5f3ef]">
            Saved in this browser
          </h2>
          <span className="font-mono text-xs text-[#f5f3ef]/48 tabular-nums">
            ({totalCount} offline-ready)
          </span>
        </div>
        <button
          type="button"
          onClick={clearAll}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs text-[#f5f3ef]/58 hover:text-[#f08a6b] rounded-full bg-white/[0.04] border border-white/[0.08] transition-colors cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear all</span>
        </button>
      </div>

      <SurfaceSecondary className="rounded-2xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Saved Routes / OD Pairs */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#f5f3ef]/68">
            <Route className="w-3.5 h-3.5 text-[#e3c28d]" />
            <span>Saved Routes ({bookmarks.trips.length})</span>
          </div>
          {bookmarks.trips.length === 0 ? (
            <div className="text-xs text-[#f5f3ef]/42 py-2">
              Bookmark any route in Journey Planner for 1-click launch.
            </div>
          ) : (
            <div className="space-y-1.5">
              {bookmarks.trips.slice(0, 6).map((trip) => (
                <div
                  key={trip.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/[0.08] hover:border-[#e3c28d]/35 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchJourney({
                        from: trip.fromCode,
                        to: trip.toCode,
                        daysAhead: 60,
                        quota: 'GN'
                      })
                    }
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="font-mono text-xs font-semibold text-[#e3c28d] flex items-center gap-1">
                      <span>{trip.fromCode}</span>
                      <ArrowRight className="w-3 h-3" />
                      <span>{trip.toCode}</span>
                    </div>
                    {(trip.fromName || trip.toName) && (
                      <div className="text-[11px] text-[#f5f3ef]/55 truncate">
                        {trip.fromName || trip.fromCode} to {trip.toName || trip.toCode}
                      </div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toggleTrip({
                        fromCode: trip.fromCode,
                        toCode: trip.toCode
                      })
                    }
                    aria-label={`Remove saved route ${trip.fromCode} to ${trip.toCode}`}
                    className="p-1 text-[#f5f3ef]/40 hover:text-[#f08a6b] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Saved Trains */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#f5f3ef]/68">
            <TrainFront className="w-3.5 h-3.5 text-[#e3c28d]" />
            <span>Saved Trains ({bookmarks.trains.length})</span>
          </div>
          {bookmarks.trains.length === 0 ? (
            <div className="text-xs text-[#f5f3ef]/42 py-2">
              Save any train in the Trains inspector for quick timetable access.
            </div>
          ) : (
            <div className="space-y-1.5">
              {bookmarks.trains.slice(0, 6).map((tr) => (
                <div
                  key={tr.number}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/[0.08] hover:border-[#e3c28d]/35 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onInspectTrain(tr.number)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#f5f3ef] truncate">
                      <span className="font-mono text-[#e3c28d] font-semibold mr-1.5">{tr.number}</span>
                      {tr.name}
                    </div>
                    {tr.route && (
                      <div className="text-[11px] font-mono text-[#f5f3ef]/52 truncate">{tr.route}</div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTrain({ number: tr.number, name: tr.name })}
                    aria-label={`Remove saved train ${tr.number}`}
                    className="p-1 text-[#f5f3ef]/40 hover:text-[#f08a6b] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Saved Stations */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#f5f3ef]/68">
            <MapPin className="w-3.5 h-3.5 text-[#e3c28d]" />
            <span>Saved Stations ({bookmarks.stations.length})</span>
          </div>
          {bookmarks.stations.length === 0 ? (
            <div className="text-xs text-[#f5f3ef]/42 py-2">
              Bookmark stations in the Stations Atlas for fast congestion checks.
            </div>
          ) : (
            <div className="space-y-1.5">
              {bookmarks.stations.slice(0, 6).map((st) => (
                <div
                  key={st.code}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/[0.08] hover:border-[#e3c28d]/35 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onInspectStation(st.code)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#f5f3ef] truncate">
                      <span className="font-mono text-[#e3c28d] font-semibold mr-1.5">{st.code}</span>
                      {st.name}
                    </div>
                    {st.zone && (
                      <div className="text-[11px] font-mono text-[#f5f3ef]/52">Zone {st.zone}</div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleStation({ code: st.code, name: st.name })}
                    aria-label={`Remove saved station ${st.code}`}
                    className="p-1 text-[#f5f3ef]/40 hover:text-[#f08a6b] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </SurfaceSecondary>
    </section>
  );
};
