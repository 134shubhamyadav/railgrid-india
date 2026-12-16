import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Database,
  Download,
  Menu,
  ShieldCheck,
  X
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { HomeHubView, type JourneyLaunchParams } from './components/HomeHubView';
import { OverviewInventoryView } from './components/OverviewInventoryView';
import { StationsExplorerView } from './components/StationsExplorerView';
import { TrainsRoutesView } from './components/TrainsRoutesView';
import { JourneyPlannerView } from './components/JourneyPlannerView';
import { LiveTrackerView } from './components/LiveTrackerView';
import { QualityAuditView } from './components/QualityAuditView';
import { SchemaExportsView } from './components/SchemaExportsView';
import { DeveloperDocsView } from './components/DeveloperDocsView';
import { ContactLegalView, type LegalSubTab } from './components/ContactLegalView';
import {
  PageTransitionView,
  RG_EASE_SHEET,
  RG_SPRING_LENS,
  RouteProgressBar,
  ShimmerSkeleton
} from './components/MotionPrimitives';
import type { GeoPointTuple, OverviewResponse } from './types/railway';

type NavTab =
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

const TAB_ORDER: NavTab[] = [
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

const TOP_NAV_LINKS: Array<{ id: NavTab; label: string; matches: NavTab[] }> = [
  { id: 'planner', label: 'Planner', matches: ['planner'] },
  { id: 'trains', label: 'Trains', matches: ['trains'] },
  { id: 'live', label: 'Live', matches: ['live'] },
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

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [navDirection, setNavDirection] = useState<number>(1);
  const [hoveredTopNav, setHoveredTopNav] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [geoPoints, setGeoPoints] = useState<GeoPointTuple[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cross-view drilldown targets
  const [targetStationCode, setTargetStationCode] = useState<string | null>(null);
  const [targetTrainNumber, setTargetTrainNumber] = useState<string | null>(null);
  const [targetTrackTrainNumber, setTargetTrackTrainNumber] = useState<string | null>(null);
  const [targetJourney, setTargetJourney] = useState<(JourneyLaunchParams & { nonce: number }) | null>(null);
  const [targetLegalTab, setTargetLegalTab] = useState<LegalSubTab>('contact');

  const navigateTo = useCallback(
    (nextTab: NavTab) => {
      if (nextTab === activeTab) return;
      const currentIdx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = TAB_ORDER.indexOf(nextTab);
      setNavDirection(nextIdx >= currentIdx ? 1 : -1);
      setActiveTab(nextTab);
      if (typeof window !== 'undefined' && window.scrollY > 12) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab]
  );

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    Promise.all([
      fetch('/api/overview').then(async (r) => {
        if (!r.ok) {
          const text = await r.text().catch(() => '');
          throw new Error(`Failed to load overview (HTTP ${r.status}${text ? `: ${text.slice(0, 120)}` : ''})`);
        }
        return r.json();
      }),
      fetch('/api/stations/geo').then(async (r) => {
        if (!r.ok) {
          const text = await r.text().catch(() => '');
          throw new Error(`Failed to load geo coordinates (HTTP ${r.status}${text ? `: ${text.slice(0, 120)}` : ''})`);
        }
        return r.json();
      })
    ])
      .then(([ov, geo]) => {
        setOverview(ov);
        setGeoPoints(geo.points || []);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Unable to initialize railway dataset engine.');
      });
  }, []);

  const handleInspectStation = (code: string) => {
    setTargetStationCode(code);
    navigateTo('stations');
  };

  const handleInspectTrain = (trainNumber: string) => {
    setTargetTrainNumber(trainNumber);
    navigateTo('trains');
  };

  const handleTrackTrain = (trainNumber: string) => {
    setTargetTrackTrainNumber(trainNumber);
    navigateTo('live');
  };

  const handleLaunchJourney = (params: JourneyLaunchParams) => {
    setTargetJourney({ ...params, nonce: Date.now() });
    navigateTo('planner');
  };

  const navigateToLegal = (subTab: LegalSubTab) => {
    setTargetLegalTab(subTab);
    navigateTo('contact');
  };

  const isDataSection =
    activeTab === 'overview' ||
    activeTab === 'quality' ||
    activeTab === 'exports' ||
    activeTab === 'docs';

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen flex flex-col bg-[#08080a] text-[#f5f3ef] overflow-x-clip">
        {/* Hiregram-style Fixed Atmospheric Vignette & Subtle Film-Grain Texture */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
          <div className="absolute inset-0 hg-atmosphere-vignette" />
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 to-transparent" />
          <div className="absolute inset-0 hg-grain-layer" />
        </div>

        {/* Floating Minimal 3-Zone Editorial Top Bar (Hiregram Contract) */}
        <header className="sticky top-0 z-40 hg-glass-header">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Clean single-line brand wordmark */}
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-2.5 text-left group whitespace-nowrap shrink-0 rg-cta"
            >
              <svg
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
                className="w-7 h-7 text-[#f5f3ef] transition-transform duration-300 group-hover:scale-105"
              >
                <path
                  d="M7 9V27M7 18H18M28 9.5C21.5 9.5 18 13 18 18C18 23 21.5 26.5 28 26.5"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="28" cy="18" r="2.2" fill="#e3c28d" />
              </svg>
              <span className="text-lg font-semibold tracking-tight text-[#f5f3ef] whitespace-nowrap">
                railgrid
              </span>
            </button>

            {/* Zone 2: 5 concise single-line editorial nav links with sliding frosted lens */}
            <nav
              className="hidden md:flex items-center gap-1"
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
                    className={`relative px-3.5 py-2 text-sm font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-[#f5f3ef]'
                        : 'text-[#f5f3ef]/62 hover:text-[#f5f3ef]'
                    }`}
                  >
                    {isHovered && (
                      <motion.span
                        layoutId="top-nav-hover-lens"
                        transition={RG_SPRING_LENS}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-white/[0.06] pointer-events-none"
                      />
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="top-nav-active-lens"
                        transition={RG_SPRING_LENS}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-white/[0.10] border border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">{link.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Single primary Warm Ivory Paper Pill CTA (+ mobile menu trigger) */}
            <div className="flex items-center gap-2.5 shrink-0">
              {isDataSection ? (
                <a
                  href="https://github.com/134shubhamyadav/railgrid-india"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hg-paper-cta inline-flex items-center gap-2 h-9 px-4 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Repo</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo(activeTab === 'planner' ? 'stations' : 'planner')}
                  className="hg-paper-cta inline-flex items-center gap-1.5 h-9 px-4 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0"
                >
                  <span>{activeTab === 'planner' ? 'Stations atlas' : 'Plan journey'}</span>
                  <ArrowRight className="w-3.5 h-3.5 rg-cta-arrow" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation"
                className="md:hidden p-2 text-[#f5f3ef]/80 hover:text-white rounded-full bg-white/[0.06] border border-white/[0.12] rg-cta"
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>
          </div>

          <RouteProgressBar routeKey={activeTab} />
        </header>

        {/* Mobile Full-Height Obsidian Glass Sheet */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 md:hidden flex justify-end">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: RG_EASE_SHEET }}
                className="fixed inset-0 bg-black/70 backdrop-blur-sm"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.div
                initial={{ x: 290 }}
                animate={{ x: 0 }}
                exit={{ x: 290 }}
                transition={{ duration: 0.28, ease: RG_EASE_SHEET }}
                className="relative w-72 max-w-full h-full bg-[#0e0f13]/95 border-l border-white/12 shadow-2xl flex flex-col z-10 backdrop-blur-xl"
              >
                <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
                  <span className="text-base font-semibold tracking-tight text-[#f5f3ef]">railgrid</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation"
                    className="p-1.5 text-[#f5f3ef]/70 hover:text-white rounded-full bg-white/[0.06] rg-cta"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <nav className="p-4 space-y-1 overflow-y-auto">
                  {(
                    [
                      { id: 'home', label: 'Home' },
                      { id: 'planner', label: 'Journey Planner' },
                      { id: 'trains', label: 'Trains & Fares' },
                      { id: 'live', label: 'Live IST Tracker' },
                      { id: 'stations', label: 'Stations & Map' },
                      { id: 'overview', label: 'Zones & Sources' },
                      { id: 'quality', label: 'Data Quality' },
                      { id: 'exports', label: 'Exports & SQL' },
                      { id: 'docs', label: 'Developer Docs' },
                      { id: 'contact', label: 'Contact & Legal' }
                    ] as Array<{ id: NavTab; label: string }>
                  ).map((item) => {
                    if (item.id === 'exports') {
                      return (
                        <a
                          key={item.id}
                          href="https://github.com/134shubhamyadav/railgrid-india"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMobileMenuOpen(false)}
                          className="block w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-[#f5f3ef]/65 hover:text-[#f5f3ef] hover:bg-white/[0.05]"
                        >
                          {item.label}
                        </a>
                      );
                    }
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          navigateTo(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                          active
                            ? 'bg-white/[0.11] text-[#f5f3ef] border border-white/[0.16]'
                            : 'text-[#f5f3ef]/65 hover:text-[#f5f3ef] hover:bg-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Main Viewport */}
        <main className="relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-8 sm:py-10">
          {/* Floating Sub-Navigation Strip for Open Data Views */}
          {isDataSection && (
            <div className="mb-7 flex justify-center">
              <div className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-full hg-glass-flat">
                {DATA_SUBTABS.map((sub) => {
                  const Icon = sub.icon;
                  if (sub.id === 'exports') {
                    return (
                      <a
                        key={sub.id}
                        href="https://github.com/134shubhamyadav/railgrid-india"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative inline-flex items-center gap-2 px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 text-[#f5f3ef]/65 hover:text-[#f5f3ef]"
                      >
                        <Icon className="relative z-10 w-3.5 h-3.5" />
                        <span className="relative z-10">{sub.label}</span>
                      </a>
                    );
                  }
                  const active = activeTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => navigateTo(sub.id)}
                      className={`relative inline-flex items-center gap-2 px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                        active ? 'text-[#17161a]' : 'text-[#f5f3ef]/65 hover:text-[#f5f3ef]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="open-data-subtab-lens"
                          transition={RG_SPRING_LENS}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-[#f3f0e8]"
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
            <div className="hg-glass-flat rounded-2xl p-6 text-sm text-[#f08a6b] border border-[#f08a6b]/30">
              Failed to load RailGrid India: {loadError}
            </div>
          ) : !overview ? (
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
                {activeTab === 'planner' && (
                  <JourneyPlannerView
                    overview={overview}
                    initialSearch={targetJourney}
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
                {activeTab === 'contact' && <ContactLegalView initialSubTab={targetLegalTab} />}
              </PageTransitionView>
            </AnimatePresence>
          )}
        </main>

        {/* Quiet Obsidian Editorial Footer */}
        <footer className="relative z-10 border-t border-white/[0.08] bg-[#060608]/90 mt-14">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-8 flex flex-col md:flex-row md:items-center justify-between gap-5 text-xs text-[#f5f3ef]/50">
            <div className="space-y-1">
              <div className="text-[#f5f3ef] font-medium">
                RailGrid India · Developed by Shubham Yadav · Made in Mumbai, India
              </div>
              <div className="text-[11px] text-[#f5f3ef]/42">
                Open-source Indian Railways atlas (MIT License) · Not affiliated with IRCTC or Indian Railways
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href="mailto:shubhamyadavcodes@gmail.com"
                className="hover:text-[#f5f3ef] transition-colors whitespace-nowrap"
              >
                shubhamyadavcodes@gmail.com
              </a>
              <span aria-hidden="true" className="text-white/20">·</span>
              <a
                href="https://github.com/134shubhamyadav"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#f5f3ef] transition-colors whitespace-nowrap"
              >
                GitHub
              </a>
              <span aria-hidden="true" className="text-white/20">·</span>
              <a
                href="https://www.linkedin.com/in/shubham-yadav-dev"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#f5f3ef] transition-colors whitespace-nowrap"
              >
                LinkedIn
              </a>
              <span aria-hidden="true" className="text-white/20">·</span>
              <a
                href="https://www.instagram.com/shubham.yadav.28"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#f5f3ef] transition-colors whitespace-nowrap"
              >
                Instagram
              </a>
              <span aria-hidden="true" className="text-white/15 hidden sm:inline">|</span>
              <button
                type="button"
                onClick={() => navigateTo('overview')}
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Zones &amp; Sources
              </button>
              <a
                href="https://github.com/134shubhamyadav/railgrid-india"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Exports
              </a>
              <button
                type="button"
                onClick={() => navigateTo('docs')}
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                API &amp; Docs
              </button>
              <span aria-hidden="true" className="text-white/15 hidden sm:inline">|</span>
              <button
                type="button"
                onClick={() => navigateToLegal('contact')}
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Contact
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('terms')}
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Terms &amp; Conditions
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('privacy')}
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('accuracy')}
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Data Accuracy
              </button>
              <button
                type="button"
                onClick={() => navigateToLegal('disclaimers')}
                className="hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Disclaimers
              </button>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
