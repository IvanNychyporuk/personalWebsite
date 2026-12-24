import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// No API key is injected into the browser bundle anymore.
// Gemini is called through the website's server routes (/api/chat, /api/tts).
// For local dev of this app alone, run the Next.js dev server (web/, port 3000) too.
export default defineConfig(() => {
    return {
      base: '/chatbot/',
      server: {
        port: 5173,
        host: '0.0.0.0',
        proxy: {
          '/api': 'http://localhost:3000',
        },
      },
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
