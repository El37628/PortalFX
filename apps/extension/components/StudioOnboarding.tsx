import { useState } from 'react';
import { Badge, Button, Card } from '@portalfx/ui';

export interface StudioOnboardingProps {
  dismissed: boolean;
  onDismiss(): void;
  onJumpTo(sectionId: string): void;
  onTryPreview(): void;
}

const STEPS = [
  {
    num: '1',
    short: 'Pick & preview',
    title: '1. Choose a transition & see it live',
    body: 'Pick any of the 6 styles below — Black Hole, Dimensional Rift, Reality Shatter, Cyber Glitch, Ember Burn, or Liquid Mercury. Click the button here to watch it animate on a safe sample page.',
    tip: 'Whenever you move a slider later, the preview updates automatically so you always see what changed.',
  },
  {
    num: '2',
    short: 'How it plays',
    title: '2. Choose manual or automatic browsing',
    body: 'By default, PortalFX plays only when you click the toolbar icon or press Ctrl+Shift+Y (Cmd+Shift+Y on Mac). Want transitions on link clicks and page changes automatically? Turn on "Work on all websites" under Browsing.',
    tip: 'Press Esc anytime to cancel a transition instantly. Restricted pages and private forms are always skipped.',
  },
  {
    num: '3',
    short: 'Make it yours',
    title: '3. Shuffle, pin favorite sites, stay private',
    body: 'Turn on Shuffle to rotate effects automatically, pin a favorite style to specific websites, or disable PortalFX on sites you want untouched. Everything runs 100% locally on your device — zero servers, zero tracking.',
    tip: 'You can reopen this quick tour anytime from the top bar.',
  },
] as const;

export function StudioOnboarding({
  dismissed,
  onDismiss,
  onJumpTo,
  onTryPreview,
}: StudioOnboardingProps) {
  const [stepIndex, setStepIndex] = useState(0);
  if (dismissed) return null;

  const step = STEPS[stepIndex] ?? STEPS[0];

  return (
    <Card
      aria-labelledby="studio-onboarding-title"
      className="border-primary/35 bg-[linear-gradient(135deg,rgba(139,218,199,0.1),rgba(14,21,34,0.95)_60%)] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="default">Quick tour</Badge>
            <h2
              id="studio-onboarding-title"
              className="text-base font-semibold tracking-[-0.015em]"
            >
              Get started in three local steps
            </h2>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            New to PortalFX? Walk through these 3 short steps to see how transitions work, try a
            live preview, and choose how they trigger while you browse.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onDismiss}>
          Dismiss guide
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Quick tour steps">
        {STEPS.map((item, idx) => {
          const active = idx === stepIndex;
          return (
            <button
              key={item.num}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStepIndex(idx)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-primary/70 bg-primary/15 text-foreground'
                  : 'border-border/75 bg-background/40 text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="font-mono text-[11px] text-primary">0{item.num}</span>
              <span>{item.short}</span>
            </button>
          );
        })}
      </div>

      <div className="pfx-inset-well mt-3.5 rounded-xl border border-border/80 p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <h3 className="text-sm font-semibold text-foreground">{step.title}</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">{step.body}</p>
            <p className="text-[11px] text-primary/90">{step.tip}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {stepIndex === 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onTryPreview();
                  onJumpTo('studio-preview-section');
                }}
              >
                Try live preview
              </Button>
            )}
            {stepIndex === 1 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onJumpTo('studio-settings-section')}
              >
                Go to browsing settings
              </Button>
            )}
            {stepIndex > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                Back
              </Button>
            )}
            {stepIndex < STEPS.length - 1 ? (
              <Button
                type="button"
                size="sm"
                variant={stepIndex === 0 ? 'outline' : 'default'}
                onClick={() => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))}
              >
                Next step
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={onDismiss}>
                Done — start customizing
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
