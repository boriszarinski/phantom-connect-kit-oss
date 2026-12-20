import {
  BaseSignerWalletAdapter,
  WalletConnectionError,
  WalletNotConnectedError,
  WalletReadyState,
  WalletSendTransactionError,
  WalletSignTransactionError,
  type SupportedTransactionVersions,
  type WalletName,
} from '@solana/wallet-adapter-base'
import { Keypair, PublicKey, Transaction, VersionedTransaction, type Connection } from '@solana/web3.js'
import nacl from 'tweetnacl'
import { assertClusterMatches } from './cluster'

/**
 * Dev-only wallet for a local validator. The keypair is generated per tab and kept in sessionStorage.
 * It signs only (signTransaction, signAllTransactions, signMessage). sendTransaction is not
 * implemented on purpose: the page submits signed bytes itself (see tx.ts signThenSend).
 *
 * Never register this adapter outside localnet: use createBurnerIfAllowed(), which asks the genesis guard.
 */
export const BURNER_WALLET_NAME = 'Demo Wallet' as WalletName<'Demo Wallet'>
export const BURNER_STORAGE_KEY = 'pck-demo-wallet-v1'

const ICON =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#121110"/><path d="M18 40V24l14-8 14 8v16l-14 8z" fill="none" stroke="#9AA5FF" stroke-width="3"/><circle cx="32" cy="32" r="5" fill="#9AA5FF"/></svg>',
  )

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface BurnerOptions {
  /** Defaults to window.sessionStorage. Tests pass an in-memory store. */
  storage?: KeyValueStorage
  keypair?: Keypair
}

function defaultStorage(): KeyValueStorage | undefined {
  try {
    return typeof sessionStorage === 'undefined' ? undefined : sessionStorage
  } catch {
    return undefined
  }
}

export class BurnerWalletAdapter extends BaseSignerWalletAdapter<'Demo Wallet'> {
  name = BURNER_WALLET_NAME
  url = 'https://github.com/solana-labs/wallet-adapter'
  icon = ICON
  readyState: WalletReadyState = WalletReadyState.Loadable
  supportedTransactionVersions: SupportedTransactionVersions = new Set(['legacy', 0])

  private _keypair: Keypair
  private _publicKey: PublicKey | null = null
  private _connecting = false

  constructor(options: BurnerOptions = {}) {
    super()
    this._keypair = options.keypair ?? BurnerWalletAdapter.loadOrCreate(options.storage ?? defaultStorage())
  }

  private static loadOrCreate(storage: KeyValueStorage | undefined): Keypair {
    const stored = storage?.getItem(BURNER_STORAGE_KEY)
    if (stored) {
      try {
        return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(stored) as number[]))
      } catch {
        storage?.removeItem(BURNER_STORAGE_KEY)
      }
    }
    const kp = Keypair.generate()
    storage?.setItem(BURNER_STORAGE_KEY, JSON.stringify(Array.from(kp.secretKey)))
    return kp
  }

  get publicKey(): PublicKey | null {
    return this._publicKey
  }

  get connecting(): boolean {
    return this._connecting
  }

  /** The address is known before connect, so the page can fund it first. */
  get address(): string {
    return this._keypair.publicKey.toBase58()
  }

  async connect(): Promise<void> {
    if (this.connected || this._connecting) return
    this._connecting = true
    try {
      // Yield once so listeners attached in the same React commit see the connect event.
      await Promise.resolve()
      this._publicKey = this._keypair.publicKey
      this.emit('connect', this._publicKey)
    } catch (e) {
      const err = new WalletConnectionError((e as Error).message, e)
      this.emit('error', err)
      throw err
    } finally {
      this._connecting = false
    }
  }

  async disconnect(): Promise<void> {
    if (this._publicKey) {
      this._publicKey = null
      this.emit('disconnect')
    }
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(transaction: T): Promise<T> {
    if (!this._publicKey) throw new WalletNotConnectedError()
    try {
      if ('version' in transaction) transaction.sign([this._keypair])
      else transaction.partialSign(this._keypair)
      return transaction
    } catch (e) {
      throw new WalletSignTransactionError((e as Error).message, e)
    }
  }

  async signAllTransactions<T extends Transaction | VersionedTransaction>(transactions: T[]): Promise<T[]> {
    const out: T[] = []
    for (const tx of transactions) out.push(await this.signTransaction(tx))
    return out
  }

  async signMessage(message: Uint8Array): Promise<Uint8Array> {
    if (!this._publicKey) throw new WalletNotConnectedError()
    return nacl.sign.detached(message, this._keypair.secretKey)
  }

  /** Sign-only by design. The wallet never talks to an RPC. */
  async sendTransaction(): Promise<string> {
    throw new WalletSendTransactionError('The Demo Wallet is sign-only. Use signTransaction and submit the raw bytes (see signThenSend).')
  }
}

type Env = Record<string, string | undefined>

export function burnerEnabled(env: Env = ((import.meta as unknown as { env?: Env }).env ?? {}) as Env): boolean {
  return env.VITE_ENABLE_BURNER === '1'
}

export interface BurnerGate {
  adapter: BurnerWalletAdapter | null
  /** Why the adapter was not created, for the diagnostics line. */
  reason?: string
}

/**
 * Returns the Demo Wallet only when VITE_ENABLE_BURNER=1 AND the genesis guard says this RPC is a
 * local validator. Otherwise returns null and a reason. It refuses on devnet, testnet and mainnet.
 */
export async function createBurnerIfAllowed(
  connection: Connection,
  options: BurnerOptions & { env?: Env } = {},
): Promise<BurnerGate> {
  if (!burnerEnabled(options.env)) return { adapter: null, reason: 'VITE_ENABLE_BURNER is not 1.' }
  const guard = await assertClusterMatches(connection, 'localnet')
  if (!guard.ok) return { adapter: null, reason: guard.reason ?? 'The genesis guard did not say localnet.' }
  return { adapter: new BurnerWalletAdapter(options) }
}
