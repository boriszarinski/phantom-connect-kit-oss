/**
 * A Phantom simulator: plays Phantom's side of v1/connect and v1/signTransaction with tweetnacl and a
 * throwaway keypair. Real Phantom cannot run in headless Chromium and cannot reach localnet, so the
 * automated tests and the demo video use this. It is a simulation, and every capture says so.
 *
 * The protocol core (PhantomSim) has no browser dependency, so vitest uses it directly.
 * installPhantomSim() wires it to a Playwright page with page.route on the Phantom host.
 */
import { Keypair, Transaction } from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'
import type { Page } from '@playwright/test'

export interface SimResult {
  /** The redirect_link with Phantom's encrypted params appended. */
  redirect: string
  /** The redirect to follow when the user presses Reject. */
  rejectRedirect: string
  appUrl?: string
  cluster?: string
}

const enc = (o: unknown, secret: Uint8Array) => {
  const nonce = nacl.randomBytes(nacl.box.nonceLength)
  const data = nacl.box.after(new TextEncoder().encode(JSON.stringify(o)), nonce, secret)
  return { nonce: bs58.encode(nonce), data: bs58.encode(data) }
}

const dec = <T>(data: string, nonce: string, secret: Uint8Array): T => {
  const opened = nacl.box.open.after(bs58.decode(data), bs58.decode(nonce), secret)
  if (!opened) throw new Error('sim: could not decrypt dapp payload')
  return JSON.parse(new TextDecoder().decode(opened)) as T
}

const withParams = (link: string, params: Record<string, string>): string =>
  link + (link.includes('?') ? '&' : '?') + Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')

export class PhantomSim {
  readonly keypair: Keypair
  readonly box = nacl.box.keyPair()
  private readonly sessions = new Map<string, string>()
  /** Every URL the sim saw, for assertions. */
  readonly seen: string[] = []

  constructor(keypair: Keypair = Keypair.generate()) {
    this.keypair = keypair
  }

  get address(): string {
    return this.keypair.publicKey.toBase58()
  }

  private err(link: string, code: string, message: string): string {
    return withParams(link, { errorCode: code, errorMessage: message })
  }

  handleConnect(url: string): SimResult {
    this.seen.push(url)
    const q = new URL(url).searchParams
    const dappPk = q.get('dapp_encryption_public_key')
    const redirect = q.get('redirect_link')
    if (!dappPk || !redirect) throw new Error('sim: connect URL is missing dapp_encryption_public_key or redirect_link')
    const session = bs58.encode(nacl.randomBytes(32))
    this.sessions.set(dappPk, session)
    const shared = nacl.box.before(bs58.decode(dappPk), this.box.secretKey)
    const { nonce, data } = enc({ public_key: this.address, session }, shared)
    return {
      redirect: withParams(redirect, { phantom_encryption_public_key: bs58.encode(this.box.publicKey), nonce, data }),
      rejectRedirect: this.err(redirect, '4001', 'User rejected the request.'),
      appUrl: q.get('app_url') ?? undefined,
      cluster: q.get('cluster') ?? undefined,
    }
  }

  /** Decrypts the dapp's transaction, signs it with the throwaway key and encrypts it back. */
  handleSign(url: string): SimResult & { signed: Transaction } {
    this.seen.push(url)
    const q = new URL(url).searchParams
    const dappPk = q.get('dapp_encryption_public_key')
    const nonce = q.get('nonce')
    const payload = q.get('payload')
    const redirect = q.get('redirect_link')
    if (!dappPk || !nonce || !payload || !redirect) throw new Error('sim: signTransaction URL is missing a parameter')
    const shared = nacl.box.before(bs58.decode(dappPk), this.box.secretKey)
    const body = dec<{ transaction: string; session: string }>(payload, nonce, shared)
    if (body.session !== this.sessions.get(dappPk)) throw new Error('sim: unknown session token')
    const tx = Transaction.from(bs58.decode(body.transaction))
    tx.partialSign(this.keypair)
    const out = enc({ transaction: bs58.encode(tx.serialize({ requireAllSignatures: false })) }, shared)
    return {
      redirect: withParams(redirect, out),
      rejectRedirect: this.err(redirect, '4001', 'User rejected the request.'),
      signed: tx,
    }
  }
}

const UL = /^https:\/\/phantom\.(app|com)\/ul\/v1\/(connect|signTransaction)\?/
const BROWSE = /^https:\/\/phantom\.(app|com)\/ul\/browse\//

const page_css = `body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0a09;color:#f4f1ea;font-family:system-ui,sans-serif}
.c{width:min(340px,calc(100vw - 32px));border:1px solid rgba(244,241,234,.12);border-radius:16px;padding:22px;background:#121110}
.t{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8c857a}h1{font-size:20px;margin:6px 0 12px}
p{color:#c9c3b8;font-size:14px;line-height:1.45}.row{display:flex;gap:10px;margin-top:18px}
a.b{flex:1;text-align:center;padding:12px;border-radius:10px;text-decoration:none;font-weight:600;border:1px solid rgba(244,241,234,.14);color:#f4f1ea}
a.p{background:#ab9ff2;color:#0b0a09;border-color:#ab9ff2}`

export function approvePageHtml(kind: 'connect' | 'sign', res: SimResult, address: string): string {
  const title = kind === 'connect' ? 'Connect request' : 'Sign transaction'
  const body =
    kind === 'connect'
      ? `${res.appUrl ?? 'This app'} wants to view your address and balance and request approval for transactions.`
      : 'This app asks you to sign one transfer. Phantom signs only, the app submits it.'
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Simulated Phantom</title><style>${page_css}</style></head>
<body><div class="c"><div class="t">Simulated Phantom, not the real wallet</div><h1>${title}</h1><p>${body}</p><p style="font-family:monospace;font-size:12px">${address}</p>
<div class="row"><a id="reject" class="b" href="${res.rejectRedirect}">Reject</a><a id="approve" class="b p" href="${res.redirect}">Approve</a></div></div></body></html>`
}

export interface InstallOptions {
  /** redirect: answer with a 302 straight to the redirect_link (fast tests). approve-page: show a page with Approve and Reject (demo video). */
  mode?: 'redirect' | 'approve-page'
  /** Runs when a request arrives, before the response (for example to pause for the video). */
  onRequest?: (kind: 'connect' | 'sign') => void
}

/** Routes Phantom's universal links on the page and answers them with the simulator. */
export async function installPhantomSim(page: Page, sim: PhantomSim, options: InstallOptions = {}): Promise<void> {
  const mode = options.mode ?? 'redirect'
  await page.route(UL, async (route) => {
    const url = route.request().url()
    const kind = new URL(url).pathname.endsWith('/connect') ? 'connect' : 'sign'
    options.onRequest?.(kind)
    const res = kind === 'connect' ? sim.handleConnect(url) : sim.handleSign(url)
    if (mode === 'redirect') {
      await route.fulfill({ status: 302, headers: { location: res.redirect } })
    } else {
      await route.fulfill({ status: 200, contentType: 'text/html', body: approvePageHtml(kind, res, sim.address) })
    }
  })
}

/** Stands in for Phantom's in-app browser after a tap on Open in Phantom. */
export async function installBrowseStub(page: Page): Promise<void> {
  await page.route(BROWSE, async (route) => {
    const url = route.request().url()
    const target = decodeURIComponent(new URL(url).pathname.split('/browse/')[1] ?? '')
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Phantom in-app browser</title><style>${page_css}</style></head>
<body><div class="c"><div class="t">Simulated Phantom in-app browser</div><h1>Phantom in-app browser</h1>
<p>Inside the real in-app browser, Phantom injects window.phantom.solana and the page connects with the normal wallet adapter. No deeplink is needed.</p>
<p style="font-family:monospace;font-size:11px;word-break:break-all;color:#8c857a">${target.replace(/[<>&"]/g, '')}</p>
<div class="row"><a id="back" class="b p" href="${target.replace(/"/g, '')}">Back to the app</a></div></div></body></html>`,
    })
  })
}
