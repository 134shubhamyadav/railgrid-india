import React from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Crosshair } from 'lucide-react';

interface ObsidianMapZoomHudProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  resetLabel?: string;
  onCenterTarget?: () => void;
  centerLabel?: string;
  centerDisabled?: boolean;
}

/**
 * Unified dark obsidian map zoom, reset, and target-center HUD for all Leaflet viewports.
 */
export const ObsidianMapZoomHud: React.FC<ObsidianMapZoomHudProps> = ({
  onZoomIn,
  onZoomOut,
  onReset,
  resetLabel = 'Reset view',
  onCenterTarget,
  centerLabel = 'Center on active train',
  centerDisabled = false
}) => (
  <div className="absolute top-3 right-3 z-[500] flex flex-col gap-1 bg-[#111217]/92 backdrop-blur-md border border-white/14 rounded-xl p-1 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.85)]">
    <button
      type="button"
      onClick={onZoomIn}
      aria-label="Zoom in"
      title="Zoom in (+)"
      className="p-2 text-[#f5f3ef]/80 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors cursor-pointer"
    >
      <ZoomIn className="w-4 h-4" />
    </button>
    <button
      type="button"
      onClick={onZoomOut}
      aria-label="Zoom out"
      title="Zoom out (-)"
      className="p-2 text-[#f5f3ef]/80 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors cursor-pointer"
    >
      <ZoomOut className="w-4 h-4" />
    </button>
    <div className="border-t border-white/[0.10] my-0.5" />
    <button
      type="button"
      onClick={onReset}
      aria-label={resetLabel}
      title={resetLabel}
      className="p-2 text-[#f5f3ef]/80 hover:text-[#e3c28d] hover:bg-white/[0.08] rounded-lg transition-colors cursor-pointer"
    >
      <RotateCcw className="w-4 h-4" />
    </button>
    {onCenterTarget && (
      <button
        type="button"
        disabled={centerDisabled}
        onClick={onCenterTarget}
        aria-label={centerLabel}
        title={centerLabel}
        className="p-2 text-[#e3c28d] hover:bg-[#e3c28d]/15 rounded-lg transition-colors disabled:opacity-35 cursor-pointer"
      >
        <Crosshair className="w-4 h-4" />
      </button>
    )}
  </div>
);

interface ObsidianMapLayerButtonProps {
  active?: boolean;
  accent?: boolean;
  disabled?: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}

export const ObsidianMapLayerButton: React.FC<ObsidianMapLayerButtonProps> = ({
  active = false,
  accent = false,
  disabled = false,
  onClick,
  title,
  children
}) => (
  <button
    type="button"
    disabled={disabled}
    aria-pressed={active}
    onClick={onClick}
    title={title}
    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer ${
      active
        ? accent
          ? 'bg-[#e3c28d] border-[#e3c28d] text-[#17161a]'
          : 'bg-[#f3f0e8] border-[#f3f0e8] text-[#17161a]'
        : 'bg-[#111217]/92 backdrop-blur-md border-white/14 text-[#f5f3ef]/78 hover:text-[#f5f3ef] hover:bg-white/[0.06]'
    }`}
  >
    {children}
  </button>
);
