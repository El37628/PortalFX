import { effects, type EffectId } from '@portalfx/contracts';
import { Badge, Card, EffectThumbnail, cn } from '@portalfx/ui';

export interface StudioEffectGalleryProps {
  selectedEffect: EffectId;
  disabled?: boolean;
  onSelect(effectId: EffectId): void;
}

export function StudioEffectGallery({
  selectedEffect,
  disabled,
  onSelect,
}: StudioEffectGalleryProps) {
  return (
    <Card aria-labelledby="studio-gallery-heading" className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="studio-gallery-heading" className="text-lg font-semibold tracking-[-0.015em]">
            Effect gallery
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Cards render static vector artwork. WebGL loads only when you launch the live preview.
          </p>
        </div>
        <Badge variant="outline">{effects.length} effects</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {effects.map((effect) => {
          const active = selectedEffect === effect.id;
          return (
            <button
              key={effect.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onSelect(effect.id)}
              className={cn(
                'group relative flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                active
                  ? 'border-primary/70 bg-primary/10 shadow-[inset_0_1px_0_rgba(139,218,199,0.22)]'
                  : 'border-border/80 bg-background/45 hover:border-[#344763] hover:bg-muted/45',
              )}
            >
              <EffectThumbnail effectId={effect.id} className="h-[64px]" />
              <div className="min-w-0 space-y-1">
                <div className="flex min-w-0 items-center justify-between gap-1.5">
                  <h3 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                    {effect.name}
                  </h3>
                  {active && (
                    <Badge variant="default" className="shrink-0">
                      Active
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {effect.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
