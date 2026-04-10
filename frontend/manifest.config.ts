import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

export default defineManifest({
  manifest_version: 3,
  name: 'SiteLens5',
  version: pkg.version,
  description: 'Analyze the current site and surface landing, product, and FAQ pages.',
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
  permissions: ['activeTab', 'scripting', 'storage'],
  host_permissions: ['http://localhost:5000/*'],
  background: {
    service_worker: 'src/background.ts',
    type: 'module' as const,
  },
})
