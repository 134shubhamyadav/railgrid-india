import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const DialogPortal: React.FC<DialogPrimitive.DialogPortalProps> = (props) => (
  <DialogPrimitive.Portal {...props} />
);

export const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn('fixed inset-0 z-50 bg-black/75 backdrop-blur-xs', className)}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    side?: 'right' | 'bottom';
  }
>(({ side = 'right', className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed z-50 bg-[#0e0f13] text-[#f5f3ef] border-white/[0.14] shadow-2xl flex flex-col focus:outline-none',
        side === 'right'
          ? 'inset-y-0 right-0 w-80 max-w-full border-l'
          : 'inset-x-0 bottom-0 max-h-[88vh] rounded-t-2xl border-t',
        className
      )}
      {...props}
    >
      {children}
    </DialogPrimitive.Content>
  </DialogPortal>
));
SheetContent.displayName = 'SheetContent';

export const SheetHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn('px-5 py-4 border-b border-white/[0.10] flex items-center justify-between gap-3 shrink-0', className)}
    {...props}
  >
    <div className="min-w-0 flex-1">{children}</div>
    <DialogPrimitive.Close
      aria-label="Close panel"
      className="p-2 rounded-full bg-white/[0.06] border border-white/[0.12] text-[#f5f3ef]/75 hover:text-white hover:bg-white/[0.12] transition-colors shrink-0 cursor-pointer"
    >
      <X className="w-4 h-4" />
    </DialogPrimitive.Close>
  </div>
);

export const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('font-serif text-lg font-normal text-[#f5f3ef]', className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-xs text-[#f5f3ef]/62', className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export const SheetTitle = DialogTitle;
export const SheetDescription = DialogDescription;
