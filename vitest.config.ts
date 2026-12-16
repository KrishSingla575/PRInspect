import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom'],
    alias: {
      react: fileURLToPath(new URL('./node_modules/react', import.meta.url)),
      'react-dom': fileURLToPath(new URL('./node_modules/react-dom', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@frontend': fileURLToPath(new URL('./frontend', import.meta.url)),
    },
  },
  test: {
    include: ['prerender.test.ts', 'src/**/*.{test,spec}.{ts,tsx}', 'backend/src/**/*.{test,spec}.{ts,tsx}', 'frontend/**/*.{test,spec}.{ts,tsx}'],
    environment: 'node',
  },
})
