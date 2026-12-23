import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-sky-500 text-slate-950 hover:bg-sky-400 shadow-sm shadow-sky-500/30',
        secondary:
          'bg-slate-800/80 text-slate-100 border border-slate-700 hover:bg-slate-700/80 hover:border-sky-500/40',
        outline:
          'border border-sky-500/30 bg-transparent text-sky-200 hover:bg-sky-500/10 hover:border-sky-400/60',
        ghost: 'text-slate-300 hover:bg-slate-800/70 hover:text-white',
        warning:
          'bg-amber-400/90 text-slate-950 hover:bg-amber-300 shadow-sm shadow-amber-400/20',
        destructive:
          'bg-rose-500/90 text-white hover:bg-rose-500 shadow-sm shadow-rose-500/25',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-10 rounded-lg px-5',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';
