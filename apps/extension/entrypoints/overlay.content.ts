import { defineContentScript } from 'wxt/utils/define-content-script';
import { controllerKey, type ControllerWorld } from '../browser/controller';
import { playOverlay } from '../browser/overlay';

// Heavy rendering is injected only after the lightweight guard and capture checks.
export default defineContentScript({
  registration: 'runtime',
  main() {
    const controller = (globalThis as ControllerWorld)[controllerKey];
    if (controller && !controller.render) controller.render = playOverlay;
  },
});
