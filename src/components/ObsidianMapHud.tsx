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
  <div className="absolute top-3 right-3 z-[500] flex flex-col gap-1 bg-slate-50 backdrop-blur-md border border-slate-200 rounded-xl p-1 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.85)]">
    <button
      type="button"
      onClick={onZoomIn}
      aria-label="Zoom in"
      title="Zoom in (+)"
      className="p-2 text-slate-800 hover:text-[#0f172a] hover:bg-slate-100/80 rounded-lg transition-colors cursor-pointer"
    >
      <ZoomIn className="w-4 h-4" />
    </button>
    <button
      type="button"
      onClick={onZoomOut}
      aria-label="Zoom out"
      title="Zoom out (-)"
      className="p-2 text-slate-800 hover:text-[#0f172a] hover:bg-slate-100/80 rounded-lg transition-colors cursor-pointer"
    >
      <ZoomOut className="w-4 h-4" />
    </button>
    <div className="border-t border-slate-200 my-0.5" />
    <button
      type="button"
      onClick={onReset}
      aria-label={resetLabel}
      title={resetLabel}
      className="p-2 text-slate-800 hover:text-[#0049ff] hover:bg-slate-100/80 rounded-lg transition-colors cursor-pointer"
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
        className="p-2 text-[#0049ff] hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-35 cursor-pointer"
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
          ? 'bg-[#0049ff] border-[#0049ff] text-white'
          : 'bg-[#0049ff] border-[#f3f0e8] text-white'
        : 'bg-slate-50 backdrop-blur-md border-slate-200 text-slate-700 hover:text-[#0f172a] hover:bg-slate-100/80'
    }`}
  >
    {children}
  </button>
);
