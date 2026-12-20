import type { Connection } from '@solana/web3.js'
import { Keypair } from '@solana/web3.js'

export class MemoryStorage {
  private m = new Map<string, string>()
  getItem(k: string): string | null {
    return this.m.get(k) ?? null
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v)
  }
  removeItem(k: string): void {
    this.m.delete(k)
  }
  dump(): string {
    return [...this.m.values()].join('\n')
  }
}

export interface MockConnectionOptions {
  genesis?: string
  endpoint?: string
  failGenesis?: boolean
}

/** A connection double: enough of Connection for the guard and signThenSend. */
export function mockConnection(opts: MockConnectionOptions = {}) {
  const sent: Uint8Array[] = []
  const blockhash = Keypair.generate().publicKey.toBase58()
  const conn = {
    rpcEndpoint: opts.endpoint ?? 'http://127.0.0.1:28899',
    getGenesisHash: async () => {
      if (opts.failGenesis) throw new Error('connect ECONNREFUSED')
      return opts.genesis ?? 'LocalGenesisHashThatIsNotPublic1111111111111111'
    },
    getLatestBlockhash: async () => ({ blockhash, lastValidBlockHeight: 1000 }),
    sendRawTransaction: async (raw: Uint8Array | Buffer) => {
      sent.push(Uint8Array.from(raw))
      return 'SigSimulated1111111111111111111111111111111111111111111111111111111111111111'
    },
    confirmTransaction: async () => ({ context: { slot: 1 }, value: { err: null } }),
  }
  return { connection: conn as unknown as Connection, sent, blockhash }
}
