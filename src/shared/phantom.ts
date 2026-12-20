/**
 * Phantom detection and the decision tree.
 *
 *  1. Injected provider (desktop extension, or Phantom's in-app browser on a phone): wallet-adapter connect.
 *  2. Mobile UA and no provider: "Open in Phantom", a real anchor to phantomBrowseUrl().
 *  3. Mobile UA, user stays in the external browser: the encrypted v1/connect deeplink (src/lib/deeplink).
 *  4. Optional, VITE_ENABLE_MWA=1: Mobile Wallet Adapter on Android Chrome.
 *  5. Localnet only, VITE_ENABLE_BURNER=1: the Demo Wallet (BurnerWalletAdapter).
 */

type Env = Record<string, string | undefined>
const viteEnv = (): Env => ((import.meta as unknown as { env?: Env }).env ?? {}) as Env

/** Phantom's universal link base. Phantom docs now use phantom.com, so tests accept both hosts. */
export const PHANTOM_UL_BASE: string = viteEnv().VITE_PHANTOM_UL_BASE || 'https://phantom.app/ul'

const MOBILE_UA = /android|iphone|ipad/i

export function isMobile(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return MOBILE_UA.test(ua)
}

interface PhantomWindow {
  phantom?: { solana?: { isPhantom?: boolean } }
}

export function hasInjectedPhantom(win: PhantomWindow | undefined = typeof window === 'undefined' ? undefined : (window as PhantomWindow)): boolean {
  return Boolean(win?.phantom?.solana?.isPhantom)
}

export function needsOpenInPhantom(ua?: string, win?: PhantomWindow): boolean {
  return isMobile(ua) && !hasInjectedPhantom(win)
}

/**
 * Link that opens `href` inside Phantom's in-app browser, where Phantom injects its provider.
 * Phantom says this must be a link the user clicks (an anchor), not an address typed or pasted.
 */
export function phantomBrowseUrl(
  href: string = location.href,
  origin: string = location.origin,
  base: string = PHANTOM_UL_BASE,
): string {
  return `${base}/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(origin)}`
}

export type EnvironmentKind = 'desktop-injected' | 'desktop-none' | 'android-none' | 'ios-none' | 'in-app-browser'
export type UaClass = 'android' | 'ios' | 'desktop'
export type PathChoice = 'injected' | 'open-in-phantom' | 'deeplink' | 'mwa' | 'demo-wallet' | 'none'

export interface Diagnostics {
  kind: EnvironmentKind
  uaClass: UaClass
  secureContext: boolean
  injected: boolean
  /** Why Phantom cannot inject here, when that is the case. */
  injectionNote?: string
}

export function uaClassOf(ua: string): UaClass {
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad/i.test(ua)) return 'ios'
  return 'desktop'
}

export interface DiagnosticsInput {
  ua?: string
  win?: PhantomWindow
  secureContext?: boolean
  inIframe?: boolean
  protocol?: string
  hostname?: string
}

/** Phantom injects only on https, localhost and 127.0.0.1, never on plain http LAN addresses or in iframes. */
export function getDiagnostics(input: DiagnosticsInput = {}): Diagnostics {
  const ua = input.ua ?? (typeof navigator === 'undefined' ? '' : navigator.userAgent)
  const injected = hasInjectedPhantom(input.win)
  const uaClass = uaClassOf(ua)
  const secureContext = input.secureContext ?? (typeof window === 'undefined' ? false : window.isSecureContext)
  const inIframe = input.inIframe ?? (typeof window !== 'undefined' && window.self !== window.top)
  const protocol = input.protocol ?? (typeof location === 'undefined' ? 'https:' : location.protocol)
  const hostname = input.hostname ?? (typeof location === 'undefined' ? '' : location.hostname)

  let kind: EnvironmentKind
  if (isMobile(ua)) kind = injected ? 'in-app-browser' : uaClass === 'ios' ? 'ios-none' : 'android-none'
  else kind = injected ? 'desktop-injected' : 'desktop-none'

  let injectionNote: string | undefined
  if (inIframe) injectionNote = 'Phantom does not inject into iframes.'
  else if (protocol === 'http:' && !['localhost', '127.0.0.1'].includes(hostname)) {
    injectionNote = 'Phantom does not inject on plain http LAN addresses. Use https, localhost or 127.0.0.1.'
  } else if (!secureContext) injectionNote = 'This page is not a secure context, so Phantom will not inject.'
  return { kind, uaClass, secureContext, injected, injectionNote }
}

export interface PathInputs {
  kind: EnvironmentKind
  burnerEnabled: boolean
  mwaEnabled: boolean
  /** The user picked "stay in this browser" on a phone. */
  preferDeeplink?: boolean
  /** The user picked the Android Mobile Wallet Adapter row (only offered when mwaEnabled). */
  preferMwa?: boolean
}

/** The chosen path for a given environment, shown live in the Wallet Lab inspector. */
export function choosePath({ kind, burnerEnabled, mwaEnabled, preferDeeplink, preferMwa }: PathInputs): PathChoice {
  if (kind === 'desktop-injected' || kind === 'in-app-browser') return 'injected'
  if (kind === 'android-none' || kind === 'ios-none') {
    if (preferDeeplink) return 'deeplink'
    if (preferMwa && mwaEnabled && kind === 'android-none') return 'mwa'
    return 'open-in-phantom'
  }
  return burnerEnabled ? 'demo-wallet' : 'none'
}

export const PATH_LABELS: Record<PathChoice, string> = {
  injected: 'Injected provider (wallet adapter)',
  'open-in-phantom': 'Open in Phantom (browse link)',
  deeplink: 'Connect with deeplink (v1/connect)',
  mwa: 'Mobile Wallet Adapter',
  'demo-wallet': 'Demo Wallet (localnet only)',
  none: 'No wallet path available',
}

export const ENVIRONMENT_LABELS: Record<EnvironmentKind, string> = {
  'desktop-injected': 'Desktop, Phantom injected',
  'desktop-none': 'Desktop, no Phantom',
  'android-none': 'Android, no provider',
  'ios-none': 'iOS, no provider',
  'in-app-browser': 'Phantom in-app browser',
}
