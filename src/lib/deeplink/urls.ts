import { PHANTOM_UL_BASE } from '../../shared/phantom'

/** Clusters Phantom understands. localnet is not one of them: the UI maps it to devnet. */
export type PhantomCluster = 'devnet' | 'mainnet-beta' | 'testnet'

/** encodeURIComponent on every value (never '+' for a space), parameters in the order given. */
function query(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')
}

export const CALLBACK_PATH = '/phantom-callback'

export function phantomClusterFor(cluster: 'localnet' | PhantomCluster): PhantomCluster {
  return cluster === 'localnet' ? 'devnet' : cluster
}

export function callbackUrl(origin: string, step?: 'signed'): string {
  return `${origin}${CALLBACK_PATH}${step ? `?step=${step}` : ''}`
}

export interface ConnectUrlInput {
  appUrl: string
  /** base58 x25519 public key */
  dappPublicKey: string
  redirectLink: string
  cluster: PhantomCluster
  base?: string
}

/** ${base}/v1/connect?app_url&dapp_encryption_public_key&redirect_link&cluster, each value URI encoded. */
export function buildConnectUrl({ appUrl, dappPublicKey, redirectLink, cluster, base = PHANTOM_UL_BASE }: ConnectUrlInput): string {
  return `${base}/v1/connect?${query({
    app_url: appUrl,
    dapp_encryption_public_key: dappPublicKey,
    redirect_link: redirectLink,
    cluster,
  })}`
}

export interface SignTransactionUrlInput {
  dappPublicKey: string
  /** base58 */
  nonce: string
  redirectLink: string
  /** base58, from encryptPayload({transaction, session}) */
  payload: string
  base?: string
}

/**
 * ${base}/v1/signTransaction. This kit never uses the deprecated signAndSendTransaction deeplink:
 * Phantom would send to its own RPC, and it cannot be pointed at a custom one.
 */
export function buildSignTransactionUrl({ dappPublicKey, nonce, redirectLink, payload, base = PHANTOM_UL_BASE }: SignTransactionUrlInput): string {
  return `${base}/v1/signTransaction?${query({
    dapp_encryption_public_key: dappPublicKey,
    nonce,
    redirect_link: redirectLink,
    payload,
  })}`
}
