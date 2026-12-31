import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

// Web: hosted at https://ctrlaltdelete1244.github.io/graphite/ (hash routing), the default base below.
// (The old copy at greywolf1244.github.io/oxide-play/graphite/ builds with BASE=/oxide-play/graphite/ and shows a "moved" banner.)
// Android app: `npm run build:app` builds with BASE=./ into dist-app/, which Capacitor bundles into the APK.
// BASE can be overridden; './' also works under any subpath.
export default defineConfig({
  base: process.env.BASE || '/graphite/',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { chunkSizeWarningLimit: 2000, outDir: process.env.OUT_DIR || 'dist' },
})
