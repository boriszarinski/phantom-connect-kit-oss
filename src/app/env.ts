const e = import.meta.env as Record<string, string | undefined>

export const APP_NAME = e.VITE_APP_NAME || 'Wallet Lab'
export const DEMO_MINT = e.VITE_DEMO_MINT || ''
/** Demo and e2e only: an RPC that answers getGenesisHash with the devnet hash, for the guard refusal. */
export const MOCK_RPC_URL = e.VITE_MOCK_RPC_URL || ''
export const RELAY_URL = e.VITE_RELAY_URL || `http://127.0.0.1:${e.VITE_RELAY_PORT ?? '28877'}`
export const DEMO_DECIMALS = 6
export const DEMO_SYMBOL = 'DEMO'
