import React, { useEffect, useRef } from 'react';

/**
 * Lightweight Lusion-inspired fluid cursor ribbon drawn on a pointer-events-none canvas.
 * Automatically disabled on touch devices and when prefers-reduced-motion is active.
 */
export const LusionCursorTrail: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isTouch || reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const points: Array<{ x: number; y: number; life: number }> = [];
    let rafId = 0;

    const handleMove = (e: MouseEvent) => {
      points.push({ x: e.clientX, y: e.clientY, life: 1 });
      if (points.length > 26) points.shift();
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      for (let i = points.length - 1; i >= 0; i--) {
        points[i].life -= 0.045;
        if (points[i].life <= 0) points.splice(i, 1);
      }

      if (points.length > 1) {
        for (let i = 1; i < points.length; i++) {
          const p0 = points[i - 1];
          const p1 = points[i];
          const alpha = Math.max(0, p1.life * 0.22);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle =
            i % 2 === 0
              ? `rgba(0, 73, 255, ${alpha.toFixed(3)})`
              : `rgba(0, 149, 255, ${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(1, p1.life * 7);
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMove, { passive: true });
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMove);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 hidden lg:block"
    />
  );
};
