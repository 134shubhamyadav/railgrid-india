import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Check, Printer, Share2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogOverlay, DialogPortal, DialogTitle, DialogDescription } from './ui/dialog';
import { formatMinutes } from '../types/railway';

export type PrintableItineraryPayload =
  | {
      kind: 'DIRECT';
      fromCode: string;
      fromName: string;
      toCode: string;
      toName: string;
      trainNumber: string;
      trainName: string;
      trainType: string;
      departureTime: string | null;
      arrivalTime: string | null;
      dayDiff: number;
      durationMins: number | null;
      intermediateStops: number;
      operatingDays: string[];
      classes: string[];
      fareSamples: Array<{ class_code: string; estimated_total_fare: number }>;
    }
  | {
      kind: 'TRANSFER';
      fromCode: string;
      fromName: string;
      toCode: string;
      toName: string;
      transferCode: string;
      transferName: string;
      waitMins: number | null;
      totalMins: number | null;
      leg1: { train_number: string; train_name: string; departure: string | null; arrival: string | null };
      leg2: { train_number: string; train_name: string; departure: string | null; arrival: string | null };
    };

interface PrintableItineraryModalProps {
  itinerary: PrintableItineraryPayload | null;
  onClose: () => void;
}

export const PrintableItineraryModal: React.FC<PrintableItineraryModalProps> = ({
  itinerary,
  onClose
}) => {
  const [copiedUrl, setCopiedUrl] = React.useState(false);

  const shareUrl = React.useMemo(() => {
    if (!itinerary || typeof window === 'undefined') return '';
    const params = new URLSearchParams({
      view: 'planner',
      from: itinerary.fromCode,
      to: itinerary.toCode
    });
    return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  }, [itinerary]);

  const handleCopyShareLink = () => {
    if (!shareUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopiedUrl(true);
    toast.success('Copied shareable itinerary link');
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <Dialog open={Boolean(itinerary)} onOpenChange={(open) => !open && onClose()}>
      <DialogPortal>
        <DialogOverlay className="print:hidden" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto focus:outline-none print:static print:p-0 print:block"
        >
          {itinerary && (
            <div className="rg-print-sheet w-full max-w-2xl rounded-2xl bg-slate-50 border border-slate-200 p-6 sm:p-7 shadow-2xl space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="font-mono text-xs text-[#0049ff] uppercase tracking-wider">
                    RailGrid India · Printable Journey Slip
                  </div>
                  <DialogTitle className="font-serif text-2xl font-normal text-[#0f172a] mt-1">
                    {itinerary.fromCode} ({itinerary.fromName}) → {itinerary.toCode} ({itinerary.toName})
                  </DialogTitle>
                  <DialogDescription className="mt-1">
                    Generated {new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })} · Verify live seat availability on IRCTC before travel
                  </DialogDescription>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close itinerary dialog"
                  className="p-2 rounded-full bg-slate-100/80 border border-slate-200 text-slate-700 hover:text-[#0f172a] cursor-pointer print:hidden"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Itinerary Body */}
              {itinerary.kind === 'DIRECT' ? (
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-sm font-semibold text-[#0049ff] mr-2">
                          {itinerary.trainNumber}
                        </span>
                        <span className="text-base font-medium text-[#0f172a]">{itinerary.trainName}</span>
                      </div>
                      <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-slate-100/80 text-slate-800">
                        {itinerary.trainType} · Direct Service
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200/80 text-xs font-mono">
                      <div>
                        <div className="text-slate-500">Board at {itinerary.fromCode}</div>
                        <div className="text-base font-semibold text-[#0f172a] mt-0.5">
                          {itinerary.departureTime || '--'} IST
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Travel Time</div>
                        <div className="text-base font-semibold text-[#0049ff] mt-0.5">
                          {formatMinutes(itinerary.durationMins)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {itinerary.intermediateStops} intermediate halt(s)
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-slate-500">Arrive at {itinerary.toCode}</div>
                        <div className="text-base font-semibold text-[#0f172a] mt-0.5">
                          {itinerary.arrivalTime || '--'} IST
                          {itinerary.dayDiff > 0 ? ` (+${itinerary.dayDiff}d)` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                      <span>
                        Runs:{' '}
                        <span className="font-mono text-[#0f172a]">
                          {itinerary.operatingDays.length === 7
                            ? 'Daily (Mon–Sun)'
                            : itinerary.operatingDays.join(', ') || 'Check schedule'}
                        </span>
                      </span>
                      {itinerary.classes.length > 0 && (
                        <span>
                          Classes: <span className="font-mono text-[#0f172a]">{itinerary.classes.join(', ')}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {itinerary.fareSamples.length > 0 && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                      <div className="text-xs font-medium text-slate-800">
                        Modeled IRCA Fare Estimates (Non-IRCTC Reference)
                      </div>
                      <div className="flex flex-wrap gap-3 font-mono text-xs">
                        {itinerary.fareSamples.map((f) => (
                          <div
                            key={f.class_code}
                            className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80"
                          >
                            <span className="text-slate-600 mr-1.5">{f.class_code}</span>
                            <span className="font-semibold text-[#0f172a]">
                              ~₹{f.estimated_total_fare.toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono text-[#0049ff]">
                      <span>LEG 1 · {itinerary.fromCode} → {itinerary.transferCode}</span>
                      <span>Total Journey: {formatMinutes(itinerary.totalMins)}</span>
                    </div>
                    <div className="text-sm font-medium text-[#0f172a]">
                      <span className="font-mono text-[#0049ff] mr-2">{itinerary.leg1.train_number}</span>
                      {itinerary.leg1.train_name}
                    </div>
                    <div className="font-mono text-xs text-slate-700">
                      Departs {itinerary.fromCode}: {itinerary.leg1.departure || '--'} IST → Arrives{' '}
                      {itinerary.transferCode}: {itinerary.leg1.arrival || '--'} IST
                    </div>
                  </div>

                  <div className="px-4 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs font-mono text-[#0049ff]">
                    Interchange layover at {itinerary.transferCode} ({itinerary.transferName}):{' '}
                    {formatMinutes(itinerary.waitMins)}
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                    <div className="text-xs font-mono text-[#0049ff]">
                      LEG 2 · {itinerary.transferCode} → {itinerary.toCode}
                    </div>
                    <div className="text-sm font-medium text-[#0f172a]">
                      <span className="font-mono text-[#0049ff] mr-2">{itinerary.leg2.train_number}</span>
                      {itinerary.leg2.train_name}
                    </div>
                    <div className="font-mono text-xs text-slate-700">
                      Departs {itinerary.transferCode}: {itinerary.leg2.departure || '--'} IST → Arrives{' '}
                      {itinerary.toCode}: {itinerary.leg2.arrival || '--'} IST
                    </div>
                  </div>
                </div>
              )}

              {/* Share URL Preview */}
              {shareUrl && (
                <div className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 truncate">
                  {shareUrl}
                </div>
              )}

              {/* Modal Actions (hidden in print) */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 print:hidden">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-slate-100/80 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-[#0f172a] transition-colors cursor-pointer"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5 text-[#0049ff]" />}
                  <span>{copiedUrl ? 'Link Copied' : 'Copy Share Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="hg-paper-cta inline-flex items-center gap-1.5 h-9 px-5 rounded-full text-xs font-medium cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
};
