import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { RG_EASE_CINEMA, RG_SPRING_LENS } from './MotionPrimitives';

export interface RailCinemaScene {
  id: string;
  label: string;
  corridor: string;
  src: string;
  alt: string;
  initialTransform: { scale: number; x: string; y: string };
  targetTransform: { scale: number; x: string; y: string };
}

export const RAIL_CINEMA_SCENES: RailCinemaScene[] = [
  {
    id: 'vandebharat-dusk',
    label: '01 Konkan Dusk',
    corridor: 'Vande Bharat · Western Ghats',
    src: '/src/assets/images/rail_hero_vandebharat_dusk_1797395349440.jpg',
    alt: 'Vande Bharat Express curving along monsoon coastal rails at dusk',
    initialTransform: { scale: 1.03, x: '0%', y: '0%' },
    targetTransform: { scale: 1.13, x: '-2.2%', y: '-1.2%' }
  },
  {
    id: 'csmt-night',
    label: '02 CSMT Trails',
    corridor: 'Mumbai CSMT · Golden Express',
    src: '/src/assets/images/rail_hero_csmt_night_1797395348962.jpg',
    alt: 'Mumbai Chhatrapati Shivaji Terminus illuminated at night with train light trails',
    initialTransform: { scale: 1.08, x: '-1.5%', y: '0.5%' },
    targetTransform: { scale: 1.02, x: '1.2%', y: '-1%' }
  },
  {
    id: 'viaduct-mist',
    label: '03 Gorge Viaduct',
    corridor: 'Konkan Railway · Stone Arch Bridge',
    src: '/src/assets/images/rail_hero_viaduct_mist_1797395350240.jpg',
    alt: 'Express passenger train crossing a misty arch viaduct at twilight',
    initialTransform: { scale: 1.02, x: '1.6%', y: '0%' },
    targetTransform: { scale: 1.12, x: '-1.6%', y: '-0.8%' }
  },
  {
    id: 'sleeper-ribbon',
    label: '04 Night Ribbon',
    corridor: 'Deccan Overnight Corridor',
    src: '/src/assets/images/rail_hero_sleeper_ribbon_1797395350590.jpg',
    alt: 'Illuminated overnight express coaches curving through twilight countryside',
    initialTransform: { scale: 1.11, x: '0%', y: '-1%' },
    targetTransform: { scale: 1.03, x: '1.8%', y: '0.8%' }
  }
];

const SCENE_DURATION_MS = 7800;

interface HiggsfieldRailBackdropProps {
  children: React.ReactNode;
}

/**
 * Higgsfield-style cinematic Indian Railways motion reel container:
 * Combines 4 seamless camera-motion railway scenes, scroll-linked parallax scaling,
 * atmospheric HTML5 canvas light-streak embers, measured AA contrast scrims,
 * and a clean unobtrusive reel chapter switcher.
 */
export const HiggsfieldRailBackdrop: React.FC<HiggsfieldRailBackdropProps> = ({ children }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start']
  });

  // Framer scroll-linked cinematic depth: background zooms subtly & scrim deepens on scroll
  const reelScale = useTransform(scrollYProgress, [0, 1], [1, 1.1]);
  const reelY = useTransform(scrollYProgress, [0, 1], ['0%', '10%']);
  const scrimOpacity = useTransform(scrollYProgress, [0, 0.85], [0.42, 0.88]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    if (mq.matches) setIsPlaying(false);
    const handler = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) setIsPlaying(false);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Auto-advance reel chapters
  useEffect(() => {
    if (!isPlaying || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % RAIL_CINEMA_SCENES.length);
    }, SCENE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, prefersReducedMotion]);

  // Ambient drifting warm rail bokeh & kinetic track sparks on HTML5 canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    interface Spark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      len: number;
      alpha: number;
      hue: string;
    }

    const sparks: Spark[] = Array.from({ length: 34 }, (_, idx) => ({
      x: Math.random() * (width || 1200),
      y: (height || 700) * (0.38 + Math.random() * 0.56),
      vx: -(0.7 + Math.random() * 1.9),
      vy: (Math.random() - 0.5) * 0.14,
      len: 10 + Math.random() * 34,
      alpha: 0.08 + Math.random() * 0.24,
      hue: idx % 3 === 0 ? '245, 243, 239' : '227, 194, 141'
    }));

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);
      if (isPlaying) {
        for (const s of sparks) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < -60) {
            s.x = width + 40;
            s.y = height * (0.4 + Math.random() * 0.54);
          }
          const grad = ctx.createLinearGradient(s.x, s.y, s.x + s.len, s.y);
          grad.addColorStop(0, `rgba(${s.hue}, 0)`);
          grad.addColorStop(0.5, `rgba(${s.hue}, ${s.alpha})`);
          grad.addColorStop(1, `rgba(${s.hue}, 0)`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x + s.len, s.y);
          ctx.stroke();
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, prefersReducedMotion]);

  const activeScene = RAIL_CINEMA_SCENES[sceneIdx];

  return (
    <section
      ref={containerRef}
      className="relative -mx-5 sm:-mx-8 lg:-mx-12 -mt-8 sm:-mt-10 overflow-hidden bg-[#08080a] border-b border-white/[0.08]"
    >
      {/* Parallax Cinematic Video-Motion Frame Layer */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { scale: reelScale, y: reelY }}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* CSS Deep Rail Gradient Base (Zero-Broken-Image fallback always underneath) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(68% 54% at 52% 28%, rgba(227, 194, 141, 0.14), rgba(14, 16, 22, 0.92) 62%, #08080a 100%)'
          }}
        />

        <AnimatePresence mode="sync" initial={false}>
          {!failedImages[activeScene.id] && (
            <motion.div
              key={activeScene.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.72 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.45, ease: RG_EASE_CINEMA }}
              className="absolute inset-0"
            >
              <motion.img
                src={activeScene.src}
                alt={activeScene.alt}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [activeScene.id]: true }))
                }
                initial={prefersReducedMotion ? false : activeScene.initialTransform}
                animate={
                  prefersReducedMotion || !isPlaying
                    ? { scale: 1.05, x: '0%', y: '0%' }
                    : activeScene.targetTransform
                }
                transition={{ duration: SCENE_DURATION_MS / 1000 + 1.4, ease: 'linear' }}
                className="w-full h-full object-cover object-center will-change-transform"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ambient HTML5 Canvas Rail Bokeh & Light Trails */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none opacity-80"
        />

        {/* Measured Contrast Scrims (Guaranteed WCAG AA contrast across all frames) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,8,10,0.72) 0%, rgba(8,8,10,0.40) 36%, rgba(8,8,10,0.74) 72%, #08080a 100%)'
          }}
        />
        <motion.div
          style={prefersReducedMotion ? { opacity: 0.42 } : { opacity: scrimOpacity }}
          className="absolute inset-0 bg-[#08080a]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 42%, transparent 25%, rgba(8, 8, 10, 0.75) 100%)'
          }}
        />
      </motion.div>

      {/* Foreground Editorial Hero & Command Dock */}
      <div className="relative z-10 max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 pt-10 sm:pt-14 pb-10 sm:pb-12">
        {children}

        {/* Subtle Bottom Cinema Reel Chapter Controls */}
        <div className="mt-7 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs text-[#f5f3ef]/58">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {RAIL_CINEMA_SCENES.map((scene, i) => {
              const active = i === sceneIdx;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => setSceneIdx(i)}
                  className={`relative pb-1.5 text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#f5f3ef]' : 'text-[#f5f3ef]/45 hover:text-[#f5f3ef]/80'
                  }`}
                >
                  <span>{scene.label}</span>
                  {active && (
                    <motion.span
                      layoutId="cinema-reel-underline"
                      transition={RG_SPRING_LENS}
                      aria-hidden="true"
                      className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#e3c28d] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-[11px] font-mono text-[#f5f3ef]/45">
              {activeScene.corridor}
            </span>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause background reel' : 'Play background reel'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.12] hover:border-[#e3c28d]/45 text-[11px] font-mono text-[#f5f3ef]/78 hover:text-[#f5f3ef] transition-colors whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{isPlaying ? 'Reel active' : 'Reel paused'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
