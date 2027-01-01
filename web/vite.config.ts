import { defineConfig } from 'vite'

// Keep Three's geometry and rendering modules cacheable across app changes.
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'geometry'
          if (id.includes('/node_modules/three/')) return 'renderer'
        }
      }
    }
  }
})
