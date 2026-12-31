import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Install RailGrid India for offline access"
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#e3c28d]/12 border border-[#e3c28d]/35 text-xs font-medium text-[#e3c28d] hover:bg-[#e3c28d]/22 transition-colors whitespace-nowrap cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/[0.06] border border-white/[0.12] text-xs font-medium text-[#f5f3ef]/80 hover:text-[#f5f3ef] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#e3c28d]" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#131419] border border-white/[0.14] p-6 shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-normal text-[#f5f3ef]">
                  Install RailGrid India on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1 text-[#f5f3ef]/60 hover:text-[#f5f3ef] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-[#f5f3ef]/72 leading-relaxed">
                1. Tap the <strong>Share</strong> button in your Safari toolbar.
                <br />
                2. Scroll down and choose <strong>Add to Home Screen</strong> for fast offline access.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-full hg-paper-cta text-sm font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full bg-[#131419] border border-[#e3c28d]/45 px-3.5 py-2 text-xs font-mono text-[#e3c28d] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Serving cached timetables &amp; bookmarks</span>
    </div>
  );
};
