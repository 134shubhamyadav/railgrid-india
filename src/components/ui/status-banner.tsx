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
    wrap: 'bg-blue-50 border-blue-200 text-[#0f172a]',
    iconColor: 'text-[#0049ff]',
    Icon: AlertTriangle
  },
  info: {
    wrap: 'bg-[#f8fafc] border-slate-200 text-slate-900',
    iconColor: 'text-[#0049ff]',
    Icon: Info
  },
  danger: {
    wrap: 'bg-red-50 border-red-200 text-[#0f172a]',
    iconColor: 'text-red-600',
    Icon: ShieldAlert
  },
  success: {
    wrap: 'bg-emerald-50 border-emerald-200 text-[#0f172a]',
    iconColor: 'text-emerald-400',
    Icon: CheckCircle2
  },
  neutral: {
    wrap: 'bg-slate-50 border-slate-200 text-slate-800',
    iconColor: 'text-slate-600',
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
          {title && <div className="font-semibold text-[#0f172a]">{title}</div>}
          <div className="text-slate-700 text-xs leading-relaxed">{children}</div>
        </div>
      </div>
      {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
    </div>
  );
};
