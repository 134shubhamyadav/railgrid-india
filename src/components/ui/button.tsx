import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-full text-sm font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        paper: 'hg-paper-cta',
        glass: 'hg-glass-cta',
        accent: 'bg-[#0049ff] text-white hover:bg-[#325bff] shadow-sm',
        outline:
          'bg-white text-[#0f172a] border border-slate-200 hover:border-blue-200 hover:text-[#0049ff] rounded-lg',
        ghost: 'text-slate-700 hover:text-[#0f172a] hover:bg-slate-100/80 rounded-lg'
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4 text-xs sm:text-sm',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-9 w-9 p-0 rounded-lg'
      }
    },
    defaultVariants: {
      variant: 'outline',
      size: 'md'
    }
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = 'Button';
