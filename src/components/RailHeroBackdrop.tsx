import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FloatingAmbientGlyphs, RG_EASE_CINEMA } from './MotionPrimitives';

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
    id: 'vb-sleeper-jul2026',
    label: '01 VB Sleeper (Jul ’26)',
    corridor: 'Vande Bharat Sleeper Express · July 2026',
    credit: 'Photo: Sameer2905 (CC BY-SA 4.0 · Jul 2026)',
    src: '/images/rail/vande_bharat_sleeper_jul2026.jpg',
    alt: 'Vande Bharat Sleeper Express front profile photographed in July 2026'
  },
  {
    id: 'vb-sleeper-jun2026',
    label: '02 SMVT Yard (Jun ’26)',
    corridor: 'Vande Bharat Sleeper Rake · SMVT Bengaluru',
    credit: 'Photo: Sameer2905 (CC BY-SA 4.0 · Jun 2026)',
    src: '/images/rail/vande_bharat_sleeper_jun2026.jpg',
    alt: 'Vande Bharat Sleeper Express rake at SMVT Bengaluru yard in June 2026'
  },
  {
    id: 'rajdhani-apr2026',
    label: '03 Rajdhani (Apr ’26)',
    corridor: 'Bengaluru Rajdhani Express · April 2026',
    credit: 'Photo: Sid Sharma5911 (CC BY 4.0 · Apr 2026)',
    src: '/images/rail/bangalore_rajdhani_apr2026.jpg',
    alt: 'Bengaluru Rajdhani Express photographed in April 2026'
  },
  {
    id: 'svdk-vb-apr2026',
    label: '04 Katra VB (Apr ’26)',
    corridor: 'NDLS – SMVD Katra Vande Bharat · April 2026',
    credit: 'Photo: Sid Sharma5911 (CC BY 4.0 · Apr 2026)',
    src: '/images/rail/svdk_vande_bharat_apr2026.jpg',
    alt: 'New Delhi to SMVD Katra Vande Bharat Express photographed in April 2026'
  }
];

const SCENE_DURATION_MS = 8400;

interface RailHeroBackdropProps {
  children: React.ReactNode;
}

/**
 * Airy light hero backdrop featuring verified 2026 Wikimedia Commons
 * Indian Railways photography with multi-corner color-harmony ambient glows.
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

  useEffect(() => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') return;
    RAIL_CINEMA_SCENES.forEach((scene) => {
      const img = new Image();
      img.src = scene.src;
    });
  }, []);

  const activeScene = RAIL_CINEMA_SCENES[sceneIdx];

  return (
    <section className="relative w-screen left-1/2 -translate-x-1/2 -mt-6 sm:-mt-10 min-h-[calc(100vh-4rem)] flex flex-col justify-center overflow-hidden bg-[#f4f6fb] border-b border-slate-200/80">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(50% 44% at 50% 60%, rgba(255, 214, 0, 0.14), transparent 72%), radial-gradient(46% 38% at 10% 14%, rgba(0, 212, 255, 0.14), transparent 68%), radial-gradient(44% 38% at 90% 16%, rgba(142, 36, 170, 0.08), transparent 68%), #f4f6fb'
          }}
        />

        <AnimatePresence mode="sync" initial={false}>
          {!failedImages[activeScene.id] && (
            <motion.div
              key={activeScene.id}
              initial={{ opacity: 0, scale: 1.04, filter: 'blur(14px)' }}
              animate={{ opacity: 0.28, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.99, filter: 'blur(8px)' }}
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

        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(244,246,251,0.68) 0%, rgba(244,246,251,0.34) 45%, rgba(244,246,251,0.88) 90%, #f4f6fb 100%)'
          }}
        />

        <FloatingAmbientGlyphs />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-8 py-12 sm:py-16">
        {children}
      </div>
    </section>
  );
};
