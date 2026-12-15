import React, { useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';

/* Hiregram-calibrated deceleration & settle curves */
export const RG_EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const RG_EASE_SHEET: [number, number, number, number] = [0.32, 0.72, 0, 1];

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
