import React, { useEffect, useState } from 'react';
import {
  Home,
  Database,
  MapPin,
  TrainFront,
  Route,
  Radio,
  ShieldCheck,
  Download,
  BookOpen,
  Menu,
  X
} from 'lucide-react';
import { HomeHubView, type JourneyLaunchParams } from './components/HomeHubView';
import { OverviewInventoryView } from './components/OverviewInventoryView';
import { StationsExplorerView } from './components/StationsExplorerView';
import { TrainsRoutesView } from './components/TrainsRoutesView';
import { JourneyPlannerView } from './components/JourneyPlannerView';
import { LiveTrackerView } from './components/LiveTrackerView';
import { QualityAuditView } from './components/QualityAuditView';
import { SchemaExportsView } from './components/SchemaExportsView';
import { DeveloperDocsView } from './components/DeveloperDocsView';
import type { GeoPointTuple, OverviewResponse } from './types/railway';

type NavTab = 'home' | 'planner' | 'trains' | 'live' | 'stations' | 'overview' | 'quality' | 'exports' | 'docs';

interface NavItem {
  id: NavTab;
  label: string;
  breadcrumb: string;
  group: 'explore' | 'data';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', breadcrumb: 'Overview & Quick Search', group: 'explore', icon: Home },
  { id: 'planner', label: 'Journey Planner', breadcrumb: 'Journey Planner & Route Map', group: 'explore', icon: Route },
  { id: 'trains', label: 'Trains & Fares', breadcrumb: 'Trains, Timetables & Fare Forecast', group: 'explore', icon: TrainFront },
  { id: 'live', label: 'Live Tracker', breadcrumb: 'Live Train Tracker (IST & GPS)', group: 'explore', icon: Radio },
  { id: 'stations', label: 'Stations & Map', breadcrumb: 'Stations Atlas & India Map', group: 'explore', icon: MapPin },
  { id: 'overview', label: 'Zones & Sources', breadcrumb: 'Railway Zones & Source Provenance', group: 'data', icon: Database },
  { id: 'quality', label: 'Data Quality', breadcrumb: 'Coverage & Verification Audit', group: 'data', icon: ShieldCheck },
  { id: 'exports', label: 'Exports & SQL', breadcrumb: 'Open Data Exports & SQL Schema', group: 'data', icon: Download },
  { id: 'docs', label: 'Developer Docs', breadcrumb: 'REST API v1, Schemas & Open Data Docs', group: 'data', icon: BookOpen }
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [geoPoints, setGeoPoints] = useState<GeoPointTuple[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cross-view drilldown targets
  const [targetStationCode, setTargetStationCode] = useState<string | null>(null);
  const [targetTrainNumber, setTargetTrainNumber] = useState<string | null>(null);
  const [targetTrackTrainNumber, setTargetTrackTrainNumber] = useState<string | null>(null);
  const [targetJourney, setTargetJourney] = useState<(JourneyLaunchParams & { nonce: number }) | null>(null);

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
    setActiveTab('stations');
  };

  const handleInspectTrain = (trainNumber: string) => {
    setTargetTrainNumber(trainNumber);
    setActiveTab('trains');
  };

  const handleTrackTrain = (trainNumber: string) => {
    setTargetTrackTrainNumber(trainNumber);
    setActiveTab('live');
  };

  const handleLaunchJourney = (params: JourneyLaunchParams) => {
    setTargetJourney({ ...params, nonce: Date.now() });
    setActiveTab('planner');
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const exploreItems = NAV_ITEMS.filter((n) => n.group === 'explore');
  const dataItems = NAV_ITEMS.filter((n) => n.group === 'data');

  const renderNavSection = (title: string, items: NavItem[], onSelect?: () => void) => (
    <div className="space-y-1">
      <div className="px-3 pt-2 pb-1 text-[11px] font-medium text-slate-400">{title}</div>
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              onSelect?.();
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-blue-50 text-blue-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            RailGrid India
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-4 overflow-y-auto" aria-label="Primary navigation">
          {renderNavSection('Explore & Plan', exploreItems)}
          {renderNavSection('Open Data', dataItems)}
        </nav>

        {overview && (
          <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1.5 font-mono tabular-nums">
            <div className="flex justify-between">
              <span>Active 2026</span>
              <span className="text-slate-800">
                {(overview.runtime_architecture?.active_2026_trains_count ?? overview.quality_report.trains.normalized_count).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Stations</span>
              <span className="text-slate-800">{overview.quality_report.stations.normalized_count.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Halts</span>
              <span className="text-slate-800">{overview.quality_report.schedules.normalized_stop_count.toLocaleString()}</span>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-full bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold tracking-tight text-slate-900">RailGrid India</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-4 overflow-y-auto">
              {renderNavSection('Explore & Plan', exploreItems, () => setMobileMenuOpen(false))}
              {renderNavSection('Open Data', dataItems, () => setMobileMenuOpen(false))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Contextual Top Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-slate-500 truncate">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="font-medium text-slate-900 hover:text-blue-700 transition-colors"
              >
                RailGrid India
              </button>
              <span className="mx-2 text-slate-300">/</span>
              <span>{currentNav.breadcrumb}</span>
            </div>
          </div>

          {activeTab === 'exports' || activeTab === 'overview' || activeTab === 'quality' ? (
            <a
              href="/api/export/indian_railways_dataset.zip"
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export ZIP
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'planner' ? 'trains' : 'planner')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === 'planner' ? 'Browse All Trains' : 'Plan Journey'}
            </button>
          )}
        </header>

        {/* Active Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loadError ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
              Failed to load RailGrid India: {loadError}
            </div>
          ) : !overview ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-8 w-80 bg-slate-200 rounded" />
              <div className="h-36 bg-slate-200 rounded-lg" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 bg-slate-200 rounded-lg" />
                ))}
              </div>
              <div className="h-80 bg-slate-200 rounded-lg" />
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeHubView
                  overview={overview}
                  onLaunchJourney={handleLaunchJourney}
                  onInspectTrain={handleInspectTrain}
                  onInspectStation={handleInspectStation}
                  onTrackTrain={handleTrackTrain}
                  onNavigateTab={(t) => setActiveTab(t as NavTab)}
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
                  onNavigateTab={(t) => setActiveTab(t as NavTab)}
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
            </>
          )}
        </main>

        {/* Quiet Public Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 lg:px-8 py-4 text-xs text-slate-500">
          <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-slate-800 font-medium">
                RailGrid India · Developed by Shubham Yadav · Made in Mumbai, India
              </div>
              <div className="text-[11px] text-slate-500">
                Open-source Indian Railways atlas (MIT License) · Not affiliated with IRCTC or Indian Railways
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <a
                href="mailto:shubhamyadavcodes@gmail.com"
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                shubhamyadavcodes@gmail.com
              </a>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href="https://github.com/134shubhamyadav"
                target="_blank"
                rel="noreferrer"
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                GitHub (@134shubhamyadav)
              </a>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href="https://www.linkedin.com/in/shubham-yadav-dev"
                target="_blank"
                rel="noreferrer"
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                LinkedIn (shubham-yadav-dev)
              </a>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href="https://www.instagram.com/shubham.yadav.28"
                target="_blank"
                rel="noreferrer"
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Instagram (@shubham.yadav.28)
              </a>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">|</span>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Sources
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('exports')}
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Exports
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('docs')}
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                API &amp; Docs
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
