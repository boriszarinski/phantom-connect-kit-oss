import { Buffer } from 'buffer'

// @solana/spl-token and web3.js expect a global Buffer in the browser. This module is imported
// first in main.tsx so the global exists before any Solana module evaluates.
;(globalThis as { Buffer?: typeof Buffer }).Buffer ??= Buffer
