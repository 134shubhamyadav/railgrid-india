import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { RG_EASE_CINEMA, RG_SPRING_LENS } from './MotionPrimitives';

export interface RailCinemaScene {
  id: string;
  label: string;
  corridor: string;
  credit: string;
  src: string;
  alt: string;
}

export const RAIL_CINEMA_SCENES: RailCinemaScene[] = [
  {
    id: 'vandebharat-express',
    label: '01 Vande Bharat',
    corridor: '22223 CSMT – Sainagar Shirdi Express',
    credit: 'Photo: Heyranjeet (CC0 · Wikimedia Commons)',
    src: '/images/rail/vande_bharat_express.jpg',
    alt: '22223 Mumbai CSMT–Sainagar Shirdi Vande Bharat Express curving along electrified broad-gauge track'
  },
  {
    id: 'csmt-night',
    label: '02 CSMT Terminus',
    corridor: 'Mumbai Chhatrapati Shivaji Maharaj Terminus',
    credit: 'Photo: Avinash Anand (CC BY 2.0 · Wikimedia Commons)',
    src: '/images/rail/csmt_night.jpg',
    alt: 'Chhatrapati Shivaji Maharaj Terminus in Mumbai illuminated at night'
  },
  {
    id: 'pamban-sunset',
    label: '03 Pamban Sea Bridge',
    corridor: 'Pamban Railway Bridge · Southern Railway',
    credit: 'Photo: Suryaprakash.REIT19 (CC BY-SA 4.0 · Wikimedia Commons)',
    src: '/images/rail/pamban_bridge_sunset.jpg',
    alt: 'Boat Mail Express crossing the Pamban Railway Bridge Scherzer lift span at sunset'
  },
  {
    id: 'rajdhani-corridor',
    label: '04 Rajdhani Express',
    corridor: '22222 CSMT – Hazrat Nizamuddin Rajdhani',
    credit: 'Photo: Heyranjeet (CC0 · Wikimedia Commons)',
    src: '/images/rail/rajdhani_express.jpg',
    alt: 'WAP-7 electric locomotive hauling the 22222 Rajdhani Express LHB rake'
  }
];

const SCENE_DURATION_MS = 8400;

interface RailHeroBackdropProps {
  children: React.ReactNode;
}

/**
 * Four-scene Indian Railways photographic backdrop sourced from Wikimedia Commons
 * with verified attribution, keeping foreground typography and search dock prominent.
 */
export const RailHeroBackdrop: React.FC<RailHeroBackdropProps> = ({ children }) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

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

  useEffect(() => {
    if (!isPlaying || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % RAIL_CINEMA_SCENES.length);
    }, SCENE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, prefersReducedMotion]);

  // Preload hero scenes quietly after mount for smooth transitions
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') return;
    RAIL_CINEMA_SCENES.forEach((scene) => {
      const img = new Image();
      img.src = scene.src;
    });
  }, []);

  const activeScene = RAIL_CINEMA_SCENES[sceneIdx];

  return (
    <section className="relative -mx-5 sm:-mx-8 lg:-mx-12 -mt-8 sm:-mt-10 overflow-hidden bg-[#08080a] border-b border-white/[0.08]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(68% 54% at 52% 28%, rgba(227, 194, 141, 0.10), rgba(14, 16, 22, 0.94) 62%, #08080a 100%)'
          }}
        />

        <AnimatePresence mode="sync" initial={false}>
          {!failedImages[activeScene.id] && (
            <motion.div
              key={activeScene.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.44 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.25, ease: RG_EASE_CINEMA }}
              className="absolute inset-0"
            >
              <img
                src={activeScene.src}
                alt={activeScene.alt}
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [activeScene.id]: true }))
                }
                className="w-full h-full object-cover object-center"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Measured Contrast Scrims ensuring search dock & headline own visual hierarchy */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,8,10,0.78) 0%, rgba(8,8,10,0.52) 34%, rgba(8,8,10,0.82) 72%, #08080a 100%)'
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 42%, transparent 25%, rgba(8, 8, 10, 0.78) 100%)'
          }}
        />
      </div>

      {/* Foreground Editorial Hero & Command Dock */}
      <div className="relative z-10 max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 pt-10 sm:pt-14 pb-10 sm:pb-12">
        {children}

        {/* Subtle Bottom Reel Scene Controls & Photo Credit */}
        <div className="mt-7 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs text-[#f5f3ef]/58">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {RAIL_CINEMA_SCENES.map((scene, i) => {
              const active = i === sceneIdx;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => setSceneIdx(i)}
                  className={`relative pb-1.5 text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            <span className="hidden md:inline text-xs font-mono text-[#f5f3ef]/48">
              {activeScene.corridor} · {activeScene.credit}
            </span>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause background scenes' : 'Play background scenes'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.12] hover:border-[#e3c28d]/45 text-xs font-mono text-[#f5f3ef]/78 hover:text-[#f5f3ef] transition-colors whitespace-nowrap cursor-pointer"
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
