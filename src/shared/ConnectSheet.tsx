import * as Dialog from '@radix-ui/react-dialog'
import { useWallet } from '@solana/wallet-adapter-react'
import { WalletReadyState, type WalletName } from '@solana/wallet-adapter-base'
import { motion, useReducedMotion } from 'motion/react'
import { Check, ExternalLink, Eye, ShieldCheck, Smartphone, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { GuardResult } from './cluster'
import { MWA_WALLET_NAME, mwaEnabled } from './mwa'
import { needsOpenInPhantom, phantomBrowseUrl } from './phantom'
import { AddressPill, Button, ButtonLink, GuardBanner, cn } from './ui'

export type SheetPhase = 'idle' | 'preconnect' | 'opening' | 'waiting' | 'timeout' | 'rejected'

export interface ConnectSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A red guard shows the wrong network state after connecting. */
  guard?: GuardResult | null
  /** Path B entry on a phone with no provider ("Connect with deeplink"). */
  onDeeplinkConnect?: () => void
  /** Waiting for approval times out after this many ms (default 15000). */
  timeoutMs?: number
}

const LAST_KEY = 'pck-last-wallet'
const safeGet = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const safeSet = (k: string, v: string): void => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* storage can be blocked */
  }
}

const KNOWN: { name: string; install: string }[] = [
  { name: 'Phantom', install: 'https://phantom.app/download' },
  { name: 'Solflare', install: 'https://solflare.com/download' },
  { name: 'Backpack', install: 'https://backpack.app/download' },
]

function Ring({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-[10px] border border-[var(--line)] bg-[var(--ink-3)] p-4">
      <span aria-hidden className="pulse-ring h-4 w-4 shrink-0 bg-[var(--spot)]" />
      <div className="text-sm">{children}</div>
    </div>
  )
}

export function ConnectSheet({ open, onOpenChange, guard, onDeeplinkConnect, timeoutMs = 15_000 }: ConnectSheetProps) {
  const { wallets, wallet, select, connect, connected, publicKey, disconnect } = useWallet()
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState<SheetPhase>('idle')
  const [target, setTarget] = useState<{ name: WalletName; nonce: number } | null>(null)
  const [errorText, setErrorText] = useState<string>('')
  const connectRef = useRef(connect)
  connectRef.current = connect

  const mobileNoProvider = useMemo(() => needsOpenInPhantom(), [])
  const mobile = useMemo(() => typeof navigator !== 'undefined' && /android|iphone|ipad/i.test(navigator.userAgent), [])
  const last = safeGet(LAST_KEY)

  // Reset the transient state each time the sheet opens.
  useEffect(() => {
    if (open) {
      setPhase('idle')
      setErrorText('')
    }
  }, [open])

  const start = useCallback(
    (name: WalletName) => {
      setPhase('waiting')
      setErrorText('')
      setTarget({ name, nonce: Date.now() })
      select(name)
    },
    [select],
  )

  // Connect once the wallet adapter has selected the wallet we asked for.
  useEffect(() => {
    if (!target || wallet?.adapter.name !== target.name) return
    let live = true
    // Child effects run before the provider attaches its adapter listeners. Wait one tick so a fast
    // wallet (the Demo Wallet connects synchronously) is not missed.
    const timer = setTimeout(() => {
      connectRef
        .current()
        .then(() => {
          if (live) safeSet(LAST_KEY, target.name)
        })
        .catch((e: unknown) => {
          if (!live) return
          const msg = e instanceof Error ? e.message : String(e)
          setErrorText(msg)
          setPhase(/reject|denied|declin|cancel/i.test(msg) ? 'rejected' : 'idle')
        })
    }, 0)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [target, wallet])

  // 15 s without an answer: offer Retry.
  useEffect(() => {
    if (phase !== 'waiting') return
    const t = setTimeout(() => setPhase('timeout'), timeoutMs)
    return () => clearTimeout(t)
  }, [phase, timeoutMs])

  const byName = (n: string) => wallets.find((w) => w.adapter.name === n)
  const demo = byName('Demo Wallet')
  const view: SheetPhase | 'connected' = connected && publicKey ? 'connected' : phase

  const rows: ReactNode[] = []
  const rowClass =
    'flex w-full min-h-14 items-center gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--ink-3)] px-3.5 py-2.5 text-left transition hover:border-[var(--spot)]/50'
  const Tag = ({ children }: { children: ReactNode }) => (
    <span className="label rounded-full border border-[var(--line)] px-2 py-0.5">{children}</span>
  )

  if (mobileNoProvider) {
    rows.push(
      <button key="oip" type="button" data-testid="row-open-in-phantom" className={cn(rowClass, 'border-[var(--spot)]/60')} onClick={() => setPhase('preconnect')}>
        <Smartphone aria-hidden size={20} className="text-[var(--spot)]" />
        <span className="flex-1 font-semibold">Open in Phantom</span>
        <Tag>Recommended</Tag>
      </button>,
    )
    if (onDeeplinkConnect) {
      rows.push(
        <button key="dl" type="button" data-testid="row-deeplink" className={rowClass} onClick={onDeeplinkConnect}>
          <ExternalLink aria-hidden size={20} className="text-[var(--ash)]" />
          <span className="flex-1">
            <span className="block font-semibold">Connect with deeplink</span>
            <span className="block text-xs text-[var(--ash)]">Stay in this browser, approve in Phantom, come back</span>
          </span>
        </button>,
      )
    }
    const mwa = byName(MWA_WALLET_NAME)
    if (mwa && mwaEnabled() && /android/i.test(navigator.userAgent)) {
      rows.push(
        <button key="mwa" type="button" data-testid="row-mwa" className={rowClass} onClick={() => start(mwa.adapter.name)}>
          <Smartphone aria-hidden size={20} className="text-[var(--ash)]" />
          <span className="flex-1 font-semibold">Android wallet app</span>
          <Tag>MWA</Tag>
        </button>,
      )
    }
  } else {
    for (const k of KNOWN) {
      const w = byName(k.name)
      const installed = w && (w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable)
      if (installed && w) {
        rows.push(
          <button key={k.name} type="button" data-testid={`row-${k.name}`} className={rowClass} onClick={() => start(w.adapter.name)}>
            {w.adapter.icon && <img alt="" src={w.adapter.icon} width={24} height={24} />}
            <span className="flex-1 font-semibold">{k.name}</span>
            <Tag>{last === k.name ? 'Recent' : 'Installed'}</Tag>
          </button>,
        )
      } else if (!mobile) {
        rows.push(
          <a key={k.name} data-testid={`row-${k.name}`} className={rowClass} href={k.install} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden size={20} className="text-[var(--ash)]" />
            <span className="flex-1 font-semibold">{k.name}</span>
            <Tag>Install</Tag>
          </a>,
        )
      }
    }
  }
  if (demo) {
    rows.push(
      <button key="demo" type="button" data-testid="row-Demo Wallet" className={rowClass} onClick={() => start(demo.adapter.name)}>
        {demo.adapter.icon && <img alt="" src={demo.adapter.icon} width={24} height={24} />}
        <span className="flex-1">
          <span className="block font-semibold">Demo Wallet</span>
          <span className="block text-xs text-[var(--ash)]">Simulated wallet, localnet only</span>
        </span>
        <Tag>Localnet</Tag>
      </button>,
    )
  }
  if (!mobile) {
    // Documented stub: a WalletConnect QR flow is not wired in this kit (see README).
    rows.push(
      <div key="wc" data-testid="row-walletconnect" aria-disabled className={cn(rowClass, 'cursor-not-allowed opacity-50 hover:border-[var(--line)]')}>
        <Eye aria-hidden size={20} className="text-[var(--ash)]" />
        <span className="flex-1 font-semibold">WalletConnect QR</span>
        <Tag>Docs only</Tag>
      </div>,
    )
  }

  const browseHref = open ? phantomBrowseUrl() : '#'

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="pck-overlay fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          data-testid="connect-sheet"
          data-phase={view}
          aria-describedby="pck-sheet-desc"
          className={cn(
            'pck-dialog fixed z-50 border border-[var(--line)] bg-[var(--ink-2)] text-[var(--bone)] outline-none',
            'left-1/2 top-1/2 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[14px] p-5',
            'max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-[18px] max-sm:left-0',
            'max-sm:pb-[calc(20px+env(safe-area-inset-bottom))]',
          )}
        >
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" style={{ background: 'rgba(244,241,234,.2)' }} />
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="font-display text-lg font-bold tracking-tight">
              {view === 'preconnect' ? 'Before you open Phantom' : view === 'connected' ? 'Connected' : 'Connect a wallet'}
            </Dialog.Title>
            <Dialog.Close aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-[var(--ash)] hover:bg-[var(--ink-3)]">
              <X aria-hidden size={18} />
            </Dialog.Close>
          </div>
          <Dialog.Description id="pck-sheet-desc" className="sr-only">
            Choose how to connect a Solana wallet.
          </Dialog.Description>

          {view === 'idle' && (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {rows.map((r, i) => (
                <motion.li
                  key={i}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduce ? 0 : i * 0.08, type: 'spring', stiffness: 350, damping: 28 }}
                >
                  {r}
                </motion.li>
              ))}
            </ul>
          )}

          {view === 'preconnect' && (
            <div data-testid="preconnect">
              <p className="mb-3 text-sm text-[var(--ash)]">Phantom will open in its own browser and ask for two things:</p>
              <ul className="m-0 mb-5 flex list-none flex-col gap-2 p-0">
                <li className="flex items-center gap-3 text-sm">
                  <Eye aria-hidden size={18} className="text-[var(--spot)]" /> View your wallet address and balance
                </li>
                <li className="flex items-center gap-3 text-sm">
                  <ShieldCheck aria-hidden size={18} className="text-[var(--spot)]" /> Request approval for transactions
                </li>
              </ul>
              <p className="mb-4 text-xs text-[var(--ash)]">Nothing is sent or signed until you approve it inside Phantom.</p>
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setPhase('idle')}>
                  Cancel
                </Button>
                <ButtonLink data-testid="open-in-phantom" variant="primary" className="flex-1" href={browseHref} onClick={() => setPhase('opening')}>
                  Open in Phantom
                </ButtonLink>
              </div>
            </div>
          )}

          {view === 'opening' && (
            <div data-testid="state-opening" className="flex flex-col gap-3">
              <Ring>Opening Phantom...</Ring>
              <p className="text-xs text-[var(--ash)]">If nothing happens, make sure Phantom is installed, then tap the link again.</p>
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setPhase('idle')}>
                  Cancel
                </Button>
                <ButtonLink variant="ghost" className="flex-1" href={browseHref}>
                  Open again
                </ButtonLink>
              </div>
            </div>
          )}

          {view === 'waiting' && (
            <div data-testid="state-waiting" className="flex flex-col gap-3">
              <Ring>Waiting for approval in Phantom</Ring>
              <Button variant="ghost" onClick={() => setPhase('idle')}>
                Cancel
              </Button>
            </div>
          )}

          {view === 'timeout' && (
            <div data-testid="state-timeout" className="flex flex-col gap-3">
              <p className="text-sm">No answer from the wallet after {Math.round(timeoutMs / 1000)} seconds.</p>
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setPhase('idle')}>
                  Back
                </Button>
                <Button data-testid="retry" className="flex-1" onClick={() => target && start(target.name)}>
                  Retry
                </Button>
              </div>
            </div>
          )}

          {view === 'rejected' && (
            <div data-testid="state-rejected" className="flex flex-col gap-3">
              <p className="text-sm text-[var(--bad)]">The request was rejected in the wallet.</p>
              {errorText && <p className="mono text-[var(--ash)]">{errorText}</p>}
              <Button onClick={() => setPhase('idle')}>Try again</Button>
            </div>
          )}

          {view === 'connected' && publicKey && (
            <div data-testid="state-connected" className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--ok)]/15 text-[var(--ok)]">
                  <Check aria-hidden size={18} />
                </span>
                <AddressPill address={publicKey.toBase58()} />
                <span className="text-sm text-[var(--ash)]">{wallet?.adapter.name}</span>
              </div>
              {guard && !guard.ok && (
                <div data-testid="state-wrong-network">
                  <GuardBanner guard={guard} />
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => void disconnect()}>
                  Disconnect
                </Button>
                <Button className="flex-1" onClick={() => onOpenChange(false)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
