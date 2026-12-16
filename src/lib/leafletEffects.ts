import type L from 'leaflet';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly animates an SVG polyline stroke draw-in along its corridor path.
 * Falls back cleanly on Canvas renderers or when reduced motion is enabled.
 */
export function animatePolylineDraw(polyline: L.Polyline, durationMs = 780): void {
  if (prefersReducedMotion()) return;
  const el = (polyline as unknown as { _path?: SVGPathElement })._path;
  if (!el || typeof el.getTotalLength !== 'function') return;
  try {
    const length = el.getTotalLength();
    if (!Number.isFinite(length) || length <= 0) return;
    el.style.transition = 'none';
    el.style.strokeDasharray = `${length} ${length}`;
    el.style.strokeDashoffset = `${length}`;
    // Force reflow before starting transition
    void el.getBoundingClientRect();
    el.style.transition = `stroke-dashoffset ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    el.style.strokeDashoffset = '0';
  } catch {
    // Safe fallback if element is detached
  }
}

/**
 * Fits Leaflet map bounds with clean camera motion (respecting prefers-reduced-motion).
 */
export function fitBoundsSmooth(
  map: L.Map,
  bounds: L.LatLngBounds,
  options: { padding?: [number, number]; maxZoom?: number; forceInstant?: boolean } = {}
): void {
  if (!bounds.isValid()) return;
  const padding = options.padding ?? [44, 44];
  const maxZoom = options.maxZoom ?? 11;
  map.invalidateSize({ animate: false });
  if (options.forceInstant || prefersReducedMotion()) {
    map.fitBounds(bounds, { padding, maxZoom, animate: false });
    return;
  }
  map.flyToBounds(bounds, {
    padding,
    maxZoom,
    duration: 0.65,
    easeLinearity: 0.25
  });
}
