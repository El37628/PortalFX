import type { ComponentProps } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values));
}

// Locally owned shadcn/ui-style primitives, adapted from its MIT Radix recipe.
const buttonVariants = cva(
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/85',
        outline: 'border border-border bg-card text-foreground hover:bg-muted',
        ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
      },
      size: { default: '', sm: 'min-h-9 px-3 text-xs' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);
export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button';
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section className={cn('rounded-xl border border-border bg-card p-5', className)} {...props} />
  );
}
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-45',
        className,
      )}
      {...props}
    />
  );
}
export function Badge({
  className,
  variant = 'outline',
  ...props
}: ComponentProps<'span'> & { variant?: 'default' | 'outline' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest',
        variant === 'default'
          ? 'border-primary/45 bg-primary/15 text-primary'
          : 'border-border text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
export function Brand() {
  return (
    <span className="inline-flex items-center gap-3 font-semibold tracking-tight">
      <span
        aria-hidden="true"
        className="flex size-8 items-center justify-center rounded-full border-2 border-primary text-primary"
      >
        ↗
      </span>
      PortalFX
    </span>
  );
}

export interface EffectThumbnailProps {
  effectId: 'black-hole' | 'dimensional-rift' | 'reality-shatter' | string;
  className?: string;
}

/** Static vector artwork for gallery and popup cards so WebGL only loads on active Studio preview. */
export function EffectThumbnail({ effectId, className }: EffectThumbnailProps) {
  if (effectId === 'black-hole') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 96"
        className={cn('h-20 w-full rounded-lg border border-border/70 bg-[#080c14]', className)}
      >
        <defs>
          <radialGradient id="pfx-bh-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#04060a" />
            <stop offset="38%" stopColor="#080c14" />
            <stop offset="62%" stopColor="#8bdac7" stopOpacity="0.85" />
            <stop offset="82%" stopColor="#3b82f6" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#080c14" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="160" height="96" fill="#080c14" />
        <ellipse
          cx="80"
          cy="48"
          rx="54"
          ry="20"
          fill="none"
          stroke="#8bdac7"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          transform="rotate(-14 80 48)"
        />
        <circle cx="80" cy="48" r="36" fill="url(#pfx-bh-glow)" />
        <circle
          cx="80"
          cy="48"
          r="14"
          fill="#030509"
          stroke="#d8f5ee"
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
      </svg>
    );
  }
  if (effectId === 'dimensional-rift') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 160 96"
        className={cn('h-20 w-full rounded-lg border border-border/70 bg-[#090e18]', className)}
      >
        <defs>
          <linearGradient id="pfx-rift-edge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="50%" stopColor="#f472b6" />
            <stop offset="100%" stopColor="#8bdac7" />
          </linearGradient>
        </defs>
        <rect width="160" height="96" fill="#090e18" />
        <path d="M18 14 L74 44 L52 84 L18 84 Z" fill="#131d2f" opacity="0.7" />
        <path d="M142 12 L86 52 L110 86 L142 86 Z" fill="#172338" opacity="0.7" />
        <path
          d="M54 10 L76 34 L66 52 L92 68 L104 88"
          fill="none"
          stroke="url(#pfx-rift-edge)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M60 10 L82 34 L72 52 L98 68 L110 88"
          fill="none"
          stroke="#e2e8f0"
          strokeOpacity="0.55"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 96"
      className={cn('h-20 w-full rounded-lg border border-border/70 bg-[#090d16]', className)}
    >
      <rect width="160" height="96" fill="#090d16" />
      <polygon
        points="24,18 68,26 52,58"
        fill="#1d2c44"
        stroke="#8bdac7"
        strokeOpacity="0.7"
        strokeWidth="1.2"
      />
      <polygon
        points="74,14 128,22 104,48 68,42"
        fill="#253653"
        stroke="#93c5fd"
        strokeOpacity="0.75"
        strokeWidth="1.2"
      />
      <polygon
        points="48,62 94,52 118,82 64,84"
        fill="#182438"
        stroke="#f8fafc"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
      <polygon
        points="108,52 142,38 136,78"
        fill="#1f314a"
        stroke="#8bdac7"
        strokeOpacity="0.6"
        strokeWidth="1.1"
      />
      <circle cx="80" cy="48" r="5" fill="#8bdac7" opacity="0.85" />
    </svg>
  );
}
