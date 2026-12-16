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
export const RG_EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const RG_EASE_SHEET: [number, number, number, number] = [0.32, 0.72, 0, 1];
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
        <span className="inline-block overflow-hidden align-bottom pb-[0.06em] -mb-[0.06em]">
          <motion.span
            initial={{ y: '108%', opacity: 0.05 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{
              duration: 0.72,
              delay: 0.04 + idx * 0.055,
              ease: RG_EASE_SETTLE
            }}
            className={`inline-block ${word.italic ? 'italic text-[#e3c28d] pr-[0.05em]' : ''}`}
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
    initial={{ opacity: 0, y: 18 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.14 }}
    transition={{ duration: 0.52, delay, ease: RG_EASE_SETTLE }}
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
      initial={{ opacity: 0, y: enterY, scale: 0.992 }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        transition: {
          duration: 0.28,
          ease: RG_EASE_SETTLE
        }
      }}
      exit={{
        opacity: 0,
        y: exitY,
        scale: 0.995,
        transition: {
          duration: 0.15,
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
    className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] origin-left bg-gradient-to-r from-[#e3c28d]/30 via-[#e3c28d] to-[#f5f3ef]"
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
