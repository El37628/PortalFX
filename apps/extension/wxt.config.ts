import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  imports: false,
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'PortalFX — Cinematic page effects',
    version_name: '0.1.3-beta.1',
    description:
      'Local cinematic page effects. Explicit playback, approved arrivals, and experimental opt-in left-click transitions.',
    minimum_chrome_version: '120',
    permissions: ['activeTab', 'scripting', 'storage', 'contextMenus'],
    optional_host_permissions: ['http://*/*', 'https://*/*', '<all_urls>'],
    incognito: 'not_allowed',
    icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
    action: {
      default_title: 'PortalFX: play on this page (Escape cancels)',
      default_icon: { 16: 'icons/16.png', 32: 'icons/32.png' },
    },
    commands: {
      _execute_action: {
        description: 'Open PortalFX controls',
      },
      'play-current-page': {
        suggested_key: { default: 'Ctrl+Shift+Y' },
        description: 'Play PortalFX on this page',
      },
    },
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'self';" },
  },
});
