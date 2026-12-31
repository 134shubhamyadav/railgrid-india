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
          <Bookmark className="w-4 h-4 text-[#0049ff]" />
          <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#0f172a]">
            Saved in this browser
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            ({totalCount} offline-ready)
          </span>
        </div>
        <button
          type="button"
          onClick={clearAll}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs text-slate-500 hover:text-red-600 rounded-full bg-slate-50 border border-slate-200/80 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear all</span>
        </button>
      </div>

      <SurfaceSecondary className="rounded-2xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Saved Routes / OD Pairs */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Route className="w-3.5 h-3.5 text-[#0049ff]" />
            <span>Saved Routes ({bookmarks.trips.length})</span>
          </div>
          {bookmarks.trips.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              Bookmark any route in Journey Planner for 1-click launch.
            </div>
          ) : (
            <div className="space-y-1.5">
              {bookmarks.trips.slice(0, 6).map((trip) => (
                <div
                  key={trip.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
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
                    <div className="font-mono text-xs font-semibold text-[#0049ff] flex items-center gap-1">
                      <span>{trip.fromCode}</span>
                      <ArrowRight className="w-3 h-3" />
                      <span>{trip.toCode}</span>
                    </div>
                    {(trip.fromName || trip.toName) && (
                      <div className="text-[11px] text-slate-500 truncate">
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
                    className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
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
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <TrainFront className="w-3.5 h-3.5 text-[#0049ff]" />
            <span>Saved Trains ({bookmarks.trains.length})</span>
          </div>
          {bookmarks.trains.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              Save any train in the Trains inspector for quick timetable access.
            </div>
          ) : (
            <div className="space-y-1.5">
              {bookmarks.trains.slice(0, 6).map((tr) => (
                <div
                  key={tr.number}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onInspectTrain(tr.number)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#0f172a] truncate">
                      <span className="font-mono text-[#0049ff] font-semibold mr-1.5">{tr.number}</span>
                      {tr.name}
                    </div>
                    {tr.route && (
                      <div className="text-[11px] font-mono text-slate-500 truncate">{tr.route}</div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTrain({ number: tr.number, name: tr.name })}
                    aria-label={`Remove saved train ${tr.number}`}
                    className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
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
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <MapPin className="w-3.5 h-3.5 text-[#0049ff]" />
            <span>Saved Stations ({bookmarks.stations.length})</span>
          </div>
          {bookmarks.stations.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              Bookmark stations in the Stations Atlas for fast congestion checks.
            </div>
          ) : (
            <div className="space-y-1.5">
              {bookmarks.stations.slice(0, 6).map((st) => (
                <div
                  key={st.code}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onInspectStation(st.code)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#0f172a] truncate">
                      <span className="font-mono text-[#0049ff] font-semibold mr-1.5">{st.code}</span>
                      {st.name}
                    </div>
                    {st.zone && (
                      <div className="text-[11px] font-mono text-slate-500">Zone {st.zone}</div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleStation({ code: st.code, name: st.name })}
                    aria-label={`Remove saved station ${st.code}`}
                    className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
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
