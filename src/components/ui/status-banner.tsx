import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { cn } from '../../lib/utils';

export type BannerTone = 'warning' | 'info' | 'danger' | 'success' | 'neutral';

interface StatusBannerProps {
  tone?: BannerTone;
  variant?: BannerTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
  actions?: React.ReactNode;
}

const TONE_MAP: Record<
  BannerTone,
  { wrap: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  warning: {
    wrap: 'bg-[#e3c28d]/[0.09] border-[#e3c28d]/30 text-[#f5f3ef]',
    iconColor: 'text-[#e3c28d]',
    Icon: AlertTriangle
  },
  info: {
    wrap: 'bg-[#0e0f13] border-white/[0.14] text-[#f5f3ef]/90',
    iconColor: 'text-[#e3c28d]',
    Icon: Info
  },
  danger: {
    wrap: 'bg-[#f08a6b]/[0.10] border-[#f08a6b]/35 text-[#f5f3ef]',
    iconColor: 'text-[#f08a6b]',
    Icon: ShieldAlert
  },
  success: {
    wrap: 'bg-emerald-500/[0.09] border-emerald-400/30 text-[#f5f3ef]',
    iconColor: 'text-emerald-400',
    Icon: CheckCircle2
  },
  neutral: {
    wrap: 'bg-[#111217] border-white/[0.10] text-[#f5f3ef]/80',
    iconColor: 'text-[#f5f3ef]/60',
    Icon: Info
  }
};

export const StatusBanner: React.FC<StatusBannerProps> = ({
  tone,
  variant,
  title,
  children,
  className,
  actions
}) => {
  const resolvedTone = tone ?? variant ?? 'info';
  const cfg = TONE_MAP[resolvedTone];
  const Icon = cfg.Icon;
  return (
    <div
      role={resolvedTone === 'danger' ? 'alert' : 'note'}
      className={cn(
        'rounded-xl border px-4 py-3 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3',
        cfg.wrap,
        className
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={cn('w-4 h-4 mt-0.5 shrink-0', cfg.iconColor)} />
        <div className="min-w-0 leading-relaxed space-y-0.5">
          {title && <div className="font-semibold text-[#f5f3ef]">{title}</div>}
          <div className="text-[#f5f3ef]/78 text-xs leading-relaxed">{children}</div>
        </div>
      </div>
      {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
    </div>
  );
};
