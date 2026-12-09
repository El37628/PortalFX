import { Badge, Button, Card } from '@portalfx/ui';

export interface StudioOnboardingProps {
  dismissed: boolean;
  onDismiss(): void;
  onJumpTo(sectionId: string): void;
}

export function StudioOnboarding({ dismissed, onDismiss, onJumpTo }: StudioOnboardingProps) {
  if (dismissed) return null;

  return (
    <Card aria-labelledby="studio-onboarding-title" className="border-primary/35 bg-primary/8 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge variant="default">Quick start</Badge>
            <h2 id="studio-onboarding-title" className="text-base font-semibold tracking-tight">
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

      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        <li className="rounded-lg border border-border/80 bg-background/60 p-3 text-xs">
          <span className="font-semibold text-foreground">1. Pick &amp; preview an effect</span>
          <p className="mt-1 text-muted-foreground">
            Choose Black Hole, Dimensional Rift, or Reality Shatter, then start live WebGL preview
            on synthetic artwork.
          </p>
          <button
            type="button"
            onClick={() => onJumpTo('studio-preview-section')}
            className="mt-2 font-medium text-primary underline underline-offset-2"
          >
            Go to preview
          </button>
        </li>
        <li className="rounded-lg border border-border/80 bg-background/60 p-3 text-xs">
          <span className="font-semibold text-foreground">2. Approve optional arrival sites</span>
          <p className="mt-1 text-muted-foreground">
            Leave origins empty for toolbar-only playback, or grant exact-origin Chrome access for
            cross-page arrival effects.
          </p>
          <button
            type="button"
            onClick={() => onJumpTo('studio-permissions-section')}
            className="mt-2 font-medium text-primary underline underline-offset-2"
          >
            Review site permissions
          </button>
        </li>
        <li className="rounded-lg border border-border/80 bg-background/60 p-3 text-xs">
          <span className="font-semibold text-foreground">3. Trigger intentionally</span>
          <p className="mt-1 text-muted-foreground">
            Open a supported web page and click Play in the toolbar popup, press Ctrl+Shift+Y
            (Command on macOS), or use the link context menu. Explicit playback can process one
            visible page image locally in memory. Turn off Use page pixels in settings to use
            procedural rendering instead.
          </p>
        </li>
      </ol>
    </Card>
  );
}
