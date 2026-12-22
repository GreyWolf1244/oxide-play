import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Hosted at https://greywolf1244.github.io/oxide-play/graphite/ (hash routing).
// BASE can be overridden; './' also works under any subpath.
export default defineConfig({
  base: process.env.BASE || '/oxide-play/graphite/',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2000 },
})
