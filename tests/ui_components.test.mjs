import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { StationCongestionCard } = await import('../src/components/StationCongestionCard.tsx');
const { OperatingDaysStrip } = await import('../src/components/OperatingDaysStrip.tsx');
const { ContactLegalView } = await import('../src/components/ContactLegalView.tsx');
const { parseUrlState, buildUrlSearch } = await import('../src/hooks/useUrlNavigation.ts');
const { ObsidianMapZoomHud, ObsidianMapLayerButton } = await import('../src/components/ObsidianMapHud.tsx');
const { StationAutocompleteInput } = await import('../src/components/StationAutocompleteInput.tsx');
const { RailGridWalkthroughVideo } = await import('../src/components/RailGridWalkthroughVideo.tsx');

test('StationCongestionCard renders congestion index, tier badge, IST peak/quiet windows, and 24h bars', () => {
  const hourlyBins = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    halting_count: hour === 9 ? 28 : 4,
    passing_count: hour === 9 ? 6 : 1,
    origin_dest_count: hour === 9 ? 4 : 0,
    platform_dwell_mins: hour === 9 ? 180 : 12
  }));

  const html = renderToStaticMarkup(
    React.createElement(StationCongestionCard, {
      stationCode: 'CSMT',
      congestion: {
        congestion_index: 84,
        congestion_tier: 'SEVERE',
        peak_hour: 9,
        peak_window_label: '09:00–10:00 IST',
        peak_hour_trains: 28,
        peak_hour_passing: 6,
        peak_hour_dwell_mins: 180,
        quietest_hour: 3,
        quiet_window_label: '03:00–04:00 IST',
        quiet_hour_trains: 4,
        morning_peak_trains: 40,
        evening_peak_trains: 35,
        night_trains: 22,
        estimated_concurrent_platforms_peak: 3,
        hourly_bins: hourlyBins,
        methodology_note: 'Test timetable methodology'
      }
    })
  );

  assert.match(html, /CSMT/);
  assert.match(html, /84/);
  assert.match(html, /Scheduled Station Activity Index/);
  assert.match(html, /Severe Scheduled Activity/);
  assert.match(html, /09:00–10:00 IST/);
  assert.match(html, /03:00–04:00 IST/);
});

test('OperatingDaysStrip accurately reflects verified daily vs unverified 2016 schedules', () => {
  const dailyHtml = renderToStaticMarkup(
    React.createElement(OperatingDaysStrip, {
      operatingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    })
  );
  assert.match(dailyHtml, /Daily/);

  const unverifiedHtml = renderToStaticMarkup(
    React.createElement(OperatingDaysStrip, {
      operatingDays: [],
      frequencyHint: 'WEEKLY'
    })
  );
  assert.match(unverifiedHtml, /Weekly \(day unverified\)/);

  const reassignedHtml = renderToStaticMarkup(
    React.createElement(OperatingDaysStrip, {
      operatingDays: [],
      operatingDaysStatus: 'NUMBER_REASSIGNED_IN_2026'
    })
  );
  assert.match(reassignedHtml, /reassigned to another route in 2026/);
});

test('ContactLegalView renders dedicated Contact, Terms & Conditions, Privacy Policy, Data Accuracy, and Disclaimers tabs', () => {
  const contactHtml = renderToStaticMarkup(
    React.createElement(ContactLegalView, { initialSubTab: 'contact' })
  );
  assert.match(contactHtml, /Contact/);
  assert.match(contactHtml, /Terms &amp; Conditions/);
  assert.match(contactHtml, /Privacy Policy/);
  assert.match(contactHtml, /Data Accuracy/);
  assert.match(contactHtml, /Disclaimers/);
  // Blank-by-default fields must have empty default values (no fake pre-filled input)
  assert.doesNotMatch(contactHtml, /example\.com/);

  const termsHtml = renderToStaticMarkup(
    React.createElement(ContactLegalView, { initialSubTab: 'terms' })
  );
  assert.match(termsHtml, /Apache License 2\.0/);
  assert.match(termsHtml, /DATA_LICENSE\.md/);

  const privacyHtml = renderToStaticMarkup(
    React.createElement(ContactLegalView, { initialSubTab: 'privacy' })
  );
  assert.match(privacyHtml, /Privacy/i);

  const accuracyHtml = renderToStaticMarkup(
    React.createElement(ContactLegalView, { initialSubTab: 'accuracy' })
  );
  assert.match(accuracyHtml, /Accuracy/i);

  const disclaimersHtml = renderToStaticMarkup(
    React.createElement(ContactLegalView, { initialSubTab: 'disclaimers' })
  );
  assert.match(disclaimersHtml, /Indian Railways/);
});

test('parseUrlState and buildUrlSearch preserve planner, train, station, live, and legal deep-links', () => {
  const plannerState = parseUrlState('?view=planner&from=mmct&to=ndls&days=15&quota=tq');
  assert.equal(plannerState.tab, 'planner');
  assert.equal(plannerState.journeyFrom, 'MMCT');
  assert.equal(plannerState.journeyTo, 'NDLS');
  assert.equal(plannerState.journeyDays, 15);
  assert.equal(plannerState.journeyQuota, 'TQ');
  assert.equal(buildUrlSearch(plannerState), '?view=planner&from=MMCT&to=NDLS&days=15&quota=TQ');

  const stationState = parseUrlState('?view=stations&station=csmt');
  assert.equal(stationState.tab, 'stations');
  assert.equal(stationState.stationCode, 'CSMT');
  assert.equal(buildUrlSearch(stationState), '?view=stations&station=CSMT');

  const liveState = parseUrlState('?view=live&train=12951');
  assert.equal(liveState.tab, 'live');
  assert.equal(liveState.trackTrainNumber, '12951');
  assert.equal(buildUrlSearch(liveState), '?view=live&train=12951');

  const legalState = parseUrlState('?view=contact&section=privacy');
  assert.equal(legalState.tab, 'contact');
  assert.equal(legalState.legalTab, 'privacy');
  assert.equal(buildUrlSearch(legalState), '?view=contact&section=privacy');

  const fallbackState = parseUrlState('?view=invalid_tab');
  assert.equal(fallbackState.tab, 'home');
  assert.equal(buildUrlSearch(fallbackState), '');
});

test('ObsidianMapHud and StationAutocompleteInput render accessible HUD and combobox markup', () => {
  const hudHtml = renderToStaticMarkup(
    React.createElement(ObsidianMapZoomHud, {
      onZoomIn: () => {},
      onZoomOut: () => {},
      onReset: () => {},
      onCenterTarget: () => {}
    })
  );
  assert.match(hudHtml, /aria-label="Zoom in"/);
  assert.match(hudHtml, /aria-label="Zoom out"/);
  assert.match(hudHtml, /aria-label="Reset view"/);
  assert.match(hudHtml, /aria-label="Center on active train"/);

  const btnHtml = renderToStaticMarkup(
    React.createElement(ObsidianMapLayerButton, { active: true, onClick: () => {} }, 'Districts')
  );
  assert.match(btnHtml, /aria-pressed="true"/);
  assert.match(btnHtml, /Districts/);

  const comboHtml = renderToStaticMarkup(
    React.createElement(StationAutocompleteInput, {
      id: 'from-station',
      label: 'From Station',
      value: 'MMCT',
      onChange: () => {}
    })
  );
  assert.match(comboHtml, /role="combobox"/);
  assert.match(comboHtml, /aria-autocomplete="list"/);
  assert.match(comboHtml, /aria-controls="from-station-listbox"/);
});

test('RailGridWalkthroughVideo renders fast click-to-play facade without eager YouTube iframe', () => {
  const html = renderToStaticMarkup(React.createElement(RailGridWalkthroughVideo));
  assert.match(html, /3-Minute Product Walkthrough/);
  assert.match(html, /8gg8oOBWTA8/);
  assert.match(html, /Play 3-minute RailGrid India walkthrough video inline/);
  assert.doesNotMatch(html, /<iframe/i);
});
