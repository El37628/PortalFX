import type { ContentMessage } from './protocol';
import type { PlaybackResult } from './overlay';

export type PlayMessage = Extract<ContentMessage, { type: 'play' }>;
export interface PageController {
  render?: (request: PlayMessage, signal: AbortSignal) => Promise<PlaybackResult>;
  dispose(): void;
}
export const controllerKey = Symbol.for('portalfx.document-controller.v1');
export const rendererKey = Symbol.for('portalfx.document-renderer.v1');
export type ControllerWorld = typeof globalThis & {
  [controllerKey]?: PageController;
  [rendererKey]?: PageController['render'];
};
