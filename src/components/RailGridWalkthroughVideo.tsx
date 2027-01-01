import React, { useState } from 'react';
import { Clock, Play, ShieldCheck, X } from 'lucide-react';
import { ScrollReveal } from './MotionPrimitives';

const VIDEO_ID = '8gg8oOBWTA8';
const EMBED_URL = `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&color=white`;
const THUMB_MAXRES = `https://i.ytimg.com/vi/${VIDEO_ID}/maxresdefault.jpg`;
const THUMB_HQ = `https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`;
const LOCAL_FALLBACK_POSTER = '/images/rail/vande_bharat_sleeper_jul2026.jpg';

let preconnected = false;
function preconnectYouTube() {
  if (preconnected || typeof document === 'undefined') return;
  preconnected = true;
  for (const href of [
    'https://www.youtube-nocookie.com',
    'https://i.ytimg.com'
  ]) {
    if (!document.querySelector(`link[rel="preconnect"][href="${href}"]`)) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = href;
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
  }
}

export const RailGridWalkthroughVideo: React.FC = () => {
  const [playing, setPlaying] = useState(false);
  const [thumbSrc, setThumbSrc] = useState(THUMB_MAXRES);

  const handleThumbError = () => {
    setThumbSrc((prev) =>
      prev === THUMB_MAXRES ? THUMB_HQ : LOCAL_FALLBACK_POSTER
    );
  };

  return (
    <ScrollReveal>
      <section
        aria-labelledby="railgrid-walkthrough-heading"
        className="rounded-3xl bg-white border border-slate-200/90 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.18)] overflow-hidden"
      >
        <div className="p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0049ff]">
              <Clock className="w-3.5 h-3.5" />
              <span>3-Minute Product Walkthrough</span>
            </div>

            <h2
              id="railgrid-walkthrough-heading"
              className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] leading-[1.15] text-[#0f172a]"
            >
              See RailGrid India in action — right here.
            </h2>

            <p className="text-sm text-slate-600 leading-relaxed">
              A quick guided tour through journey planning, alias-aware station search, ticket-style fare estimation, live corridor maps, and the open REST API v1 — plays inline without leaving this page.
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Privacy-enhanced embed
              </span>
              <span>·</span>
              <span>Instant page load (loads on click)</span>
            </div>

            {playing && (
              <button
                type="button"
                onClick={() => setPlaying(false)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f172a] border border-slate-200 hover:border-slate-300 bg-slate-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Close player
              </button>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#0b1120] border border-slate-200/80 shadow-[0_18px_40px_-18px_rgba(15,23,42,0.45)]">
              {playing ? (
                <iframe
                  title="RailGrid India 3-minute walkthrough video"
                  src={EMBED_URL}
                  className="absolute inset-0 w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setPlaying(true)}
                  onMouseEnter={preconnectYouTube}
                  onFocus={preconnectYouTube}
                  aria-label="Play 3-minute RailGrid India walkthrough video inline"
                  className="group relative w-full h-full block text-left cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0049ff]/40"
                >
                  <img
                    src={thumbSrc}
                    onError={handleThumbError}
                    alt="RailGrid India 3-minute walkthrough video preview"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0b1120]/75 via-[#0b1120]/20 to-transparent transition-opacity duration-300 group-hover:opacity-90"
                  />

                  <span
                    aria-hidden="true"
                    className="absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0b1120]/80 backdrop-blur-sm border border-white/15 text-[11px] font-mono font-semibold text-white"
                  >
                    3:00
                  </span>

                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#0049ff] text-white flex items-center justify-center shadow-[0_18px_40px_-8px_rgba(0,73,255,0.75)] ring-4 ring-white/25 transition-transform duration-300 group-hover:scale-105 group-active:scale-95">
                      <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-white ml-1" />
                    </span>
                  </span>

                  <span className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between gap-3 text-white">
                    <span className="text-xs sm:text-sm font-semibold truncate drop-shadow">
                      Watch RailGrid India Walkthrough
                    </span>
                    <span className="text-[11px] text-white/85 shrink-0 hidden sm:inline">
                      Plays inline
                    </span>
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
};
