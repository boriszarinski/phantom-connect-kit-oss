import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { PORTS } from './scripts/ports.ts'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // Ports come from scripts/ports.env, the same file the shell scripts source.
    'import.meta.env.VITE_RPC_PORT': JSON.stringify(String(PORTS.RPC_PORT)),
    'import.meta.env.VITE_RELAY_PORT': JSON.stringify(String(PORTS.RELAY_PORT)),
  },
  server: {
    host: '127.0.0.1',
    port: PORTS.VITE_PORT,
    strictPort: true,
    // A tunnel such as cloudflared serves the app under its own hostname (see docs/REAL_PHONE.md).
    allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.loca.lt'],
  },
  preview: {
    host: '127.0.0.1',
    port: PORTS.PREVIEW_PORT,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.loca.lt'],
  },
  // appType 'spa' (the default) already serves index.html for /phantom-callback in dev and preview.
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
})
