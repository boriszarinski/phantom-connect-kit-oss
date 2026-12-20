import { describe, expect, it } from 'vitest'
import {
  choosePath,
  getDiagnostics,
  hasInjectedPhantom,
  isMobile,
  needsOpenInPhantom,
  phantomBrowseUrl,
  uaClassOf,
} from './phantom'

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126 Safari/537.36',
}

describe('isMobile UA table', () => {
  const table: [string, boolean][] = [
    [UA.android, true],
    [UA.iphone, true],
    [UA.ipad, true],
    [UA.windows, false],
    [UA.mac, false],
    [UA.linux, false],
    ['', false],
  ]
  for (const [ua, expected] of table) it(`${ua.slice(0, 40) || '(empty)'} -> ${expected}`, () => expect(isMobile(ua)).toBe(expected))
})

describe('provider detection', () => {
  const injected = { phantom: { solana: { isPhantom: true } } }
  it('hasInjectedPhantom', () => {
    expect(hasInjectedPhantom(injected)).toBe(true)
    expect(hasInjectedPhantom({})).toBe(false)
    expect(hasInjectedPhantom({ phantom: { solana: {} } })).toBe(false)
    expect(hasInjectedPhantom(undefined)).toBe(false)
  })
  it('needsOpenInPhantom is mobile and no provider', () => {
    expect(needsOpenInPhantom(UA.android, {})).toBe(true)
    expect(needsOpenInPhantom(UA.iphone, {})).toBe(true)
    expect(needsOpenInPhantom(UA.android, injected)).toBe(false)
    expect(needsOpenInPhantom(UA.windows, {})).toBe(false)
  })
})

describe('phantomBrowseUrl', () => {
  it('has the browse shape with an encoded target and ref', () => {
    const url = phantomBrowseUrl('https://app.example.com/lab?x=1&y=2', 'https://app.example.com')
    expect(url).toBe(
      'https://phantom.app/ul/browse/https%3A%2F%2Fapp.example.com%2Flab%3Fx%3D1%26y%3D2?ref=https%3A%2F%2Fapp.example.com',
    )
    expect(url).toMatch(/^https:\/\/phantom\.(app|com)\/ul\/browse\/.+\?ref=/)
  })
  it('accepts a base override', () => {
    expect(phantomBrowseUrl('https://a.b/', 'https://a.b', 'https://phantom.com/ul')).toMatch(/^https:\/\/phantom\.com\/ul\/browse\//)
  })
})

describe('diagnostics and path choice', () => {
  const base = { secureContext: true, inIframe: false, protocol: 'https:', hostname: 'app.example.com' }
  it('classifies the environments', () => {
    expect(uaClassOf(UA.android)).toBe('android')
    expect(getDiagnostics({ ...base, ua: UA.windows, win: {} }).kind).toBe('desktop-none')
    expect(getDiagnostics({ ...base, ua: UA.windows, win: { phantom: { solana: { isPhantom: true } } } }).kind).toBe('desktop-injected')
    expect(getDiagnostics({ ...base, ua: UA.android, win: {} }).kind).toBe('android-none')
    expect(getDiagnostics({ ...base, ua: UA.iphone, win: {} }).kind).toBe('ios-none')
    expect(getDiagnostics({ ...base, ua: UA.iphone, win: { phantom: { solana: { isPhantom: true } } } }).kind).toBe('in-app-browser')
  })
  it('explains why Phantom will not inject', () => {
    expect(getDiagnostics({ ...base, ua: UA.android, win: {}, protocol: 'http:', hostname: '192.168.1.20', secureContext: false }).injectionNote).toMatch(/plain http/)
    expect(getDiagnostics({ ...base, ua: UA.windows, win: {}, inIframe: true }).injectionNote).toMatch(/iframe/)
    expect(getDiagnostics({ ...base, ua: UA.windows, win: {}, secureContext: false, protocol: 'https:' }).injectionNote).toMatch(/secure context/)
    expect(getDiagnostics({ ...base, ua: UA.windows, win: {}, protocol: 'http:', hostname: '127.0.0.1', secureContext: true }).injectionNote).toBeUndefined()
  })
  it('walks the decision tree', () => {
    const no = { burnerEnabled: false, mwaEnabled: false }
    expect(choosePath({ kind: 'desktop-injected', ...no })).toBe('injected')
    expect(choosePath({ kind: 'in-app-browser', ...no })).toBe('injected')
    expect(choosePath({ kind: 'ios-none', ...no })).toBe('open-in-phantom')
    expect(choosePath({ kind: 'android-none', ...no })).toBe('open-in-phantom')
    expect(choosePath({ kind: 'android-none', ...no, preferDeeplink: true })).toBe('deeplink')
    expect(choosePath({ kind: 'android-none', burnerEnabled: false, mwaEnabled: true })).toBe('open-in-phantom')
    expect(choosePath({ kind: 'android-none', burnerEnabled: false, mwaEnabled: true, preferMwa: true })).toBe('mwa')
    expect(choosePath({ kind: 'android-none', burnerEnabled: false, mwaEnabled: false, preferMwa: true })).toBe('open-in-phantom')
    expect(choosePath({ kind: 'ios-none', burnerEnabled: false, mwaEnabled: true, preferMwa: true })).toBe('open-in-phantom')
    expect(choosePath({ kind: 'desktop-none', burnerEnabled: true, mwaEnabled: false })).toBe('demo-wallet')
    expect(choosePath({ kind: 'desktop-none', ...no })).toBe('none')
  })
})
