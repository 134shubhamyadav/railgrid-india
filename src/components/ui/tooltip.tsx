import React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { Info } from 'lucide-react';
import { cn } from '../../lib/utils';

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export const TooltipContent = React.forwardRef<
  React.ComponentRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        'z-50 max-w-xs rounded-lg bg-[#131419] border border-white/[0.16] px-3 py-2 text-xs text-[#f5f3ef]/90 shadow-xl leading-relaxed',
        className
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export const MethodologyHint: React.FC<{
  label: string;
  detail?: string;
  content?: string;
  className?: string;
}> = ({ label, detail, content, className }) => {
  const copy = detail ?? content ?? label;
  return (
    <TooltipProvider delayDuration={160}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className={cn(
              'inline-flex items-center justify-center w-5 h-5 rounded-full text-[#f5f3ef]/55 hover:text-[#e3c28d] hover:bg-white/[0.06] transition-colors cursor-help',
              className
            )}
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{copy}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
