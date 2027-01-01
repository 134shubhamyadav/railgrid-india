import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Database,
  Download,
  ExternalLink,
  Menu,
  Search,
  ShieldCheck
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { HomeHubView, type JourneyLaunchParams } from './components/HomeHubView';
import type { LegalSubTab } from './components/ContactLegalView';

const OverviewInventoryView = lazy(() =>
  import('./components/OverviewInventoryView').then((m) => ({ default: m.OverviewInventoryView }))
);
const StationsExplorerView = lazy(() =>
  import('./components/StationsExplorerView').then((m) => ({ default: m.StationsExplorerView }))
);
const TrainsRoutesView = lazy(() =>
  import('./components/TrainsRoutesView').then((m) => ({ default: m.TrainsRoutesView }))
);
const JourneyPlannerView = lazy(() =>
  import('./components/JourneyPlannerView').then((m) => ({ default: m.JourneyPlannerView }))
);
const LiveTrackerView = lazy(() =>
  import('./components/LiveTrackerView').then((m) => ({ default: m.LiveTrackerView }))
);
const QualityAuditView = lazy(() =>
  import('./components/QualityAuditView').then((m) => ({ default: m.QualityAuditView }))
);
const SchemaExportsView = lazy(() =>
  import('./components/SchemaExportsView').then((m) => ({ default: m.SchemaExportsView }))
);
const DeveloperDocsView = lazy(() =>
  import('./components/DeveloperDocsView').then((m) => ({ default: m.DeveloperDocsView }))
);
const ContactLegalView = lazy(() =>
  import('./components/ContactLegalView').then((m) => ({ default: m.ContactLegalView }))
);
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { LusionCursorTrail } from './components/LusionEffects';
import {
  PageTransitionView,
  RG_SPRING_LENS,
  RouteProgressBar,
  ShimmerSkeleton
} from './components/MotionPrimitives';
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  SheetContent,
  SheetHeader
} from './components/ui/dialog';
import { TooltipProvider } from './components/ui/tooltip';
import { TAB_ORDER, useUrlNavigation, type NavTab } from './hooks/useUrlNavigation';
import { apiFetch, queryClient } from './lib/queryClient';
import { REPO_URL } from './lib/utils';
import type { GeoPointTuple, OverviewResponse } from './types/railway';

const TOP_NAV_LINKS: Array<{ id: NavTab; label: string; matches: NavTab[] }> = [
  { id: 'planner', label: 'Planner', matches: ['planner'] },
  { id: 'trains', label: 'Trains', matches: ['trains'] },
  { id: 'live', label: 'Tracker', matches: ['live'] },
  { id: 'stations', label: 'Stations', matches: ['stations'] },
  { id: 'overview', label: 'Open Data', matches: ['overview', 'quality', 'exports', 'docs'] },
  { id: 'contact', label: 'Contact', matches: ['contact'] }
];

const DATA_SUBTABS: Array<{
  id: 'overview' | 'quality' | 'exports' | 'docs';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Zones & Sources', icon: Database },
  { id: 'quality', label: 'Data Quality', icon: ShieldCheck },
  { id: 'exports', label: 'Exports & SQL', icon: Download },
  { id: 'docs', label: 'Developer Docs', icon: BookOpen }
];

function RailGridShell() {
  const { urlState, commitState } = useUrlNavigation();
  const activeTab = urlState.tab;
  const [navDirection, setNavDirection] = useState<number>(1);
  const [hoveredTopNav, setHoveredTopNav] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [journeyNonce, setJourneyNonce] = useState<number>(() =>
    urlState.journeyFrom && urlState.journeyTo ? 1 : 0
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const {
    data: overview,
    error: overviewError,
    isLoading: overviewLoading
  } = useQuery({
    queryKey: ['overview'],
    queryFn: ({ signal }) => apiFetch<OverviewResponse>('/api/overview', { signal })
  });

  const { data: geoResponse } = useQuery({
    queryKey: ['stations-geo'],
    queryFn: ({ signal }) =>
      apiFetch<{ count: number; points: GeoPointTuple[] }>('/api/stations/geo', { signal })
  });

  const geoPoints = geoResponse?.points ?? [];
  const loadError = overviewError instanceof Error ? overviewError.message : null;

  const navigateTo = useCallback(
    (nextTab: NavTab) => {
      if (nextTab === activeTab) return;
      const currentIdx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = TAB_ORDER.indexOf(nextTab);
      setNavDirection(nextIdx >= currentIdx ? 1 : -1);
      commitState((prev) => ({
        ...prev,
        tab: nextTab
      }));
      if (typeof window !== 'undefined' && window.scrollY > 12) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab, commitState]
  );

  const handleInspectStation = useCallback(
    (code: string) => {
      const clean = code.trim().toUpperCase();
      setNavDirection(TAB_ORDER.indexOf('stations') >= TAB_ORDER.indexOf(activeTab) ? 1 : -1);
      commitState((prev) => ({
        ...prev,
        tab: 'stations',
        stationCode: clean
      }));
      if (typeof window !== 'undefined' && window.scrollY > 12) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab, commitState]
  );

  const handleInspectTrain = useCallback(
    (trainNumber: string) => {
      const clean = trainNumber.trim();
      setNavDirection(TAB_ORDER.indexOf('trains') >= TAB_ORDER.indexOf(activeTab) ? 1 : -1);
      commitState((prev) => ({
        ...prev,
        tab: 'trains',
        trainNumber: clean
      }));
      if (typeof window !== 'undefined' && window.scrollY > 12) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab, commitState]
  );

  const handleTrackTrain = useCallback(
    (trainNumber: string) => {
      const clean = trainNumber.trim();
      setNavDirection(TAB_ORDER.indexOf('live') >= TAB_ORDER.indexOf(activeTab) ? 1 : -1);
      commitState((prev) => ({
        ...prev,
        tab: 'live',
        trackTrainNumber: clean
      }));
      if (typeof window !== 'undefined' && window.scrollY > 12) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab, commitState]
  );

  const handleLaunchJourney = useCallback(
    (params: JourneyLaunchParams) => {
      setNavDirection(TAB_ORDER.indexOf('planner') >= TAB_ORDER.indexOf(activeTab) ? 1 : -1);
      setJourneyNonce(Date.now());
      commitState((prev) => ({
        ...prev,
        tab: 'planner',
        journeyFrom: params.from.trim().toUpperCase(),
        journeyTo: params.to.trim().toUpperCase(),
        journeyDays: params.daysAhead,
        journeyQuota: params.quota
      }));
      if (typeof window !== 'undefined' && window.scrollY > 12) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab, commitState]
  );

  const navigateToLegal = useCallback(
    (subTab: LegalSubTab) => {
      setNavDirection(TAB_ORDER.indexOf('contact') >= TAB_ORDER.indexOf(activeTab) ? 1 : -1);
      commitState((prev) => ({
        ...prev,
        tab: 'contact',
        legalTab: subTab
      }));
      if (typeof window !== 'undefined' && window.scrollY > 12) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab, commitState]
  );

  const targetStationCode = urlState.stationCode;
  const targetTrainNumber = urlState.trainNumber;
  const targetTrackTrainNumber = urlState.trackTrainNumber;
  const targetLegalTab = urlState.legalTab;
  const targetJourney =
    urlState.journeyFrom && urlState.journeyTo
      ? {
          from: urlState.journeyFrom,
          to: urlState.journeyTo,
          daysAhead: urlState.journeyDays,
          quota: urlState.journeyQuota,
          nonce: journeyNonce
        }
      : null;

  const isDataSection =
    activeTab === 'overview' ||
    activeTab === 'quality' ||
    activeTab === 'exports' ||
    activeTab === 'docs';

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen flex flex-col bg-[#f4f6fb] text-[#0f172a] overflow-x-clip">
        <a
          href="#main-viewport"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#0049ff] focus:text-white focus:text-sm focus:font-medium"
        >
          Skip to main content
        </a>

        {/* Fixed Atmospheric Vignette & Subtle Film-Grain Texture */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 print:hidden">
          <div className="absolute inset-0 hg-atmosphere-vignette" />
          <div className="absolute inset-x-0 top-0 h-32 bg-transparent" />
          <div className="absolute inset-0 hg-grain-layer" />
        </div>

        {/* Sticky 3-Zone Editorial Header */}
        <header className="sticky top-0 z-40 hg-glass-header print:hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
            {/* Zone 1: Brand Wordmark */}
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-2.5 text-left group whitespace-nowrap shrink-0 rg-cta cursor-pointer"
            >
              <svg
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
                className="w-7 h-7 text-[#0f172a] transition-transform duration-300 group-hover:scale-105"
              >
                <path
                  d="M7 9V27M7 18H18M28 9.5C21.5 9.5 18 13 18 18C18 23 21.5 26.5 28 26.5"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="28" cy="18" r="2.2" fill="#0049ff" />
              </svg>
              <span className="text-lg font-semibold tracking-tight text-[#0f172a] whitespace-nowrap">
                railgrid
              </span>
            </button>

            {/* Zone 2: Desktop Primary Nav */}
            <nav
              className="hidden lg:flex items-center gap-1"
              aria-label="Primary navigation"
              onMouseLeave={() => setHoveredTopNav(null)}
            >
              {TOP_NAV_LINKS.map((link) => {
                const isActive = link.matches.includes(activeTab);
                const isHovered = hoveredTopNav === link.id && !isActive;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => (link.id === 'contact' ? navigateToLegal('contact') : navigateTo(link.id))}
                    onMouseEnter={() => setHoveredTopNav(link.id)}
                    onFocus={() => setHoveredTopNav(link.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group relative px-3.5 py-2 text-sm font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive ? 'text-[#0f172a]' : 'text-slate-600 hover:text-[#0f172a]'
                    }`}
                  >
                    {isHovered && (
                      <motion.span
                        layoutId="top-nav-hover-lens"
                        transition={RG_SPRING_LENS}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-slate-100/80 pointer-events-none"
                      />
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="top-nav-active-lens"
                        transition={RG_SPRING_LENS}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-slate-100 border border-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] pointer-events-none"
                      />
                    )}
                    <span className="relative z-10 lusion-nav-roll">
                      <span>{link.label}</span>
                      <span aria-hidden="true" className="text-[#0049ff] font-semibold">{link.label}</span>
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Search, Install, Contextual Primary Action + Mobile Drawer Trigger */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:inline-flex">
                <PWAInstallButton compact />
              </div>
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Search trains, stations, and datasets"
                className="rg-header-search inline-flex items-center gap-2 h-9 px-3.5 text-xs sm:text-sm font-medium text-slate-800 hover:text-[#0f172a] rounded-full bg-slate-100/80 border border-slate-200 cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#0049ff]" />
                <span className="hidden sm:inline">Search</span>
              </button>

              {isDataSection ? (
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hg-paper-cta inline-flex items-center gap-2 h-9 px-4 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>GitHub Repo</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo(activeTab === 'planner' ? 'stations' : 'planner')}
                  className="hg-paper-cta inline-flex items-center gap-1.5 h-9 px-4 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{activeTab === 'planner' ? 'Stations atlas' : 'Plan journey'}</span>
                  <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                className="lg:hidden p-2 text-slate-800 hover:text-[#0f172a] rounded-full bg-slate-100/80 border border-slate-200 rg-cta cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>
          </div>

          <RouteProgressBar routeKey={activeTab} />
        </header>

        {/* Accessible Radix Mobile Navigation Drawer */}
        <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="right">
            <SheetHeader>
              <DialogTitle className="font-sans text-base font-semibold">railgrid navigation</DialogTitle>
              <DialogDescription>Jump to any workspace view or dataset section.</DialogDescription>
            </SheetHeader>
            <nav className="p-4 space-y-1 overflow-y-auto flex-1" aria-label="Mobile navigation">
              {(
                [
                  { id: 'home', label: 'Home' },
                  { id: 'planner', label: 'Journey Planner' },
                  { id: 'trains', label: 'Trains & Fares' },
                  { id: 'live', label: 'Schedule & GPS Tracker' },
                  { id: 'stations', label: 'Stations & Atlas' },
                  { id: 'overview', label: 'Zones & Sources' },
                  { id: 'quality', label: 'Data Quality' },
                  { id: 'exports', label: 'Exports & SQL' },
                  { id: 'docs', label: 'Developer Docs' },
                  { id: 'contact', label: 'Contact & Legal' }
                ] as Array<{ id: NavTab; label: string }>
              ).map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigateTo(item.id);
                      setMobileMenuOpen(false);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-100 text-[#0f172a] border border-slate-200'
                        : 'text-slate-700 hover:text-[#0f172a] hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              <div className="pt-3 mt-3 border-t border-slate-200/80 space-y-2">
                <div className="px-2">
                  <div className="hidden lg:block"><PWAInstallButton /></div>
                </div>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#0049ff] hover:bg-slate-50"
                >
                  <span>GitHub Repository</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </nav>
          </SheetContent>
        </Dialog>



        {/* Main Viewport */}
        <main id="main-viewport" className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-10">
          {/* Open Data Sub-Navigation Strip */}
          {isDataSection && (
            <div className="mb-7 flex justify-center">
              <div className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-full rg-surface-secondary max-w-full overflow-x-auto">
                {DATA_SUBTABS.map((sub) => {
                  const Icon = sub.icon;
                  const active = activeTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => navigateTo(sub.id)}
                      className={`relative inline-flex items-center gap-2 px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'text-white' : 'text-slate-600 hover:text-[#0f172a]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="open-data-subtab-lens"
                          transition={RG_SPRING_LENS}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-[#0049ff]"
                        />
                      )}
                      <Icon className="relative z-10 w-3.5 h-3.5" />
                      <span className="relative z-10">{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {loadError ? (
            <div role="alert" className="rg-surface-secondary rounded-2xl p-6 text-sm text-red-600 border border-red-200">
              Failed to load RailGrid India: {loadError}
            </div>
          ) : overviewLoading || !overview ? (
            <div className="space-y-8 pt-6">
              <div className="max-w-2xl mx-auto text-center space-y-4">
                <ShimmerSkeleton className="h-14 w-3/4 mx-auto rounded-xl" />
                <ShimmerSkeleton className="h-5 w-2/3 mx-auto rounded-lg" />
                <div className="flex justify-center gap-3 pt-2">
                  <ShimmerSkeleton className="h-11 w-40 rounded-full" />
                  <ShimmerSkeleton className="h-11 w-44 rounded-full" />
                </div>
              </div>
              <ShimmerSkeleton className="h-44 w-full rounded-2xl" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <ShimmerSkeleton key={i} className="h-44 rounded-2xl" />
                ))}
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <PageTransitionView routeKey={activeTab} direction={navDirection}>
                {activeTab === 'home' && (
                  <HomeHubView
                    overview={overview}
                    onLaunchJourney={handleLaunchJourney}
                    onInspectTrain={handleInspectTrain}
                    onInspectStation={handleInspectStation}
                    onTrackTrain={handleTrackTrain}
                    onNavigateTab={(t) => navigateTo(t as NavTab)}
                  />
                )}
                {activeTab !== 'home' && (
                  <Suspense
                    fallback={
                      <div className="space-y-6 pt-4">
                        <ShimmerSkeleton className="h-10 w-1/3 rounded-xl" />
                        <ShimmerSkeleton className="h-40 w-full rounded-2xl" />
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {[0, 1, 2].map((i) => (
                            <ShimmerSkeleton key={i} className="h-36 rounded-2xl" />
                          ))}
                        </div>
                      </div>
                    }
                  >
                    {activeTab === 'planner' && (
                      <JourneyPlannerView
                        overview={overview}
                        initialSearch={targetJourney}
                        onSearchExecuted={(from, to, daysAhead, quota) =>
                          commitState(
                            (prev) => ({
                              ...prev,
                              journeyFrom: from,
                              journeyTo: to,
                              journeyDays: daysAhead,
                              journeyQuota: quota
                            }),
                            'replace'
                          )
                        }
                        onInspectTrain={handleInspectTrain}
                        onInspectStation={handleInspectStation}
                        onTrackTrain={handleTrackTrain}
                      />
                    )}
                    {activeTab === 'trains' && (
                      <TrainsRoutesView
                        overview={overview}
                        geoPoints={geoPoints}
                        initialTrainNumber={targetTrainNumber}
                        onTrainChange={(trainNumber) =>
                          commitState((prev) => ({ ...prev, trainNumber }), 'replace')
                        }
                        onInspectStation={handleInspectStation}
                        onTrackTrain={handleTrackTrain}
                      />
                    )}
                    {activeTab === 'live' && (
                      <LiveTrackerView
                        initialTrainNumber={targetTrackTrainNumber}
                        onInspectStation={handleInspectStation}
                        onInspectTrain={handleInspectTrain}
                      />
                    )}
                    {activeTab === 'stations' && (
                      <StationsExplorerView
                        overview={overview}
                        geoPoints={geoPoints}
                        initialStationCode={targetStationCode}
                        onStationChange={(stationCode) =>
                          commitState((prev) => ({ ...prev, stationCode: stationCode || 'CSMT' }), 'replace')
                        }
                        onInspectTrain={handleInspectTrain}
                      />
                    )}
                    {activeTab === 'overview' && (
                      <OverviewInventoryView
                        overview={overview}
                        onNavigateTab={(t) => navigateTo(t as NavTab)}
                        onInspectStation={handleInspectStation}
                      />
                    )}
                    {activeTab === 'quality' && (
                      <QualityAuditView
                        overview={overview}
                        onInspectStation={handleInspectStation}
                        onInspectTrain={handleInspectTrain}
                      />
                    )}
                    {activeTab === 'exports' && <SchemaExportsView overview={overview} />}
                    {activeTab === 'docs' && <DeveloperDocsView overview={overview} />}
                    {activeTab === 'contact' && (
                      <ContactLegalView
                        initialSubTab={targetLegalTab}
                        onSubTabChange={(legalTab) =>
                          commitState((prev) => ({ ...prev, legalTab }), 'replace')
                        }
                      />
                    )}
                  </Suspense>
                )}
              </PageTransitionView>
            </AnimatePresence>
          )}
        </main>

        {/* Quiet Obsidian Editorial Footer */}
        <footer className="relative z-10 border-t border-slate-200/80 bg-slate-50 mt-14 print:hidden">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-8 flex flex-col md:flex-row md:items-center justify-between gap-5 text-xs text-slate-500">
            <div className="space-y-1">
              <div className="text-[#0f172a] font-medium">
                RailGrid India · Developed by Shubham Yadav · Made in Mumbai, India
              </div>
              <div className="text-xs text-slate-500">
                Open-source Indian Railways atlas (Apache-2.0 · Data CC BY 4.0 / ODbL) · Not affiliated with IRCTC or Indian Railways
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href="mailto:shubhamyadavcodes@gmail.com"
                className="hover:text-[#0f172a] transition-colors whitespace-nowrap"
              >
                shubhamyadavcodes@gmail.com
              </a>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#0f172a] transition-colors whitespace-nowrap"
              >
                GitHub (railgrid-india)
              </a>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href="https://www.linkedin.com/in/shubham-yadav-dev"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#0f172a] transition-colors whitespace-nowrap"
              >
                LinkedIn
              </a>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href="https://www.instagram.com/shubham.yadav.28"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#0f172a] transition-colors whitespace-nowrap"
              >
                Instagram
              </a>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">|</span>
              <button
                type="button"
                onClick={() => navigateTo('overview')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                Zones &amp; Sources
              </button>
              <button
                type="button"
                onClick={() => navigateTo('exports')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                Exports &amp; SQL
              </button>
              <button
                type="button"
                onClick={() => navigateTo('docs')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                API &amp; Docs
              </button>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">|</span>
              <button
                type="button"
                onClick={() => navigateToLegal('contact')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                Contact
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('terms')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                Terms &amp; Conditions
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('privacy')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('accuracy')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                Data Accuracy
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('disclaimers')}
                className="hover:text-[#0049ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                Disclaimers
              </button>
            </div>
          </div>
        </footer>

        <CommandPaletteModal
          open={commandOpen}
          onOpenChange={setCommandOpen}
          onNavigateTab={navigateTo}
          onInspectStation={handleInspectStation}
          onInspectTrain={handleInspectTrain}
          onLaunchJourney={handleLaunchJourney}
        />
        <OfflineIndicator />
        <LusionCursorTrail />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        <RailGridShell />
        <Toaster
          theme="light"
          position="bottom-right"
          toastOptions={{
            style: {
              background: '#ffffff',
              border: '1px solid rgba(15, 23, 42, 0.12)',
              color: '#0f172a'
            }
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
