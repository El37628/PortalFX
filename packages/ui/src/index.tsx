import type { ComponentProps } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values));
}

// Locally owned shadcn/ui-style primitives tuned for optical dark studio craft.
const buttonVariants = cva(
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.96] disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:bg-primary/90',
        outline:
          'border border-border bg-card/90 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:border-[#344763] hover:bg-muted/80',
        ghost: 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
      },
      size: {
        default: '',
        sm: 'min-h-8 rounded-lg px-3 text-xs',
      },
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
    <section
      className={cn('pfx-panel-surface rounded-2xl border border-border/90 bg-card p-5', className)}
      {...props}
    />
  );
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'min-h-10 w-full rounded-[10px] border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground/80 transition-[border-color,background-color] duration-150 hover:border-[#344763] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-45',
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
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        variant === 'default'
          ? 'border-primary/40 bg-primary/14 text-primary'
          : 'border-border/90 bg-muted/40 text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5 font-semibold tracking-[-0.02em] text-foreground">
      <svg
        aria-hidden="true"
        viewBox="0 0 28 28"
        className="size-7 shrink-0 text-primary"
        fill="none"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="8"
          stroke="currentColor"
          strokeOpacity="0.4"
          strokeWidth="1.25"
        />
        <circle cx="14" cy="14" r="6.75" stroke="currentColor" strokeWidth="1.75" />
        <ellipse
          cx="14"
          cy="14"
          rx="10.25"
          ry="3.75"
          transform="rotate(-24 14 14)"
          stroke="currentColor"
          strokeOpacity="0.65"
          strokeWidth="1.25"
        />
        <circle cx="14" cy="14" r="2.2" fill="currentColor" />
      </svg>
      <span>PortalFX</span>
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
        viewBox="0 0 192 104"
        preserveAspectRatio="xMidYMid slice"
        className={cn(
          'h-22 w-full rounded-xl border border-white/10 bg-[#060910] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
          className,
        )}
      >
        <defs>
          <radialGradient id="pfx-bh-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#04060b" />
            <stop offset="34%" stopColor="#060910" />
            <stop offset="56%" stopColor="#8bdac7" stopOpacity="0.72" />
            <stop offset="76%" stopColor="#38bdf8" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#060910" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="pfx-bh-disk" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.2" />
            <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#8bdac7" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <rect width="192" height="104" fill="#060910" />
        <g fill="#cbd5e1" fillOpacity="0.35">
          <circle cx="28" cy="22" r="0.9" />
          <circle cx="48" cy="78" r="0.7" />
          <circle cx="152" cy="26" r="1" />
          <circle cx="164" cy="76" r="0.8" />
          <circle cx="136" cy="18" r="0.7" />
        </g>
        <circle cx="96" cy="52" r="44" fill="url(#pfx-bh-glow)" />
        <ellipse
          cx="96"
          cy="52"
          rx="68"
          ry="18"
          fill="none"
          stroke="url(#pfx-bh-disk)"
          strokeWidth="2.2"
          transform="rotate(-14 96 52)"
        />
        <ellipse
          cx="96"
          cy="52"
          rx="52"
          ry="12"
          fill="none"
          stroke="#e2f7f2"
          strokeOpacity="0.55"
          strokeWidth="1"
          transform="rotate(-14 96 52)"
        />
        <circle
          cx="96"
          cy="52"
          r="16"
          fill="#03050a"
          stroke="#d9f9f0"
          strokeOpacity="0.7"
          strokeWidth="1.25"
        />
      </svg>
    );
  }
  if (effectId === 'dimensional-rift') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 192 104"
        preserveAspectRatio="xMidYMid slice"
        className={cn(
          'h-22 w-full rounded-xl border border-white/10 bg-[#070b14] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
          className,
        )}
      >
        <defs>
          <linearGradient id="pfx-rift-edge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="52%" stopColor="#8bdac7" />
            <stop offset="100%" stopColor="#f0f9ff" />
          </linearGradient>
        </defs>
        <rect width="192" height="104" fill="#070b14" />
        <path d="M18 14 L88 46 L60 92 L18 92 Z" fill="#111b2c" stroke="#1e2d45" strokeWidth="1" />
        <path
          d="M174 12 L104 54 L132 92 L174 92 Z"
          fill="#132033"
          stroke="#1e2d45"
          strokeWidth="1"
        />
        <path
          d="M72 8 L96 36 L82 54 L112 72 L124 96"
          fill="none"
          stroke="#8bdac7"
          strokeOpacity="0.22"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M72 8 L96 36 L82 54 L112 72 L124 96"
          fill="none"
          stroke="url(#pfx-rift-edge)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M80 10 L102 36 L89 54 L118 72 L129 94"
          fill="none"
          stroke="#e2e8f0"
          strokeOpacity="0.65"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 192 104"
      preserveAspectRatio="xMidYMid slice"
      className={cn(
        'h-22 w-full rounded-xl border border-white/10 bg-[#070b13] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
        className,
      )}
    >
      <rect width="192" height="104" fill="#070b13" />
      <g strokeWidth="1.15">
        <polygon points="24,18 78,24 58,60" fill="#131f33" stroke="#8bdac7" strokeOpacity="0.65" />
        <polygon
          points="84,14 144,20 116,49 78,42"
          fill="#18273e"
          stroke="#bae6fd"
          strokeOpacity="0.7"
        />
        <polygon
          points="56,64 106,54 134,88 72,90"
          fill="#101b2c"
          stroke="#e2e8f0"
          strokeOpacity="0.5"
        />
        <polygon
          points="122,52 164,34 156,84"
          fill="#16243a"
          stroke="#8bdac7"
          strokeOpacity="0.6"
        />
        <polygon
          points="28,68 54,66 64,90 26,88"
          fill="#0d1624"
          stroke="#38bdf8"
          strokeOpacity="0.45"
        />
      </g>
      <circle cx="96" cy="50" r="14" fill="#8bdac7" fillOpacity="0.12" />
      <circle cx="96" cy="50" r="4" fill="#8bdac7" />
    </svg>
  );
}
