import { defineConfig } from 'vitest/config'
import { PORTS } from './scripts/ports.ts'

export default defineConfig({
  define: {
    'import.meta.env.VITE_RPC_PORT': JSON.stringify(String(PORTS.RPC_PORT)),
    'import.meta.env.VITE_RELAY_PORT': JSON.stringify(String(PORTS.RELAY_PORT)),
  },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
})
