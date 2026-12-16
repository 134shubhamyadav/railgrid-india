import fs from 'fs';
import path from 'path';

export interface VerifiableTrain {
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  train_status: string;
  origin_code: string;
  destination_code: string;
  zone_code: string | null;
  return_train: string | null;
  operating_days: string[];
  source_id: string;
  verification_status: string;
}

export interface OfficialNoticeFeedStatus {
  feed_id: string;
  source_name: string;
  url: string;
  status: 'REACHABLE' | 'UNREACHABLE_TIMEOUT' | 'HTTP_ERROR';
  http_status: number | null;
  items_scanned: number;
  railway_notices_extracted: number;
  checked_at: string;
  error: string | null;
}

export interface ParsedOfficialNotice {
  notice_id: string;
  source_name: string;
  source_url: string;
  headline: string;
  published_at: string | null;
  notice_category:
    | 'CANCELLATION'
    | 'DIVERSION'
    | 'RESCHEDULED'
    | 'SHORT_TERMINATED'
    | 'OPERATING_DAYS_CHANGE'
    | 'RAILWAY_ADVISORY';
  referenced_train_numbers: string[];
  matched_in_database: string[];
}

export interface VerificationDiscrepancyFlag {
  discrepancy_id: string;
  train_number: string;
  train_name: string;
  train_type: string;
  service_type: string;
  discrepancy_type:
    | 'NOTICE_CANCELLED'
    | 'NOTICE_DIVERTED'
    | 'NOTICE_RESCHEDULED'
    | 'NOTICE_SHORT_TERMINATED'
    | 'OPERATING_DAYS_CONFLICT'
    | 'RETURN_PAIR_MISMATCH'
    | 'MISSING_OPERATING_DAYS'
    | 'STATUS_REQUIRES_NTES_CONFIRMATION';
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  stored_value: string;
  detected_issue: string;
  notice_headline: string | null;
  source_name: string;
  source_url: string;
  detected_at: string;
}

export interface NoticeVerificationReport {
  run_id: string;
  status: 'COMPLETED' | 'RUNNING';
  background_interval_minutes: number;
  started_at: string;
  completed_at: string;
  next_scheduled_run_at: string;
  feeds_checked: OfficialNoticeFeedStatus[];
  official_notices: ParsedOfficialNotice[];
  summary: {
    trains_audited: number;
    active_verified_trains_audited: number;
    live_notice_train_matches: number;
    high_severity_flags: number;
    medium_severity_flags: number;
    info_severity_flags: number;
    missing_operating_days_count: number;
    return_pair_mismatches_count: number;
    historical_unconfirmed_count: number;
    active_trains_clear_in_live_notices: number;
    feed_coverage_status:
      | 'ALL_FEEDS_REACHABLE'
      | 'PARTIAL_PIB_ONLY_ZONAL_UNREACHABLE'
      | 'ALL_FEEDS_UNREACHABLE';
    zonal_feeds_reachable: number;
    zonal_feeds_total: number;
    coverage_caveat: string;
  };
  discrepancies: VerificationDiscrepancyFlag[];
}

// Strictly allowlisted official Government of India / Indian Railways notice endpoints (zero SSRF)
const OFFICIAL_NOTICE_FEEDS: ReadonlyArray<{
  feed_id: string;
  source_name: string;
  url: string;
  kind: 'RSS' | 'HTML';
}> = [
  {
    feed_id: 'PIB_RSS_REGIONAL',
    source_name: 'PIB Government of India — Official Press Releases RSS',
    url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3',
    kind: 'RSS'
  },
  {
    feed_id: 'PIB_RSS_DELHI',
    source_name: 'PIB New Delhi HQ — Official Press Releases RSS',
    url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1',
    kind: 'RSS'
  },
  {
    feed_id: 'IR_CR_NOTICES',
    source_name: 'Central Railway — Official Press Releases',
    url: 'https://cr.indianrailways.gov.in/view_section.jsp?lang=0&id=0,4,268',
    kind: 'HTML'
  },
  {
    feed_id: 'IR_WR_NOTICES',
    source_name: 'Western Railway — Official Press Releases',
    url: 'https://wr.indianrailways.gov.in/view_section.jsp?lang=0&id=0,4,268',
    kind: 'HTML'
  }
];

const ALLOWED_HOSTS = new Set([
  'pib.gov.in',
  'indianrailways.gov.in',
  'cr.indianrailways.gov.in',
  'wr.indianrailways.gov.in',
  'er.indianrailways.gov.in',
  'nr.indianrailways.gov.in',
  'sr.indianrailways.gov.in'
]);

const MAX_RESPONSE_BYTES = 512 * 1024;
const FETCH_TIMEOUT_MS = 5000;

const RAILWAY_KEYWORD_RE =
  /\b(railways?|indian railways|train\s*no\.?|express|superfast|vande bharat|amrit bharat|namo bharat|rajdhani|shatabdi|suburban|memu|demu|emu|diverted|short[- ]terminated|cancelled|rescheduled)\b|रेलवे|रेल|ट्रेन|वंदे भारत|अमृत भारत/i;

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyNoticeCategory(text: string): ParsedOfficialNotice['notice_category'] {
  const lower = text.toLowerCase();
  if (/\bcancell?(ed|ation)\b|रद्द/.test(lower)) return 'CANCELLATION';
  if (/\bdivert(ed|sion)\b|परिवर्तित/.test(lower)) return 'DIVERSION';
  if (/\bshort[- ]?terminat(ed|ion)\b|\bshort[- ]?originat/.test(lower)) return 'SHORT_TERMINATED';
  if (/\breschedul(ed|ing)\b|\bregulat(ed|ion)\b/.test(lower)) return 'RESCHEDULED';
  if (/\b(days of run|operating days|frequency|tri-weekly|bi-weekly|daily)\b/.test(lower)) {
    return 'OPERATING_DAYS_CHANGE';
  }
  return 'RAILWAY_ADVISORY';
}

function mapCategoryToDiscrepancy(
  cat: ParsedOfficialNotice['notice_category']
): VerificationDiscrepancyFlag['discrepancy_type'] {
  switch (cat) {
    case 'CANCELLATION':
      return 'NOTICE_CANCELLED';
    case 'DIVERSION':
      return 'NOTICE_DIVERTED';
    case 'SHORT_TERMINATED':
      return 'NOTICE_SHORT_TERMINATED';
    case 'RESCHEDULED':
      return 'NOTICE_RESCHEDULED';
    case 'OPERATING_DAYS_CHANGE':
      return 'OPERATING_DAYS_CONFLICT';
    default:
      return 'OPERATING_DAYS_CONFLICT';
  }
}

async function fetchAllowlistedFeed(feed: (typeof OFFICIAL_NOTICE_FEEDS)[number]): Promise<{
  feedStatus: OfficialNoticeFeedStatus;
  rawItems: Array<{ title: string; link: string; pubDate: string | null; description: string }>;
}> {
  const checkedAt = new Date().toISOString();
  const parsedUrl = new URL(feed.url);
  if (parsedUrl.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsedUrl.hostname)) {
    throw new Error(`Feed host ${parsedUrl.hostname} is not on official allowlist.`);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const resp = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9'
      }
    });
    clearTimeout(timeout);

    if (!resp.ok) {
      return {
        feedStatus: {
          feed_id: feed.feed_id,
          source_name: feed.source_name,
          url: feed.url,
          status: 'HTTP_ERROR',
          http_status: resp.status,
          items_scanned: 0,
          railway_notices_extracted: 0,
          checked_at: checkedAt,
          error: `Official source returned HTTP ${resp.status}.`
        },
        rawItems: []
      };
    }

    const bodyText = (await resp.text()).slice(0, MAX_RESPONSE_BYTES);
    const rawItems: Array<{ title: string; link: string; pubDate: string | null; description: string }> = [];

    if (feed.kind === 'RSS') {
      const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
      let match: RegExpExecArray | null;
      while ((match = itemRegex.exec(bodyText)) !== null) {
        const block = match[1];
        const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
        const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
        const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
        const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
        const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
        const linkRaw = linkMatch ? decodeXmlEntities(linkMatch[1]) : feed.url;
        const safeLink = /^https?:\/\//i.test(linkRaw) ? linkRaw : feed.url;
        const description = descMatch ? decodeXmlEntities(descMatch[1]) : '';
        const pubDate = dateMatch ? decodeXmlEntities(dateMatch[1]) : null;
        if (title) rawItems.push({ title, link: safeLink, pubDate, description });
      }
    } else {
      // Extract official press release anchor headlines from zonal HTML pages
      const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let match: RegExpExecArray | null;
      while ((match = anchorRegex.exec(bodyText)) !== null && rawItems.length < 80) {
        const href = match[1];
        const text = decodeXmlEntities(match[2]);
        if (text.length >= 24 && RAILWAY_KEYWORD_RE.test(text)) {
          let resolvedUrl = feed.url;
          try {
            const u = new URL(href, parsedUrl.origin);
            if (u.protocol === 'https:' || u.protocol === 'http:') resolvedUrl = u.toString();
          } catch {
            resolvedUrl = feed.url;
          }
          rawItems.push({ title: text, link: resolvedUrl, pubDate: null, description: text });
        }
      }
    }

    return {
      feedStatus: {
        feed_id: feed.feed_id,
        source_name: feed.source_name,
        url: feed.url,
        status: 'REACHABLE',
        http_status: resp.status,
        items_scanned: rawItems.length,
        railway_notices_extracted: 0,
        checked_at: checkedAt,
        error: null
      },
      rawItems
    };
  } catch (err: any) {
    clearTimeout(timeout);
    return {
      feedStatus: {
        feed_id: feed.feed_id,
        source_name: feed.source_name,
        url: feed.url,
        status: 'UNREACHABLE_TIMEOUT',
        http_status: null,
        items_scanned: 0,
        railway_notices_extracted: 0,
        checked_at: checkedAt,
        error: err?.name === 'AbortError'
          ? 'Timed out after 5s (zonal portal often restricts non-India cloud egress).'
          : String(err?.message || 'Network request failed.')
      },
      rawItems: []
    };
  }
}

function writeReportAtomic(report: NoticeVerificationReport) {
  try {
    const targetPath = '/tmp/notice_verification_report.json';
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(report, null, 2), 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    console.warn('[NoticeVerifier] Skipping disk persistence:', err);
  }
}

export class NoticeVerificationService {
  private readonly intervalMinutes: number;
  private latestReport: NoticeVerificationReport | null = null;
  private flagsByTrain = new Map<string, VerificationDiscrepancyFlag[]>();
  private running = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly getTrains: () => VerifiableTrain[];
  private readonly getTrainMap: () => Map<string, VerifiableTrain>;

  constructor(
    getTrains: () => VerifiableTrain[],
    getTrainMap: () => Map<string, VerifiableTrain>,
    intervalMinutes = 30
  ) {
    this.getTrains = getTrains;
    this.getTrainMap = getTrainMap;
    this.intervalMinutes = intervalMinutes;

    // Load cached report from /tmp or bundled snapshot so first request is instant
    const candidates = [
      '/tmp/notice_verification_report.json',
      path.resolve('data/processed/notice_verification_report.json')
    ];
    for (const savedPath of candidates) {
      if (!fs.existsSync(savedPath)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(savedPath, 'utf8')) as NoticeVerificationReport;
        this.latestReport = parsed;
        this.rebuildFlagIndex(parsed.discrepancies || []);
        break;
      } catch {
        // Ignore corrupted cache; try next candidate
      }
    }
  }

  private rebuildFlagIndex(flags: VerificationDiscrepancyFlag[]) {
    const idx = new Map<string, VerificationDiscrepancyFlag[]>();
    for (const f of flags) {
      if (!idx.has(f.train_number)) idx.set(f.train_number, []);
      idx.get(f.train_number)!.push(f);
    }
    this.flagsByTrain = idx;
  }

  public startBackgroundScheduler() {
    if (this.timer) return;
    // Skip redundant boot scan when cached report is already fresh (< intervalMinutes old)
    const lastCompletedMs = this.latestReport?.completed_at
      ? Date.parse(this.latestReport.completed_at)
      : 0;
    const isFresh =
      Number.isFinite(lastCompletedMs) &&
      Date.now() - lastCompletedMs < this.intervalMinutes * 60 * 1000;

    if (!isFresh) {
      const bootTimer = setTimeout(() => {
        this.runScan().catch((err) => console.warn('[NoticeVerifier] Initial scan error:', err));
      }, 4000);
      bootTimer.unref?.();
    }

    this.timer = setInterval(() => {
      this.runScan().catch((err) => console.warn('[NoticeVerifier] Scheduled scan error:', err));
    }, this.intervalMinutes * 60 * 1000);
    this.timer.unref?.();
    console.log(`[NoticeVerifier] Background notice verification scheduler started (every ${this.intervalMinutes} min).`);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public getLatestReport(): NoticeVerificationReport | null {
    return this.latestReport;
  }

  public getFlagsForTrain(trainNumber: string): VerificationDiscrepancyFlag[] {
    return this.flagsByTrain.get(trainNumber) || [];
  }

  public async runScan(): Promise<NoticeVerificationReport> {
    if (this.running && this.latestReport) {
      return this.latestReport;
    }
    this.running = true;
    const startedAt = new Date().toISOString();
    const runId = `VER_${startedAt.replace(/[-:.TZ]/g, '').slice(0, 14)}`;

    try {
      const trains = this.getTrains();
      const trainByNumber = this.getTrainMap();

      // 1. Concurrently fetch all allowlisted official feeds
      const feedResults = await Promise.all(OFFICIAL_NOTICE_FEEDS.map((f) => fetchAllowlistedFeed(f)));
      const feedsChecked: OfficialNoticeFeedStatus[] = [];
      const officialNotices: ParsedOfficialNotice[] = [];
      const discrepancies: VerificationDiscrepancyFlag[] = [];
      const liveMatchedTrainSet = new Set<string>();
      const seenFlagKeys = new Set<string>();

      const pushFlag = (flag: VerificationDiscrepancyFlag) => {
        const key = `${flag.train_number}::${flag.discrepancy_type}`;
        if (seenFlagKeys.has(key)) return;
        seenFlagKeys.add(key);
        discrepancies.push(flag);
      };

      let noticeSeq = 1;
      for (const { feedStatus, rawItems } of feedResults) {
        let extractedForFeed = 0;
        for (const item of rawItems) {
          const combined = `${item.title} ${item.description}`;
          if (!RAILWAY_KEYWORD_RE.test(combined)) continue;

          extractedForFeed++;
          const rawNumbers = Array.from(new Set(combined.match(/\b[0-9]{5}\b/g) || []));
          const matchedInDb = rawNumbers.filter((num) => trainByNumber.has(num));
          const category = classifyNoticeCategory(combined);

          const noticeId = `${feedStatus.feed_id}_${noticeSeq++}`;
          officialNotices.push({
            notice_id: noticeId,
            source_name: feedStatus.source_name,
            source_url: item.link,
            headline: item.title.slice(0, 220),
            published_at: item.pubDate,
            notice_category: category,
            referenced_train_numbers: rawNumbers.slice(0, 15),
            matched_in_database: matchedInDb
          });

          // Cross-reference every matched train number against our database
          for (const tNum of matchedInDb) {
            const tr = trainByNumber.get(tNum)!;
            liveMatchedTrainSet.add(tNum);
            const discType = mapCategoryToDiscrepancy(category);
            const isSevere =
              discType === 'NOTICE_CANCELLED' ||
              discType === 'NOTICE_DIVERTED' ||
              discType === 'NOTICE_SHORT_TERMINATED';
            pushFlag({
              discrepancy_id: `FLAG_${runId}_${tNum}_${discType}`,
              train_number: tr.train_number,
              train_name: tr.train_name,
              train_type: tr.train_type,
              service_type: tr.service_type,
              discrepancy_type: discType,
              severity: isSevere ? 'HIGH' : 'MEDIUM',
              stored_value: `status=${tr.train_status}; days=${tr.operating_days.length > 0 ? tr.operating_days.map((d) => d.slice(0, 3)).join(',') : 'UNVERIFIED'}`,
              detected_issue: `Official notice references train ${tr.train_number} under ${category}; verify live status/diversion on NTES.`,
              notice_headline: item.title.slice(0, 180),
              source_name: feedStatus.source_name,
              source_url: item.link,
              detected_at: startedAt
            });
          }
        }
        feedStatus.railway_notices_extracted = extractedForFeed;
        feedsChecked.push(feedStatus);
      }

      // 2. Deterministic cross-reference checks across all trains in database (zero fabrication)
      let activeVerifiedCount = 0;
      let missingOpDaysCount = 0;
      let returnPairMismatchesCount = 0;
      let historicalUnconfirmedCount = 0;

      for (const tr of trains) {
        if (tr.train_status === 'ACTIVE') activeVerifiedCount++;

        // A. Missing operating days check
        if (!tr.operating_days || tr.operating_days.length === 0) {
          missingOpDaysCount++;
          // Flag ACTIVE trains missing operating days as HIGH/MEDIUM, and sample baseline trains cleanly
          if (tr.train_status === 'ACTIVE') {
            pushFlag({
              discrepancy_id: `FLAG_${runId}_${tr.train_number}_MISSING_DAYS`,
              train_number: tr.train_number,
              train_name: tr.train_name,
              train_type: tr.train_type,
              service_type: tr.service_type,
              discrepancy_type: 'MISSING_OPERATING_DAYS',
              severity: 'MEDIUM',
              stored_value: 'operating_days=[]',
              detected_issue: `Active service ${tr.train_number} has unverified weekly operating days; requires official NTES/IRCTC schedule confirmation.`,
              notice_headline: null,
              source_name: 'RailGrid Deterministic Operating-Day Cross-Check',
              source_url: 'https://enquiry.indianrail.gov.in/mntes/',
              detected_at: startedAt
            });
          }
        }

        // B. Return-pair operating days & operational status consistency check
        if (tr.return_train && trainByNumber.has(tr.return_train)) {
          const ret = trainByNumber.get(tr.return_train)!;
          const statusConflict = tr.train_status === 'ACTIVE' && ret.train_status !== 'ACTIVE';
          const daysCountConflict =
            tr.operating_days.length > 0 &&
            ret.operating_days.length > 0 &&
            tr.operating_days.length !== ret.operating_days.length;

          if (statusConflict || daysCountConflict) {
            returnPairMismatchesCount++;
            pushFlag({
              discrepancy_id: `FLAG_${runId}_${tr.train_number}_RET_PAIR`,
              train_number: tr.train_number,
              train_name: tr.train_name,
              train_type: tr.train_type,
              service_type: tr.service_type,
              discrepancy_type: 'RETURN_PAIR_MISMATCH',
              severity: 'MEDIUM',
              stored_value: `${tr.train_number} (${tr.train_status}, ${tr.operating_days.length}d/wk) vs return ${ret.train_number} (${ret.train_status}, ${ret.operating_days.length}d/wk)`,
              detected_issue: statusConflict
                ? `Return pair ${ret.train_number} is still ${ret.train_status} while ${tr.train_number} is ACTIVE; cross-check current operation of return leg.`
                : `Weekly frequency mismatch between ${tr.train_number} (${tr.operating_days.length}d) and return ${ret.train_number} (${ret.operating_days.length}d).`,
              notice_headline: null,
              source_name: 'RailGrid Return-Pair Schedule Cross-Check',
              source_url: 'https://enquiry.indianrail.gov.in/mntes/',
              detected_at: startedAt
            });
          }
        }

        // C. Special / Temporary 0xxxx trains from historical snapshot requiring cancellation/expiry check
        if (tr.service_type === 'SPECIAL' || /^0\d{3,4}$/.test(tr.train_number)) {
          historicalUnconfirmedCount++;
          if (discrepancies.filter((d) => d.discrepancy_type === 'STATUS_REQUIRES_NTES_CONFIRMATION').length < 30) {
            pushFlag({
              discrepancy_id: `FLAG_${runId}_${tr.train_number}_SPL_STATUS`,
              train_number: tr.train_number,
              train_name: tr.train_name,
              train_type: tr.train_type,
              service_type: tr.service_type,
              discrepancy_type: 'STATUS_REQUIRES_NTES_CONFIRMATION',
              severity: 'INFO',
              stored_value: `service_type=${tr.service_type}; status=${tr.train_status}`,
              detected_issue: `Special 0xxxx series train from historical snapshot; temporary services frequently expire or are cancelled—verify active dates via NTES.`,
              notice_headline: null,
              source_name: 'RailGrid Historical Special Expiry Audit',
              source_url: 'https://enquiry.indianrail.gov.in/mntes/',
              detected_at: startedAt
            });
          }
        }
      }

      // Sort discrepancies: HIGH -> MEDIUM -> INFO, then by train_number
      const sevRank = { HIGH: 0, MEDIUM: 1, INFO: 2 };
      discrepancies.sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || a.train_number.localeCompare(b.train_number));

      const completedAt = new Date().toISOString();
      const nextRunAt = new Date(Date.now() + this.intervalMinutes * 60 * 1000).toISOString();

      const zonalFeeds = feedsChecked.filter((f) => f.feed_id.startsWith('IR_'));
      const zonalReachable = zonalFeeds.filter((f) => f.status === 'REACHABLE').length;
      const totalReachable = feedsChecked.filter((f) => f.status === 'REACHABLE').length;
      const feedCoverageStatus: NoticeVerificationReport['summary']['feed_coverage_status'] =
        totalReachable === 0
          ? 'ALL_FEEDS_UNREACHABLE'
          : zonalReachable < zonalFeeds.length
            ? 'PARTIAL_PIB_ONLY_ZONAL_UNREACHABLE'
            : 'ALL_FEEDS_REACHABLE';
      const coverageCaveat =
        feedCoverageStatus === 'ALL_FEEDS_REACHABLE'
          ? 'All configured PIB & zonal press-release endpoints responded; cross-check NTES for real-time station-level disruptions.'
          : feedCoverageStatus === 'PARTIAL_PIB_ONLY_ZONAL_UNREACHABLE'
            ? `Only ${totalReachable}/${feedsChecked.length} official feeds responded (${zonalReachable}/${zonalFeeds.length} zonal IR press-release portals reachable; zonal portals timed out on cloud egress). Absence of live notice flags does NOT guarantee trains are unaffected by local cancellations or diversions—always verify on NTES.`
            : 'All external official notice feeds were unreachable during this scan window. Only deterministic database integrity checks were evaluated.';

      const report: NoticeVerificationReport = {
        run_id: runId,
        status: 'COMPLETED',
        background_interval_minutes: this.intervalMinutes,
        started_at: startedAt,
        completed_at: completedAt,
        next_scheduled_run_at: nextRunAt,
        feeds_checked: feedsChecked,
        official_notices: officialNotices.slice(0, 40),
        summary: {
          trains_audited: trains.length,
          active_verified_trains_audited: activeVerifiedCount,
          live_notice_train_matches: liveMatchedTrainSet.size,
          high_severity_flags: discrepancies.filter((d) => d.severity === 'HIGH').length,
          medium_severity_flags: discrepancies.filter((d) => d.severity === 'MEDIUM').length,
          info_severity_flags: discrepancies.filter((d) => d.severity === 'INFO').length,
          missing_operating_days_count: missingOpDaysCount,
          return_pair_mismatches_count: returnPairMismatchesCount,
          historical_unconfirmed_count: historicalUnconfirmedCount,
          active_trains_clear_in_live_notices: Math.max(
            0,
            activeVerifiedCount -
              Array.from(liveMatchedTrainSet).filter((n) => trainByNumber.get(n)?.train_status === 'ACTIVE').length
          ),
          feed_coverage_status: feedCoverageStatus,
          zonal_feeds_reachable: zonalReachable,
          zonal_feeds_total: zonalFeeds.length,
          coverage_caveat: coverageCaveat
        },
        discrepancies
      };

      this.latestReport = report;
      this.rebuildFlagIndex(discrepancies);
      writeReportAtomic(report);
      return report;
    } finally {
      this.running = false;
    }
  }
}
