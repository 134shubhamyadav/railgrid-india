import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform
} from 'motion/react';

/* Hiregram & Framer calibrated deceleration & settle curves */
export const RG_EASE_SETTLE: [number, number, number, number] = [0.4, 0, 0.1, 1];
export const RG_EASE_SHEET: [number, number, number, number] = [0.35, 0, 0, 1];
export const RG_EASE_CINEMA: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const RG_SPRING_LENS = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 34,
  mass: 0.78
};

export const RG_SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 30,
  mass: 0.68
};

export const RG_SPRING_TILT = {
  stiffness: 260,
  damping: 26,
  mass: 0.6
};

interface SpotlightSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

/**
 * Interactive obsidian glass surface that tracks pointer light refraction
 * across its top specular rim (--hg-light-x / --hg-light-y).
 */
export const SpotlightSurface: React.FC<SpotlightSurfaceProps> = ({
  children,
  className = '',
  onMouseMove,
  ...rest
}) => {
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        e.currentTarget.style.setProperty('--hg-light-x', `${x.toFixed(1)}%`);
        e.currentTarget.style.setProperty('--hg-light-y', `${y.toFixed(1)}%`);
      }
      onMouseMove?.(e);
    },
    [onMouseMove]
  );

  return (
    <div
      onMouseMove={handleMouseMove}
      className={`hg-glass-flat ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

interface TiltDeckCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  href?: string;
  maxTilt?: number;
}

/**
 * Framer-style 3D perspective card that smoothly tilts toward the pointer
 * while shifting top-rim glass spotlight coordinates.
 */
export const TiltDeckCard: React.FC<TiltDeckCardProps> = ({
  children,
  className = '',
  onClick,
  href,
  maxTilt = 6.5
}) => {
  const ref = useRef<HTMLElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [maxTilt, -maxTilt]), RG_SPRING_TILT);
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-maxTilt, maxTilt]), RG_SPRING_TILT);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
    el.style.setProperty('--hg-light-x', `${((nx + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--hg-light-y', `${((ny + 0.5) * 100).toFixed(1)}%`);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  if (href) {
    return (
      <motion.a
        ref={ref as React.RefObject<HTMLAnchorElement>}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        whileTap={{ scale: 0.985 }}
        className={`hg-deck-card ${className}`}
      >
        {children}
      </motion.a>
    );
  }

  return (
    <motion.button
      ref={ref as React.RefObject<HTMLButtonElement>}
      type="button"
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
      whileTap={{ scale: 0.985 }}
      className={`hg-deck-card ${className}`}
    >
      {children}
    </motion.button>
  );
};

interface MaskedHeadlineWord {
  text: string;
  italic?: boolean;
}

interface MaskedEditorialHeadlineProps {
  words: MaskedHeadlineWord[];
  className?: string;
}

/**
 * Framer kinetic masked editorial word-by-word upward slide reveal.
 */
export const MaskedEditorialHeadline: React.FC<MaskedEditorialHeadlineProps> = ({
  words,
  className = ''
}) => (
  <h1 className={className}>
    {words.map((word, idx) => (
      <React.Fragment key={`${word.text}-${idx}`}>
        <span className="inline-block overflow-hidden align-bottom pb-[0.22em] -mb-[0.22em]">
          <motion.span
            initial={{ y: '108%', opacity: 0.05 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{
              duration: 0.72,
              delay: 0.04 + idx * 0.055,
              ease: RG_EASE_SETTLE
            }}
            className={`inline-block ${
              word.italic
                ? 'bg-gradient-to-r from-[#0049ff] via-[#0095ff] to-[#8e24aa] bg-clip-text text-transparent pr-[0.04em]'
                : ''
            }`}
          >
            {word.text}
          </motion.span>
        </span>
        {idx < words.length - 1 ? ' ' : ''}
      </React.Fragment>
    ))}
  </h1>
);

interface CountUpMetricProps {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}

/**
 * Smooth viewport-triggered Framer count-up metric using tabular numerals.
 */
export const CountUpMetric: React.FC<CountUpMetricProps> = ({
  value,
  decimals = 0,
  suffix = '',
  className = ''
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    if (!inView || !Number.isFinite(value)) return;
    const controls = animate(value * 0.72, value, {
      duration: 0.95,
      ease: RG_EASE_SETTLE,
      onUpdate: (latest) => setDisplay(latest)
    });
    return () => controls.stop();
  }, [inView, value]);

  const formatted =
    decimals > 0
      ? display.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        })
      : Math.round(display).toLocaleString();

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {formatted}
      {suffix}
    </span>
  );
};

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  delay = 0
}) => (
  <motion.div
    initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
    whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
    viewport={{ once: true, amount: 0.14 }}
    transition={{ duration: 0.65, delay, ease: RG_EASE_SETTLE }}
    className={className}
  >
    {children}
  </motion.div>
);

interface PageTransitionViewProps {
  routeKey: string;
  direction?: number;
  children: React.ReactNode;
}

/**
 * Silky Hiregram-inspired page stage transition:
 * compositor-only opacity + directional glide + micro-scale settle.
 * Finishes cleanly at identity transform so Leaflet maps stay razor-sharp.
 */
export const PageTransitionView: React.FC<PageTransitionViewProps> = ({
  routeKey,
  direction = 1,
  children
}) => {
  const enterY = direction >= 0 ? 14 : -14;
  const exitY = direction >= 0 ? -8 : 8;

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: enterY, scale: 0.992, filter: 'blur(6px)' }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        filter: 'blur(0px)',
        transition: {
          duration: 0.36,
          ease: RG_EASE_SETTLE
        }
      }}
      exit={{
        opacity: 0,
        y: exitY,
        scale: 0.995,
        filter: 'blur(4px)',
        transition: {
          duration: 0.16,
          ease: RG_EASE_SHEET
        }
      }}
    >
      {children}
    </motion.div>
  );
};

interface AnimatedBreadcrumbProps {
  label: string;
}

export const AnimatedBreadcrumb: React.FC<AnimatedBreadcrumbProps> = ({ label }) => (
  <AnimatePresence mode="wait" initial={false}>
    <motion.span
      key={label}
      initial={{ opacity: 0, x: -6 }}
      animate={{
        opacity: 1,
        x: 0,
        transition: { duration: 0.22, ease: RG_EASE_SETTLE }
      }}
      exit={{
        opacity: 0,
        x: 5,
        transition: { duration: 0.12, ease: RG_EASE_SHEET }
      }}
      className="inline-block truncate"
    >
      {label}
    </motion.span>
  </AnimatePresence>
);

interface RouteProgressBarProps {
  routeKey: string;
}

/**
 * Champagne-gold 1.5px compositor-only progress sweep along the bottom edge of the floating header.
 */
export const RouteProgressBar: React.FC<RouteProgressBarProps> = ({ routeKey }) => (
  <motion.div
    key={routeKey}
    aria-hidden="true"
    initial={{ scaleX: 0, opacity: 0.95 }}
    animate={{
      scaleX: [0, 0.76, 1],
      opacity: [0.95, 0.85, 0]
    }}
    transition={{
      duration: 0.42,
      times: [0, 0.55, 1],
      ease: RG_EASE_SETTLE
    }}
    className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] origin-left bg-gradient-to-r from-[#0049ff] via-[#00d4ff] via-[#2e7d32] to-[#ffc107]"
  />
);

interface StaggerSectionProps {
  children: React.ReactNode;
  className?: string;
}

export const StaggerSection: React.FC<StaggerSectionProps> = ({ children, className }) => (
  <motion.div
    initial="hidden"
    animate="visible"
    variants={{
      hidden: {},
      visible: {
        transition: {
          staggerChildren: 0.055
        }
      }
    }}
    className={className}
  >
    {children}
  </motion.div>
);

interface StaggerItemProps {
  children: React.ReactNode;
  className?: string;
}

export const StaggerItem: React.FC<StaggerItemProps> = ({ children, className }) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 12 },
      visible: {
        opacity: 1,
        y: 0,
        transition: {
          duration: 0.34,
          ease: RG_EASE_SETTLE
        }
      }
    }}
    className={className}
  >
    {children}
  </motion.div>
);

interface ShimmerSkeletonProps {
  className?: string;
}

export const ShimmerSkeleton: React.FC<ShimmerSkeletonProps> = ({ className = '' }) => (
  <div aria-hidden="true" className={`rg-shimmer rounded-lg ${className}`} />
);

/**
 * Lusion-inspired editorial section divider with rotating `+` registration crosshairs.
 */
export const LusionCrosshairDivider: React.FC<{ label?: string }> = ({ label }) => (
  <div aria-hidden="true" className="lusion-divider flex items-center gap-4 py-1 select-none">
    <span className="lusion-crosshair shrink-0" />
    <span className="flex-1 h-px bg-slate-200/90" />
    {label && (
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 whitespace-nowrap">
        {label}
      </span>
    )}
    {label && <span className="flex-1 h-px bg-slate-200/90" />}
    <span className="lusion-crosshair shrink-0" />
  </div>
);

export const FlowingStepConnector: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 1200 180"
    fill="none"
    preserveAspectRatio="none"
    className={`pointer-events-none w-full h-36 ${className}`}
  >
    <defs>
      <filter id="rg-node-glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <linearGradient id="rg-wave-grad-1" x1="0" y1="0" x2="1200" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0095FF" />
        <stop offset="30%" stopColor="#43A047" />
        <stop offset="60%" stopColor="#FFD600" />
        <stop offset="82%" stopColor="#FF6D00" />
        <stop offset="100%" stopColor="#8E24AA" />
      </linearGradient>
    </defs>
    <path
      d="M 0 110 C 160 30, 320 155, 480 85 C 640 15, 800 150, 960 78 C 1070 30, 1145 75, 1200 68"
      stroke="url(#rg-wave-grad-1)"
      strokeWidth="3.5"
      strokeLinecap="round"
      opacity="0.65"
    />
    <path
      d="M 0 92 C 180 148, 340 28, 520 105 C 700 175, 860 30, 1020 96 C 1110 132, 1165 88, 1200 84"
      stroke="#93C5FD"
      strokeWidth="2"
      strokeDasharray="6 8"
      opacity="0.5"
    />
    <circle cx="150" cy="79" r="6" fill="#0049FF" filter="url(#rg-node-glow)" />
    <circle cx="450" cy="96" r="6" fill="#2E7D32" filter="url(#rg-node-glow)" />
    <circle cx="750" cy="64" r="6" fill="#FFB300" filter="url(#rg-node-glow)" />
    <circle cx="1050" cy="59" r="6" fill="#8E24AA" filter="url(#rg-node-glow)" />
  </svg>
);

export const FloatingAmbientGlyphs: React.FC = () => {
  const glyphs = [
    { text: '→', left: '5%', top: '18%', size: '28px', rot: '-12deg', dur: '8s', delay: '0s', color: 'text-[#0095ff]/20' },
    { text: 'NDLS', left: '12%', top: '70%', size: '12px', rot: '8deg', dur: '9.5s', delay: '1.2s', color: 'text-[#0049ff]/20 font-mono font-bold' },
    { text: 'CSMT', left: '84%', top: '20%', size: '12px', rot: '-8deg', dur: '8.5s', delay: '0.6s', color: 'text-[#ff6d00]/22 font-mono font-bold' },
    { text: '◆', left: '92%', top: '66%', size: '22px', rot: '18deg', dur: '7.5s', delay: '1.8s', color: 'text-[#8e24aa]/20' },
    { text: 'HWH', left: '25%', top: '20%', size: '11px', rot: '-6deg', dur: '10s', delay: '0.9s', color: 'text-[#2e7d32]/22 font-mono font-bold' },
    { text: 'SBC', left: '72%', top: '74%', size: '11px', rot: '10deg', dur: '9s', delay: '2.1s', color: 'text-[#ec407a]/22 font-mono font-bold' }
  ];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      {glyphs.map((g, i) => (
        <span
          key={i}
          className={`rg-float-glyph absolute ${g.color}`}
          style={
            {
              left: g.left,
              top: g.top,
              fontSize: g.size,
              '--rg-rot': g.rot,
              '--rg-float-dur': g.dur,
              '--rg-float-delay': g.delay
            } as React.CSSProperties
          }
        >
          {g.text}
        </span>
      ))}
    </div>
  );
};
