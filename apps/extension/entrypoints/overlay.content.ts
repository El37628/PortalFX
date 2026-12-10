import { defineContentScript } from 'wxt/utils/define-content-script';
import { controllerKey, rendererKey, type ControllerWorld } from '../browser/controller';
import { playOverlay } from '../browser/overlay';

// Heavy rendering is injected only after the lightweight guard and capture checks.
export default defineContentScript({
  registration: 'runtime',
  main() {
    const world = globalThis as ControllerWorld;
    if (!world[rendererKey]) world[rendererKey] = playOverlay;
    const controller = world[controllerKey];
    if (controller && !controller.render) controller.render = world[rendererKey];
  },
});
