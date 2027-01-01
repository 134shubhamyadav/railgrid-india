import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Github,
  Instagram,
  Linkedin,
  Lock,
  Mail,
  MapPin,
  Scale,
  Send,
  ShieldCheck
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { RG_EASE_SETTLE, RG_SPRING_LENS } from './MotionPrimitives';
import { SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';
import { REPO_URL } from '../lib/utils';
import metrics from '../data/generated_metrics.json';

export type LegalSubTab = 'contact' | 'terms' | 'privacy' | 'accuracy' | 'disclaimers';

interface ContactLegalViewProps {
  initialSubTab?: LegalSubTab;
  onSubTabChange?: (subTab: LegalSubTab) => void;
}

const SUBTABS: Array<{
  id: LegalSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'contact', label: 'Contact', icon: Mail },
  { id: 'terms', label: 'Terms & Conditions', icon: FileText },
  { id: 'privacy', label: 'Privacy Policy', icon: Lock },
  { id: 'accuracy', label: 'Data Accuracy', icon: ShieldCheck },
  { id: 'disclaimers', label: 'Disclaimers', icon: AlertTriangle }
];

const INQUIRY_TOPICS = [
  'General Inquiry',
  'Timetable or Stop Correction',
  'Station Coordinate Correction',
  'REST API or SDK Support',
  'Open Dataset Licensing'
] as const;

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Please enter your name.'),
  email: z.string().trim().email('Please enter a valid email address.'),
  topic: z.string().min(1),
  message: z.string().trim().min(10, 'Please enter a message of at least 10 characters.')
});

type ContactFormValues = z.infer<typeof contactSchema>;

export const ContactLegalView: React.FC<ContactLegalViewProps> = ({
  initialSubTab = 'contact',
  onSubTabChange
}) => {
  const [activeSubTab, setActiveSubTab] = useState<LegalSubTab>(initialSubTab);
  const [submittedDraft, setSubmittedDraft] = useState<{
    name: string;
    email: string;
    topic: string;
    message: string;
    mailtoHref: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: '',
      email: '',
      topic: INQUIRY_TOPICS[0],
      message: ''
    }
  });

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const onValidSubmit = (values: ContactFormValues) => {
    const subject = encodeURIComponent(`[RailGrid India · ${values.topic}] Message from ${values.name}`);
    const body = encodeURIComponent(
      `Name: ${values.name}\nReply Email: ${values.email}\nTopic: ${values.topic}\n\n${values.message}`
    );
    setSubmittedDraft({
      ...values,
      mailtoHref: `mailto:shubhamyadavcodes@gmail.com?subject=${subject}&body=${body}`
    });
    toast.success('Direct email inquiry draft prepared');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#0f172a]">
            Contact, Governance &amp; Disclosures
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Reach the RailGrid India project maintainer or review our Terms &amp; Conditions, Privacy Policy,
            Data Accuracy boundaries, and independent Disclaimers.
          </p>
        </div>

        {/* Sub-page Selector with Sliding Ivory Lens */}
        <div
          role="tablist"
          aria-label="Contact and legal sections"
          className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-full bg-slate-50 border border-slate-200 self-start xl:self-auto max-w-full overflow-x-auto shrink-0"
        >
          {SUBTABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  setActiveSubTab(tab.id);
                  onSubTabChange?.(tab.id);
                }}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-white' : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="contact-legal-subtab-lens"
                    transition={RG_SPRING_LENS}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[#0049ff]"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-page Panel */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeSubTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: RG_EASE_SETTLE } }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
        >
          {activeSubTab === 'contact' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Maintainer Profile & Channels */}
              <SurfaceSecondary className="lg:col-span-5 rounded-2xl p-6 space-y-5">
                <div className="space-y-1.5 pb-4 border-b border-slate-200/80">
                  <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#0049ff]">
                    Project Maintainer
                  </div>
                  <h2 className="font-serif text-2xl font-normal text-[#0f172a]">Shubham Yadav</h2>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0049ff]" />
                    Mumbai, Maharashtra, India
                  </p>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  Report schedule discrepancies, submit verified station WGS84 coordinate fixes, request SDK
                  clarifications, or discuss Indian Railways open-data research.
                </p>

                <div className="space-y-2.5 text-xs">
                  <a
                    href="mailto:shubhamyadavcodes@gmail.com"
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-[#0f172a]">
                      <Mail className="w-4 h-4 text-[#0049ff]" />
                      <span className="font-mono">shubhamyadavcodes@gmail.com</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  </a>

                  <a
                    href={REPO_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-[#0f172a]">
                      <Github className="w-4 h-4 text-[#0049ff]" />
                      <span>GitHub · 134shubhamyadav/railgrid-india</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  </a>

                  <a
                    href="https://www.linkedin.com/in/shubham-yadav-dev"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-[#0f172a]">
                      <Linkedin className="w-4 h-4 text-[#0049ff]" />
                      <span>LinkedIn · shubham-yadav-dev</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  </a>

                  <a
                    href="https://www.instagram.com/shubham.yadav.28"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-200 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-[#0f172a]">
                      <Instagram className="w-4 h-4 text-[#0049ff]" />
                      <span>Instagram · @shubham.yadav.28</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  </a>
                </div>

                {/* Quick links into Legal sub-pages */}
                <div className="pt-3 border-t border-slate-200/80 flex flex-wrap gap-2 text-xs">
                  {SUBTABS.filter((s) => s.id !== 'contact').map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveSubTab(s.id)}
                      className="px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700 hover:text-[#0049ff] hover:border-blue-200 transition-colors"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </SurfaceSecondary>

              {/* Right: Blank-by-default Inquiry & Correction Form */}
              <SurfaceSecondary className="lg:col-span-7 rounded-2xl p-6 space-y-5">
                <div className="pb-4 border-b border-slate-200/80">
                  <h2 className="font-serif text-2xl font-normal text-[#0f172a]">
                    Send an inquiry or data correction
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Compose your note below to prepare a direct email draft to the maintainer without any account signup.
                  </p>
                </div>

                <form onSubmit={handleSubmit(onValidSubmit)} noValidate className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-medium text-slate-600 mb-1.5">
                        Your Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        placeholder="Enter your full name"
                        aria-invalid={Boolean(errors.name)}
                        aria-describedby={errors.name ? 'contact-name-error' : undefined}
                        className="hg-input w-full h-10 px-3 text-sm rounded-xl"
                        {...register('name')}
                      />
                      {errors.name && (
                        <p id="contact-name-error" className="mt-1 text-xs text-red-600" role="alert">
                          {errors.name.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-medium text-slate-600 mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        placeholder="Enter your email address"
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? 'contact-email-error' : undefined}
                        className="hg-input w-full h-10 px-3 text-sm rounded-xl"
                        {...register('email')}
                      />
                      {errors.email && (
                        <p id="contact-email-error" className="mt-1 text-xs text-red-600" role="alert">
                          {errors.email.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-topic" className="block text-xs font-medium text-slate-600 mb-1.5">
                      Topic
                    </label>
                    <select
                      id="contact-topic"
                      className="hg-select w-full h-10 px-3 text-sm rounded-xl"
                      {...register('topic')}
                    >
                      {INQUIRY_TOPICS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-medium text-slate-600 mb-1.5">
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={5}
                      placeholder="Describe your question, station code or train timetable correction, or API inquiry"
                      aria-invalid={Boolean(errors.message)}
                      aria-describedby={errors.message ? 'contact-message-error' : undefined}
                      className="hg-input w-full p-3 text-sm rounded-xl resize-y min-h-[120px]"
                      {...register('message')}
                    />
                    {errors.message && (
                      <p id="contact-message-error" className="mt-1 text-xs text-red-600" role="alert">
                        {errors.message.message}
                      </p>
                    )}
                  </div>

                  {submittedDraft && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5 text-xs">
                      <div className="flex items-center gap-2 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          Inquiry prepared for {submittedDraft.name} ({submittedDraft.topic}).
                        </span>
                      </div>
                      <p className="text-slate-700">
                        Click below to launch your default mail app addressed to{' '}
                        <span className="font-mono text-[#0049ff]">shubhamyadavcodes@gmail.com</span>.
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <a
                          href={submittedDraft.mailtoHref}
                          className="hg-paper-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Open Email Draft
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            reset({
                              name: '',
                              email: '',
                              topic: INQUIRY_TOPICS[0],
                              message: ''
                            });
                            setSubmittedDraft(null);
                          }}
                          className="px-3.5 py-2 text-xs text-slate-700 hover:text-[#0f172a] rounded-full border border-slate-200"
                        >
                          Clear Form
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end">
                    <button
                      type="submit"
                      className="hg-paper-cta inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium rounded-full"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Prepare Email Inquiry</span>
                    </button>
                  </div>
                </form>
              </SurfaceSecondary>
            </div>
          )}

          {activeSubTab === 'terms' && (
            <SurfaceSecondary className="rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="pb-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#0f172a] flex items-center gap-2.5">
                    <Scale className="w-5 h-5 text-[#0049ff]" />
                    Terms &amp; Conditions
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 font-mono">
                    Effective Date: December 15, 2026 · RailGrid India Open Atlas
                  </p>
                </div>
              </div>

              <div className="space-y-5 text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">1. Acceptance of Terms</h3>
                  <p>
                    By accessing the RailGrid India web interface, REST API v1 endpoints, downloadable dataset archives,
                    or <code className="font-mono text-xs text-[#0049ff]">@railgrid-india/sdk</code>, you agree to abide
                    by these Terms &amp; Conditions and respect all upstream source licensing notices.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">2. Software &amp; Open-Dataset Licensing</h3>
                  <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                    <li>
                      <strong>Application Code, API &amp; SDK:</strong> Licensed under the <strong>Apache License 2.0</strong> (datasets under <strong>CC BY 4.0 / ODbL 1.0</strong> — see <code className="font-mono">DATA_LICENSE.md</code>).
                      You may copy, modify, merge, and redistribute the software with original copyright attribution.
                    </li>
                    <li>
                      <strong>Wikidata Station Coordinates:</strong> Dedicated to the public domain under CC0 1.0.
                    </li>
                    <li>
                      <strong>DataMeet &amp; India Boundary GeoJSON Layers:</strong> Community/OpenStreetMap-derived open
                      geodata requiring attribution to upstream contributors.
                    </li>
                    <li>
                      <strong>Public Schedule Reference Indices:</strong> Derived from publicly viewable railway timetable
                      publications without a confirmed commercial redistribution grant. Commercial downstream products
                      must independently verify or license official feeds from CRIS / Indian Railways.
                    </li>
                  </ul>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">3. REST API Fair-Use &amp; Rate Limits</h3>
                  <p>
                    Read-only <code className="font-mono text-xs text-[#0049ff]">GET</code>,{' '}
                    <code className="font-mono text-xs text-[#0049ff]">HEAD</code>, and{' '}
                    <code className="font-mono text-xs text-[#0049ff]">OPTIONS</code> API access is rate-limited to{' '}
                    <strong>120 requests per minute per client IP</strong> (process-local per serverless node unless
                    shared Redis is configured). Bulk consumers should download the compressed ZIP/CSV/JSON artifacts from{' '}
                    <strong>Exports &amp; SQL</strong> rather than polling individual train routes repeatedly.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">4. Prohibited Misrepresentation</h3>
                  <p>
                    You may not present RailGrid India fare estimates, simulated IST train positions, or seat confirmation
                    probabilities as official Indian Railways or IRCTC ticketing confirmations.
                  </p>
                </section>
              </div>
            </SurfaceSecondary>
          )}

          {activeSubTab === 'privacy' && (
            <SurfaceSecondary className="rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="pb-4 border-b border-slate-200/80">
                <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#0f172a] flex items-center gap-2.5">
                  <Lock className="w-5 h-5 text-[#0049ff]" />
                  Privacy Policy
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  Zero Accounts · Zero Tracking Cookies · Ephemeral GPS Only
                </p>
              </div>

              <div className="space-y-5 text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">1. No User Accounts or Behavioral Tracking</h3>
                  <p>
                    RailGrid India operates entirely without user registration, login walls, third-party ad networks,
                    behavioral analytics scripts, or cross-site tracking cookies. All timetable, station, fare
                    estimation, and API explorer tools work anonymously.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">2. Device GPS Location (Live Tracker Mode 2)</h3>
                  <p>
                    If you explicitly enable on-board GPS tracking inside the <strong>Live IST Tracker</strong>, the
                    browser&apos;s <code className="font-mono text-xs text-[#0049ff]">navigator.geolocation</code> API
                    reads your latitude, longitude, and speed solely to snap your position to the selected train&apos;s rail
                    corridor. GPS coordinates are processed ephemerally in memory and are{' '}
                    <strong>never written to databases, server disk logs, or analytics stores</strong>.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">3. Transient Server Request &amp; Rate-Limit Handling</h3>
                  <p>
                    To protect public availability on <code className="font-mono text-xs text-[#0049ff]">/api/v1/*</code>,
                    the server inspects trusted forwarded client IP headers inside an ephemeral 60-second in-memory rate
                    limiter window. These counters automatically expire every minute and are never persisted as user profiles.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">4. Inquiries Sent via Contact</h3>
                  <p>
                    Submitting the inquiry form on the Contact tab formats a standard{' '}
                    <code className="font-mono text-xs text-[#0049ff]">mailto:</code> draft inside your own device&apos;s
                    email application. No form inputs are stored on RailGrid servers.
                  </p>
                </section>
              </div>
            </SurfaceSecondary>
          )}

          {activeSubTab === 'accuracy' && (
            <SurfaceSecondary className="rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="pb-4 border-b border-slate-200/80">
                <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#0f172a] flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#0049ff]" />
                  Data Accuracy &amp; Verification Methodology
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  Dataset Snapshot: {metrics.dataset_version} · Transparent Coverage vs. Independent Verification
                </p>
              </div>

              <div className="space-y-5 text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">1. Coverage Is Not Independent NTES Certification</h3>
                  <p>
                    As of {metrics.snapshot_date}, RailGrid India indexes{' '}
                    <strong>{metrics.stations_total.toLocaleString()} master records</strong> (
                    {metrics.stations_india.toLocaleString()} India + {metrics.stations_cross_border} cross-border BD/NP)
                    across{' '}
                    <strong>
                      {metrics.zones_count - 1} Indian Railways zones plus Konkan Railway Corporation Ltd. (
                      {metrics.zones_count} entities, {metrics.divisions_count} operational divisions)
                    </strong>
                    , <strong>{metrics.trains_total.toLocaleString()} trains</strong> (
                    {metrics.trains_active.toLocaleString()} active + {metrics.trains_historical.toLocaleString()}{' '}
                    historical), and <strong>{metrics.scheduled_stops_total.toLocaleString()} scheduled passenger stops</strong>.
                    Automated validation checks internal schema consistency (
                    {metrics.validation_checks_passed}/{metrics.validation_checks_total} hard gates), while periodic
                    spot audits verify samples against Wikidata CC0 coordinates and GeoJSON Point-in-Polygon boundaries.
                    Having complete operating-day or schedule coverage does not certify real-time parity across all{' '}
                    {metrics.trains_active.toLocaleString()} active trains at every instant.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">2. Geospatial &amp; India Rail Network Representation</h3>
                  <p>
                    The interactive maps render India boundaries ({metrics.states_ut_count} States/UTs and{' '}
                    {metrics.districts_count} Districts, static post-2019 snapshot) alongside{' '}
                    <strong>{metrics.network_links_geojson.toLocaleString()} undirected rail network links</strong> (
                    <code className="font-mono text-xs text-[#0049ff]">physical_track_verified: false</code>) and{' '}
                    <strong>{metrics.osm_track_segments.toLocaleString()} OpenStreetMap ODbL track segments</strong>{' '}
                    (non-zero-length bbox query; not polygon-clipped). Straight-line timetable edges show schedule
                    connectivity and are not surveyed engineering track centerlines.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">3. Fare Estimation &amp; Seat Chance Modeling</h3>
                  <p>
                    The {metrics.fares_total.toLocaleString()} stored fare records (0 official live IRCTC prices) and the
                    Quick Multi-Class Fare Calculator compute indicative Indian Railway Conference Association (IRCA) 2026
                    telescopic base slabs, reservation charges, superfast surcharges, 5% AC GST, and Tatkal/Flexi/Current
                    Booking modifiers. Dynamic IRCTC Flexi-Fare tier escalations, optional onboard catering, and payment
                    gateway convenience fees vary live at booking time.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">4. Scheduled IST Position vs. Live GPS / NTES</h3>
                  <p>
                    When <code className="font-mono text-xs text-[#0049ff]">LIVE_RAIL_API_URL</code> is unconfigured, Mode
                    1 in the Live Tracker strictly interpolates a train&apos;s published 24-hour IST timetable position and
                    labels it as simulated telemetry rather than fabricating live delay figures.
                  </p>
                </section>
              </div>
            </SurfaceSecondary>
          )}

          {activeSubTab === 'disclaimers' && (
            <SurfaceSecondary className="rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="pb-4 border-b border-slate-200/80">
                <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#0f172a] flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-[#0049ff]" />
                  Important Disclaimers
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  Independent Open-Source Project · Non-Affiliation &amp; Liability Notice
                </p>
              </div>

              <div className="space-y-5 text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                <StatusBanner tone="warning" title="Non-Affiliation Notice">
                  RailGrid India is an independent, community open-source atlas and data engineering platform. It is{' '}
                  <strong>not</strong> affiliated with, endorsed by, sponsored by, or officially connected to{' '}
                  <strong>Indian Railways</strong>, <strong>Ministry of Railways (Government of India)</strong>,{' '}
                  <strong>IRCTC</strong>, <strong>CRIS</strong>, or <strong>NTES</strong>.
                </StatusBanner>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">1. Travel &amp; Boarding Confirmation Advisory</h3>
                  <p>
                    Railway timetables, rake compositions, temporary diversions, cancellations, platform assignments,
                    special train extensions, and ticket fares change frequently due to operational notices and weather
                    conditions. Always verify your final departure time, coach position, and running status on official
                    NTES (<span className="font-mono text-xs text-[#0049ff]">enquiry.indianrail.gov.in</span>) and IRCTC (
                    <span className="font-mono text-xs text-[#0049ff]">irctc.co.in</span>) before traveling or booking.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">2. No Warranty &amp; Limitation of Liability</h3>
                  <p>
                    All software, REST API responses, route suggestions, fare estimates, and geospatial files are provided
                    &ldquo;AS IS&rdquo; without warranty of any kind, express or implied, including fitness for navigation,
                    safety-critical operations, or commercial ticketing decisions. Neither the maintainer nor contributors
                    shall be liable for missed trains, financial loss, or damages arising from reliance on reference data.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-base font-medium text-[#0f172a]">3. Cartographic Boundaries</h3>
                  <p>
                    State, Union Territory, and District polygons displayed inside RailGrid India maps are derived from
                    community GeoJSON boundary layers strictly for railway station contextualization and do not represent
                    an authoritative sovereign survey map.
                  </p>
                </section>
              </div>
            </SurfaceSecondary>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
