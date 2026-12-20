import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

export const ROOT = join(here, '..')

/** Reads scripts/ports.env, the single source of truth for every port. */
export function readPorts(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const line of readFileSync(join(here, 'ports.env'), 'utf8').split('\n')) {
    const m = /^([A-Z_]+)=(\d+)\s*$/.exec(line)
    if (m?.[1] && m[2]) out[m[1]] = Number(m[2])
  }
  return out
}

export const PORTS = readPorts() as Record<string, number> & { RPC_PORT: number; RELAY_PORT: number; MOCK_RPC_PORT: number; VITE_PORT: number; PREVIEW_PORT: number; FAUCET_PORT: number }
export const RPC_URL = `http://127.0.0.1:${PORTS.RPC_PORT}`
export const RELAY_URL = `http://127.0.0.1:${PORTS.RELAY_PORT}`
export const MOCK_RPC_URL = `http://127.0.0.1:${PORTS.MOCK_RPC_PORT}`
export const APP_URL = `http://127.0.0.1:${PORTS.VITE_PORT}`
export const PREVIEW_URL = `http://127.0.0.1:${PORTS.PREVIEW_PORT}`
