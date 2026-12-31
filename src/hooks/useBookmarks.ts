import { useCallback, useEffect, useState } from 'react';

export const BOOKMARKS_STORAGE_KEY = 'railgrid_bookmarks_v1';
const BOOKMARKS_EVENT = 'railgrid-bookmarks-changed';

export interface SavedStationBookmark {
  code: string;
  name: string;
  zone?: string | null;
  savedAt: string;
}

export interface SavedTrainBookmark {
  number: string;
  name: string;
  route?: string;
  type?: string;
  savedAt: string;
}

export interface SavedTripBookmark {
  id: string;
  fromCode: string;
  fromName?: string;
  toCode: string;
  toName?: string;
  savedAt: string;
}

export interface BookmarksStore {
  stations: SavedStationBookmark[];
  trains: SavedTrainBookmark[];
  trips: SavedTripBookmark[];
}

export const EMPTY_BOOKMARKS: BookmarksStore = {
  stations: [],
  trains: [],
  trips: []
};

export function normalizeTripId(fromCode: string, toCode: string): string {
  return `${fromCode.trim().toUpperCase()}->${toCode.trim().toUpperCase()}`;
}

export function parseBookmarksJson(raw: string | null): BookmarksStore {
  if (!raw) return EMPTY_BOOKMARKS;
  try {
    const parsed = JSON.parse(raw) as Partial<BookmarksStore>;
    return {
      stations: Array.isArray(parsed.stations) ? parsed.stations.slice(0, 24) : [],
      trains: Array.isArray(parsed.trains) ? parsed.trains.slice(0, 24) : [],
      trips: Array.isArray(parsed.trips) ? parsed.trips.slice(0, 24) : []
    };
  } catch {
    return EMPTY_BOOKMARKS;
  }
}

export function toggleStationInStore(
  store: BookmarksStore,
  station: { code: string; name: string; zone?: string | null }
): { next: BookmarksStore; added: boolean } {
  const cleanCode = station.code.trim().toUpperCase();
  const exists = store.stations.some((s) => s.code === cleanCode);
  if (exists) {
    return {
      added: false,
      next: {
        ...store,
        stations: store.stations.filter((s) => s.code !== cleanCode)
      }
    };
  }
  return {
    added: true,
    next: {
      ...store,
      stations: [
        {
          code: cleanCode,
          name: station.name || cleanCode,
          zone: station.zone ?? null,
          savedAt: new Date().toISOString()
        },
        ...store.stations
      ].slice(0, 24)
    }
  };
}

export function toggleTrainInStore(
  store: BookmarksStore,
  train: { number: string; name: string; route?: string; type?: string }
): { next: BookmarksStore; added: boolean } {
  const cleanNumber = train.number.trim();
  const exists = store.trains.some((t) => t.number === cleanNumber);
  if (exists) {
    return {
      added: false,
      next: {
        ...store,
        trains: store.trains.filter((t) => t.number !== cleanNumber)
      }
    };
  }
  return {
    added: true,
    next: {
      ...store,
      trains: [
        {
          number: cleanNumber,
          name: train.name || cleanNumber,
          route: train.route,
          type: train.type,
          savedAt: new Date().toISOString()
        },
        ...store.trains
      ].slice(0, 24)
    }
  };
}

export function toggleTripInStore(
  store: BookmarksStore,
  trip: { fromCode: string; fromName?: string; toCode: string; toName?: string }
): { next: BookmarksStore; added: boolean } {
  const fromCode = trip.fromCode.trim().toUpperCase();
  const toCode = trip.toCode.trim().toUpperCase();
  const id = normalizeTripId(fromCode, toCode);
  const exists = store.trips.some((item) => item.id === id);
  if (exists) {
    return {
      added: false,
      next: {
        ...store,
        trips: store.trips.filter((item) => item.id !== id)
      }
    };
  }
  return {
    added: true,
    next: {
      ...store,
      trips: [
        {
          id,
          fromCode,
          fromName: trip.fromName,
          toCode,
          toName: trip.toName,
          savedAt: new Date().toISOString()
        },
        ...store.trips
      ].slice(0, 24)
    }
  };
}

function readStore(): BookmarksStore {
  if (typeof window === 'undefined') return EMPTY_BOOKMARKS;
  try {
    return parseBookmarksJson(window.localStorage.getItem(BOOKMARKS_STORAGE_KEY));
  } catch {
    return EMPTY_BOOKMARKS;
  }
}

function writeStore(next: BookmarksStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(BOOKMARKS_EVENT));
  } catch {
    // Ignore quota/storage errors in restricted contexts
  }
}

export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<BookmarksStore>(() => readStore());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setBookmarks(readStore());
    window.addEventListener(BOOKMARKS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BOOKMARKS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const isStationSaved = useCallback(
    (code: string) => {
      const clean = code.trim().toUpperCase();
      return bookmarks.stations.some((s) => s.code === clean);
    },
    [bookmarks.stations]
  );

  const isTrainSaved = useCallback(
    (number: string) => {
      const clean = number.trim();
      return bookmarks.trains.some((t) => t.number === clean);
    },
    [bookmarks.trains]
  );

  const isTripSaved = useCallback(
    (fromCode: string, toCode: string) => {
      const id = normalizeTripId(fromCode, toCode);
      return bookmarks.trips.some((t) => t.id === id);
    },
    [bookmarks.trips]
  );

  const toggleStation = useCallback(
    (station: { code: string; name: string; zone?: string | null }) => {
      const current = readStore();
      const { next, added } = toggleStationInStore(current, station);
      writeStore(next);
      setBookmarks(next);
      return added;
    },
    []
  );

  const toggleTrain = useCallback(
    (train: { number: string; name: string; route?: string; type?: string }) => {
      const current = readStore();
      const { next, added } = toggleTrainInStore(current, train);
      writeStore(next);
      setBookmarks(next);
      return added;
    },
    []
  );

  const toggleTrip = useCallback(
    (trip: { fromCode: string; fromName?: string; toCode: string; toName?: string }) => {
      const current = readStore();
      const { next, added } = toggleTripInStore(current, trip);
      writeStore(next);
      setBookmarks(next);
      return added;
    },
    []
  );

  const clearAll = useCallback(() => {
    writeStore(EMPTY_BOOKMARKS);
    setBookmarks(EMPTY_BOOKMARKS);
  }, []);

  const totalCount =
    bookmarks.stations.length + bookmarks.trains.length + bookmarks.trips.length;

  return {
    bookmarks,
    totalCount,
    isStationSaved,
    isTrainSaved,
    isTripSaved,
    toggleStation,
    toggleTrain,
    toggleTrip,
    clearAll
  };
}
