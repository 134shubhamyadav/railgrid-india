import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { RG_EASE_CINEMA, RG_SPRING_LENS } from './MotionPrimitives';

export interface RailCinemaScene {
  id: string;
  label: string;
  corridor: string;
  src: string;
  alt: string;
}

export const RAIL_CINEMA_SCENES: RailCinemaScene[] = [
  {
    id: 'vandebharat-dusk',
    label: '01 Konkan Dusk',
    corridor: 'Vande Bharat · Western Ghats',
    src: '/src/assets/images/rail_hero_vandebharat_dusk_1797395349440.jpg',
    alt: 'Vande Bharat Express curving along monsoon coastal rails at dusk'
  },
  {
    id: 'csmt-night',
    label: '02 CSMT Trails',
    corridor: 'Mumbai CSMT · Golden Express',
    src: '/src/assets/images/rail_hero_csmt_night_1797395348962.jpg',
    alt: 'Mumbai Chhatrapati Shivaji Terminus illuminated at night with train light trails'
  },
  {
    id: 'viaduct-mist',
    label: '03 Gorge Viaduct',
    corridor: 'Konkan Railway · Stone Arch Bridge',
    src: '/src/assets/images/rail_hero_viaduct_mist_1797395350240.jpg',
    alt: 'Express passenger train crossing a misty arch viaduct at twilight'
  },
  {
    id: 'sleeper-ribbon',
    label: '04 Night Ribbon',
    corridor: 'Deccan Overnight Corridor',
    src: '/src/assets/images/rail_hero_sleeper_ribbon_1797395350590.jpg',
    alt: 'Illuminated overnight express coaches curving through twilight countryside'
  }
];

const SCENE_DURATION_MS = 8400;

interface HiggsfieldRailBackdropProps {
  children: React.ReactNode;
}

/**
 * Calm four-scene Indian Railways cinematic backdrop designed to keep
 * foreground typography and the journey search command dock prominent.
 */
export const HiggsfieldRailBackdrop: React.FC<HiggsfieldRailBackdropProps> = ({ children }) => {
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

  // Preload all hero scenes quietly after mount so transitions are zero-flash
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') return;
    RAIL_CINEMA_SCENES.forEach((scene) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = scene.src;
    });
  }, []);

  const activeScene = RAIL_CINEMA_SCENES[sceneIdx];

  return (
    <section className="relative -mx-5 sm:-mx-8 lg:-mx-12 -mt-8 sm:-mt-10 overflow-hidden bg-[#08080a] border-b border-white/[0.08]">
      {/* Four-scene crossfading backdrop without distracting particle sparks or scroll zoom */}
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
                referrerPolicy="no-referrer"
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

        {/* Subtle Bottom Reel Scene Controls */}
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
            <span className="hidden sm:inline text-xs font-mono text-[#f5f3ef]/48">
              {activeScene.corridor}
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
