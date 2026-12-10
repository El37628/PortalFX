import { Badge, Button, Card } from '@portalfx/ui';

export interface StudioOnboardingProps {
  dismissed: boolean;
  onDismiss(): void;
  onJumpTo(sectionId: string): void;
}

export function StudioOnboarding({ dismissed, onDismiss, onJumpTo }: StudioOnboardingProps) {
  if (dismissed) return null;

  return (
    <Card
      aria-labelledby="studio-onboarding-title"
      className="border-primary/30 bg-[linear-gradient(135deg,rgba(139,218,199,0.08),rgba(14,21,34,0.94)_58%)] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="default">Quick start</Badge>
            <h2
              id="studio-onboarding-title"
              className="text-base font-semibold tracking-[-0.015em]"
            >
              Get started in three local steps
            </h2>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            PortalFX runs completely on this device. No external servers, no telemetry, and no broad
            site access on install.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onDismiss}>
          Dismiss guide
        </Button>
      </div>

      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        <li className="pfx-inset-well flex flex-col justify-between rounded-xl border border-border/80 p-3.5 text-xs">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">1. Pick &amp; preview an effect</span>
              <span className="font-mono text-[11px] tabular-nums text-primary/80">01</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Choose Black Hole, Dimensional Rift, or Reality Shatter, then start live WebGL preview
              on synthetic artwork.
            </p>
          </div>
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onJumpTo('studio-preview-section')}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Go to preview
            </button>
          </div>
        </li>

        <li className="pfx-inset-well flex flex-col justify-between rounded-xl border border-border/80 p-3.5 text-xs">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">
                2. Approve optional arrival sites
              </span>
              <span className="font-mono text-[11px] tabular-nums text-primary/80">02</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Leave origins empty for toolbar-only playback, or grant exact-origin Chrome access for
              cross-page arrival effects.
            </p>
          </div>
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onJumpTo('studio-permissions-section')}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Review site permissions
            </button>
          </div>
        </li>

        <li className="pfx-inset-well flex flex-col justify-between rounded-xl border border-border/80 p-3.5 text-xs">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">3. Trigger intentionally</span>
              <span className="font-mono text-[11px] tabular-nums text-primary/80">03</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Open a supported web page and click Play on this page in the toolbar popup, press
              Ctrl+Shift+Y (Command on macOS), or enable optional left-click &amp; URL-path
              transitions. Explicit playback can process one visible page image locally in memory.
              Turn off Use page pixels in settings to use procedural rendering instead.
            </p>
          </div>
        </li>
      </ol>
    </Card>
  );
}
