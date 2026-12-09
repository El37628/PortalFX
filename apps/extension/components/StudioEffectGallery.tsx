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
    <section aria-labelledby="studio-gallery-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="studio-gallery-heading" className="text-lg font-semibold tracking-tight">
            Effect gallery
          </h2>
          <p className="text-xs text-muted-foreground">
            Cards render static vector thumbnails. WebGL loads only when you launch the live
            preview.
          </p>
        </div>
        <Badge variant="outline">3 bundled GPU effects</Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {effects.map((effect) => {
          const active = selectedEffect === effect.id;
          return (
            <button
              key={effect.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onSelect(effect.id)}
              className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
            >
              <Card
                className={cn(
                  'flex h-full flex-col gap-3 p-4 transition-colors',
                  active
                    ? 'border-primary bg-primary/10 shadow-sm'
                    : 'hover:border-border/90 hover:bg-card/85',
                )}
              >
                <EffectThumbnail effectId={effect.id} />
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">{effect.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {effect.description}
                    </p>
                  </div>
                  {active && <Badge variant="default">Active</Badge>}
                </div>
              </Card>
            </button>
          );
        })}
      </div>
    </section>
  );
}
