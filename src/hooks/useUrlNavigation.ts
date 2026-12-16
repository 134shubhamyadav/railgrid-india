import { useCallback, useEffect, useState } from 'react';
import type { LegalSubTab } from '../components/ContactLegalView';

export type NavTab =
  | 'home'
  | 'planner'
  | 'trains'
  | 'live'
  | 'stations'
  | 'overview'
  | 'quality'
  | 'exports'
  | 'docs'
  | 'contact';

export const TAB_ORDER: NavTab[] = [
  'home',
  'planner',
  'trains',
  'live',
  'stations',
  'overview',
  'quality',
  'exports',
  'docs',
  'contact'
];

const VALID_TABS = new Set<string>(TAB_ORDER);
const VALID_LEGAL_SUBTABS = new Set<string>(['contact', 'terms', 'privacy', 'accuracy', 'disclaimers']);

export interface RailGridUrlState {
  tab: NavTab;
  stationCode: string | null;
  trainNumber: string | null;
  trackTrainNumber: string | null;
  journeyFrom: string | null;
  journeyTo: string | null;
  journeyDays: number;
  journeyQuota: 'GN' | 'TQ';
  legalTab: LegalSubTab;
}

export function parseUrlState(search: string): RailGridUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawView = (params.get('view') || 'home').trim().toLowerCase();
  const tab: NavTab = VALID_TABS.has(rawView) ? (rawView as NavTab) : 'home';

  const rawStation = params.get('station')?.trim().toUpperCase() || null;
  const rawTrain = params.get('train')?.trim() || null;
  const rawFrom = params.get('from')?.trim().toUpperCase() || null;
  const rawTo = params.get('to')?.trim().toUpperCase() || null;
  const rawDays = Number(params.get('days') || '60');
  const journeyDays = Number.isFinite(rawDays) && rawDays >= 0 && rawDays <= 120 ? Math.round(rawDays) : 60;
  const rawQuota = params.get('quota')?.trim().toUpperCase();
  const journeyQuota: 'GN' | 'TQ' = rawQuota === 'TQ' ? 'TQ' : 'GN';
  const rawSection = (params.get('section') || 'contact').trim().toLowerCase();
  const legalTab: LegalSubTab = VALID_LEGAL_SUBTABS.has(rawSection)
    ? (rawSection as LegalSubTab)
    : 'contact';

  return {
    tab,
    stationCode: tab === 'stations' ? rawStation : null,
    trainNumber: tab === 'trains' ? rawTrain : null,
    trackTrainNumber: tab === 'live' ? rawTrain : null,
    journeyFrom: tab === 'planner' ? rawFrom : null,
    journeyTo: tab === 'planner' ? rawTo : null,
    journeyDays,
    journeyQuota,
    legalTab
  };
}

export function buildUrlSearch(state: RailGridUrlState): string {
  const params = new URLSearchParams();
  if (state.tab !== 'home') {
    params.set('view', state.tab);
  }
  if (state.tab === 'stations' && state.stationCode) {
    params.set('station', state.stationCode);
  }
  if (state.tab === 'trains' && state.trainNumber) {
    params.set('train', state.trainNumber);
  }
  if (state.tab === 'live' && state.trackTrainNumber) {
    params.set('train', state.trackTrainNumber);
  }
  if (state.tab === 'planner' && state.journeyFrom && state.journeyTo) {
    params.set('from', state.journeyFrom);
    params.set('to', state.journeyTo);
    if (state.journeyDays !== 60) params.set('days', String(state.journeyDays));
    if (state.journeyQuota !== 'GN') params.set('quota', state.journeyQuota);
  }
  if (state.tab === 'contact' && state.legalTab !== 'contact') {
    params.set('section', state.legalTab);
  }
  const str = params.toString();
  return str ? `?${str}` : '';
}

export function useUrlNavigation() {
  const [urlState, setUrlState] = useState<RailGridUrlState>(() =>
    typeof window !== 'undefined' ? parseUrlState(window.location.search) : parseUrlState('')
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setUrlState(parseUrlState(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const commitState = useCallback(
    (updater: RailGridUrlState | ((prev: RailGridUrlState) => RailGridUrlState), mode: 'push' | 'replace' = 'push') => {
      setUrlState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (typeof window !== 'undefined') {
          const nextSearch = buildUrlSearch(next);
          const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
          const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
          if (nextUrl !== currentUrl) {
            if (mode === 'replace') {
              window.history.replaceState(null, '', nextUrl);
            } else {
              window.history.pushState(null, '', nextUrl);
            }
          }
        }
        return next;
      });
    },
    []
  );

  return { urlState, commitState };
}
