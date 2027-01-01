import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Database,
  Download,
  FileText,
  MapPin,
  Radio,
  Search,
  ShieldCheck,
  TrainFront,
  X
} from 'lucide-react';
import { Dialog, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from './ui/dialog';
import { apiFetch } from '../lib/queryClient';
import type { NavTab } from '../hooks/useUrlNavigation';
import type { JourneyLaunchParams } from './HomeHubView';
import type { TrainRecord } from '../types/railway';
import metrics from '../data/generated_metrics.json';

interface StationOption {
  station_code: string;
  station_name: string;
  state: string | null;
  railway_zone_code: string | null;
  scheduled_train_count?: number;
}

interface CommandItem {
  id: string;
  group: 'Views' | 'Popular Corridors' | 'Stations' | 'Trains';
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigateTab: (tab: NavTab) => void;
  onInspectStation: (code: string) => void;
  onInspectTrain: (trainNumber: string) => void;
  onLaunchJourney: (params: JourneyLaunchParams) => void;
}

const POPULAR_CORRIDORS: Array<{ label: string; from: string; to: string }> = [
  { label: 'Mumbai Central → New Delhi', from: 'MMCT', to: 'NDLS' },
  { label: 'Varanasi Jn → New Delhi', from: 'BSB', to: 'NDLS' },
  { label: 'Howrah Jn → Kamakhya', from: 'HWH', to: 'KYQ' },
  { label: 'Yesvantpur → Madgaon', from: 'YPR', to: 'MAO' }
];

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onOpenChange,
  onNavigateTab,
  onInspectStation,
  onInspectTrain,
  onLaunchJourney
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [stations, setStations] = useState<StationOption[]>([]);
  const [trains, setTrains] = useState<TrainRecord[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setDebouncedQuery('');
      setStations([]);
      setTrains([]);
      setActiveIndex(0);
      return;
    }
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 160);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open || debouncedQuery.length < 2) {
      setStations([]);
      setTrains([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiFetch<{ items?: StationOption[] }>(
        `/api/stations?q=${encodeURIComponent(debouncedQuery)}&limit=5&sortBy=trains_desc`
      ).catch(() => ({ items: [] })),
      apiFetch<{ items?: TrainRecord[] }>(
        `/api/trains?q=${encodeURIComponent(debouncedQuery)}&limit=6`
      ).catch(() => ({ items: [] }))
    ])
      .then(([sRes, tRes]) => {
        if (cancelled) return;
        setStations(sRes.items || []);
        setTrains(tRes.items || []);
        setActiveIndex(0);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, debouncedQuery]);

  const items = useMemo<CommandItem[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      onOpenChange(false);
      fn();
    };

    if (debouncedQuery.length >= 2) {
      const list: CommandItem[] = [];
      for (const st of stations) {
        list.push({
          id: `st-${st.station_code}`,
          group: 'Stations',
          title: `${st.station_code} · ${st.station_name}`,
          subtitle: [st.state, st.railway_zone_code ? `${st.railway_zone_code} Zone` : null]
            .filter(Boolean)
            .join(' · ') || 'Indian Railways Station',
          badge: typeof st.scheduled_train_count === 'number' ? `${st.scheduled_train_count} trains` : undefined,
          icon: MapPin,
          onSelect: closeAnd(() => onInspectStation(st.station_code))
        });
      }
      for (const tr of trains) {
        list.push({
          id: `tr-${tr.train_number}`,
          group: 'Trains',
          title: `${tr.train_number} · ${tr.train_name}`,
          subtitle: `${tr.origin_code} → ${tr.destination_code} · ${tr.train_type}`,
          badge: tr.zone_code || undefined,
          icon: TrainFront,
          onSelect: closeAnd(() => onInspectTrain(tr.train_number))
        });
      }
      return list;
    }

    const qLower = query.trim().toLowerCase();
    const viewItems: CommandItem[] = [
      {
        id: 'view-planner',
        group: 'Views',
        title: 'Journey Planner & Fares',
        subtitle: 'Search direct routes, timed 1-transfers & IRCA fares',
        icon: Compass,
        onSelect: closeAnd(() => onNavigateTab('planner'))
      },
      {
        id: 'view-trains',
        group: 'Views',
        title: 'Trains & Routes Directory',
        subtitle: `Browse ${metrics.trains_total.toLocaleString()} trains, timetables, skipped nodes & forecasts`,
        icon: TrainFront,
        onSelect: closeAnd(() => onNavigateTab('trains'))
      },
      {
        id: 'view-live',
        group: 'Views',
        title: 'Schedule & GPS Tracker',
        subtitle: 'IST schedule interpolation & live corridor GPS snapping',
        icon: Radio,
        onSelect: closeAnd(() => onNavigateTab('live'))
      },
      {
        id: 'view-stations',
        group: 'Views',
        title: 'Stations & Activity Atlas',
        subtitle: `Explore ${metrics.stations_total.toLocaleString()} stations, ${metrics.states_ut_count} states & 24h platform profiles`,
        icon: MapPin,
        onSelect: closeAnd(() => onNavigateTab('stations'))
      },
      {
        id: 'view-overview',
        group: 'Views',
        title: 'Zones & Provenance',
        subtitle: '18 railway zones + Konkan Railway inventory',
        icon: Database,
        onSelect: closeAnd(() => onNavigateTab('overview'))
      },
      {
        id: 'view-quality',
        group: 'Views',
        title: 'Data Quality Audit',
        subtitle: 'Coverage checks & reconciliation metrics',
        icon: ShieldCheck,
        onSelect: closeAnd(() => onNavigateTab('quality'))
      },
      {
        id: 'view-exports',
        group: 'Views',
        title: 'Exports & SQL Schemas',
        subtitle: 'CSV, JSON, GeoJSON & PostGIS DDL downloads',
        icon: Download,
        onSelect: closeAnd(() => onNavigateTab('exports'))
      },
      {
        id: 'view-docs',
        group: 'Views',
        title: 'Developer API Docs',
        subtitle: 'REST API v1 & TypeScript SDK reference',
        icon: BookOpen,
        onSelect: closeAnd(() => onNavigateTab('docs'))
      },
      {
        id: 'view-contact',
        group: 'Views',
        title: 'Contact, Terms & Disclaimers',
        subtitle: 'Maintainer channels, privacy, accuracy & terms',
        icon: FileText,
        onSelect: closeAnd(() => onNavigateTab('contact'))
      }
    ];

    const corridorItems: CommandItem[] = POPULAR_CORRIDORS.map((c) => ({
      id: `corridor-${c.from}-${c.to}`,
      group: 'Popular Corridors',
      title: c.label,
      subtitle: `${c.from} → ${c.to} · Open in Journey Planner`,
      badge: '60d GN',
      icon: ArrowRight,
      onSelect: closeAnd(() =>
        onLaunchJourney({ from: c.from, to: c.to, daysAhead: 60, quota: 'GN' })
      )
    }));

    const combined = [...corridorItems, ...viewItems];
    if (!qLower) return combined;
    return combined.filter(
      (it) =>
        it.title.toLowerCase().includes(qLower) || it.subtitle.toLowerCase().includes(qLower)
    );
  }, [
    debouncedQuery,
    query,
    stations,
    trains,
    onOpenChange,
    onNavigateTab,
    onInspectStation,
    onInspectTrain,
    onLaunchJourney
  ]);

  useEffect(() => {
    if (activeIndex >= items.length) {
      setActiveIndex(Math.max(0, items.length - 1));
    }
  }, [items.length, activeIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  let lastGroup: CommandItem['group'] | null = null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          aria-describedby="command-palette-desc"
          className="fixed left-1/2 top-[12vh] z-50 w-[min(92vw,640px)] -translate-x-1/2 rounded-2xl bg-slate-50 border border-slate-200 shadow-[0_30px_90px_-15px_rgba(0,0,0,0.95)] backdrop-blur-2xl overflow-hidden focus:outline-none"
        >
          <DialogTitle className="sr-only">Quick Command Search</DialogTitle>
          <DialogDescription id="command-palette-desc" className="sr-only">
            Search Indian Railways stations, train numbers, corridors, or jump to workspace views.
          </DialogDescription>

          <div className="rg-cmd-search-bar flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
            <Search className="rg-cmd-search-icon w-4 h-4 text-[#0049ff] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              aria-activedescendant={items[activeIndex] ? `cmd-opt-${items[activeIndex].id}` : undefined}
              placeholder="Jump to station, train number, corridor, or view..."
              className="flex-1 bg-transparent text-sm text-[#0f172a] placeholder:text-slate-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="text-xs text-slate-500 hover:text-[#0f172a] px-1.5 py-0.5 rounded cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close command search"
              className="p-1.5 rounded-lg bg-slate-50 text-slate-700 hover:text-[#0f172a] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            role="listbox"
            aria-label="Quick navigation results"
            className="max-h-[54vh] overflow-y-auto p-2 space-y-1"
          >
            {loading && debouncedQuery.length >= 2 && items.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Searching {metrics.stations_total.toLocaleString()} stations &amp; {metrics.trains_total.toLocaleString()} trains...
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <div className="text-sm text-slate-700">
                  No stations, trains, or views match &ldquo;{query.trim()}&rdquo;
                </div>
                <div className="text-xs text-slate-500">
                  Try a 3–4 letter code like CSMT, NDLS, or a train number like 12951.
                </div>
              </div>
            ) : (
              items.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activeIndex;
                const showHeader = item.group !== lastGroup;
                lastGroup = item.group;

                return (
                  <React.Fragment key={item.id}>
                    {showHeader && (
                      <div className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-slate-500">
                        {item.group}
                      </div>
                    )}
                    <button
                      id={`cmd-opt-${item.id}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onSelect}
                      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-50 text-[#0f172a] border border-blue-200'
                          : 'text-slate-800 hover:bg-slate-50 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-blue-100 text-[#0049ff]'
                              : 'bg-slate-50 text-slate-600'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{item.title}</div>
                          <div className="text-xs text-slate-500 truncate">{item.subtitle}</div>
                        </div>
                      </div>
                      {item.badge && (
                        <span className="font-mono text-[11px] tabular-nums text-[#0049ff] shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-slate-200/80 bg-slate-50 flex items-center justify-between text-[11px] text-slate-500 font-mono">
            <span>↑↓ Navigate · Enter Open · Esc Close</span>
            <span>RailGrid Quick Jump</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
};
