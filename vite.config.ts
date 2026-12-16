import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import generouted from '@generouted/react-router/plugin'
import checker from 'vite-plugin-checker'
import { prerender } from './prerender.ts'

export default defineConfig({
  plugins: [
    react(),
    generouted(),
    prerender(),
    checker({
      eslint: {
        lintCommand: 'eslint .',
        useFlatConfig: true,
      },
    }),
  ],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@frontend': fileURLToPath(new URL('./frontend', import.meta.url)),
      '@backend': fileURLToPath(new URL('./backend', import.meta.url)),
    },
  },
  optimizeDeps: {
    entries: ['./index.html', './src/pages/**/*.tsx', './frontend/pages/**/*.tsx'],
  },
})
