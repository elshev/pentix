import path from 'node:path'
import { fileURLToPath } from 'node:url'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root: currentDirectory,
  plugins: [react()],
  // The server sends no CORS header, so the dev page reaches the API at its own
  // origin through this proxy. A production build uses one origin as well.
  server: {
    proxy: {
      '/v1': 'http://127.0.0.1:3100',
    },
  },
  resolve: {
    alias: {
      '#pentix/core': path.resolve(
        currentDirectory,
        '../../packages/pentix-core/src/index.ts',
      ),
    },
  },
})
