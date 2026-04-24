import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

// NOTE: Paste the public key (DER, base64) of your packed extension below to
// pin the extension ID across dev and prod. Without a stable ID, the
// chromiumapp.org redirect URI registered in Google Cloud Console won't match.
// Steps to generate are documented in the plan file under "拡張機能 ID 固定手順".
const EXTENSION_KEY = ''

export default defineManifest({
  manifest_version: 3,
  name: 'SiteLens5',
  version: pkg.version,
  description: 'Analyze the current site and surface landing, product, and FAQ pages.',
  ...(EXTENSION_KEY ? { key: EXTENSION_KEY } : {}),
  action: {
    default_popup: 'index.html',
    default_title: 'SiteLens',
    default_icon: {
      '128': 'public/icon-128.png',
    },
  },
  icons: {
    '128': 'public/icon-128.png',
  },
  // `identity` is required for chrome.identity.launchWebAuthFlow. Google's
  // auth endpoints do NOT need to appear in host_permissions because the
  // browser drives the web auth flow in a managed window.
  permissions: ['activeTab', 'scripting', 'storage', 'identity'],
  host_permissions: ['http://localhost:5000/*'],
  background: {
    service_worker: 'src/background.ts',
    type: 'module' as const,
  },
})
