/**
 * Optional Mobile Wallet Adapter for Android Chrome, off by default (VITE_ENABLE_MWA=1).
 *
 * wallet-adapter-react 0.15.40 already adds a built-in "Mobile Wallet Adapter" on mobile web. When
 * registerMwa() registers a wallet with that same name, the provider reuses it instead of adding a
 * second one, so enabling this does not double register. The Wallet Lab lists the detected wallet
 * names in the Path inspector so you can see that there is exactly one.
 *
 * Client side only: the package is loaded with a dynamic import, never on the server and never when off.
 */
type Env = Record<string, string | undefined>

let registered = false

export function mwaEnabled(env: Env = ((import.meta as unknown as { env?: Env }).env ?? {}) as Env): boolean {
  return env.VITE_ENABLE_MWA === '1'
}

export async function maybeRegisterMwa(appName: string, env?: Env): Promise<boolean> {
  if (registered || typeof window === 'undefined' || !mwaEnabled(env)) return false
  if (!/android/i.test(navigator.userAgent)) return false
  registered = true
  const m = await import('@solana-mobile/wallet-standard-mobile')
  m.registerMwa({
    appIdentity: { name: appName, uri: location.origin },
    authorizationCache: m.createDefaultAuthorizationCache(),
    chains: ['solana:devnet', 'solana:mainnet'],
    chainSelector: m.createDefaultChainSelector(),
    onWalletNotFound: m.createDefaultWalletNotFoundHandler(),
  })
  return true
}

export const MWA_WALLET_NAME = 'Mobile Wallet Adapter'
