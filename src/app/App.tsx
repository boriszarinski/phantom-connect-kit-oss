import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react'
import { Connection } from '@solana/web3.js'
import { motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadConnection, type CallbackResult, type DeeplinkConnection } from '../lib/deeplink'
import { BurnerWalletAdapter, burnerEnabled, createBurnerIfAllowed } from '../shared/BurnerWalletAdapter'
import {
  assertClusterMatches,
  getClusterConfig,
  isCluster,
  signingBlockedReason,
  type Cluster,
  type GuardResult,
} from '../shared/cluster'
import { ConnectSheet } from '../shared/ConnectSheet'
import { AddressPill, Button, ClusterChip, Toast, type ToastMessage } from '../shared/ui'
import { Keypair } from '@solana/web3.js'
import { ClusterCard } from './components/ClusterCard'
import { ConnectCard } from './components/ConnectCard'
import { DeeplinkPanel } from './components/DeeplinkPanel'
import { PathInspector } from './components/PathInspector'
import { SendCard } from './components/SendCard'
import { SignInCard } from './components/SignInCard'
import type { LabState, SendForm } from './types'
import { APP_NAME } from './env'

const KEY = 'pck-lab-cluster'

function loadPersisted(): { cluster?: Cluster; rpcUrl?: string } {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return {}
    const j = JSON.parse(raw) as { cluster?: unknown; rpcUrl?: unknown }
    return { cluster: isCluster(j.cluster) ? j.cluster : undefined, rpcUrl: typeof j.rpcUrl === 'string' && j.rpcUrl ? j.rpcUrl : undefined }
  } catch {
    return {}
  }
}

function Stagger({ i, children, className }: { i: number; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduce ? 0 : i * 0.06, duration: 0.35, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

export function App({ boot }: { boot: CallbackResult }) {
  const persisted = useMemo(loadPersisted, [])
  const [cluster, setClusterState] = useState<Cluster>(persisted.cluster ?? getClusterConfig().cluster)
  const [rpcOverride, setRpcOverride] = useState<string>(persisted.rpcUrl ?? '')
  const cfg = useMemo(() => getClusterConfig({ cluster, rpcUrl: rpcOverride || undefined }), [cluster, rpcOverride])
  const connection = useMemo(() => new Connection(cfg.rpcUrl, 'confirmed'), [cfg.rpcUrl])

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ cluster, rpcUrl: rpcOverride }))
    } catch {
      /* storage can be blocked */
    }
  }, [cluster, rpcOverride])

  const [guard, setGuard] = useState<GuardResult | null>(null)
  const [gk, setGk] = useState(0)
  useEffect(() => {
    let live = true
    setGuard(null)
    void assertClusterMatches(connection, cluster).then((r) => live && setGuard(r))
    return () => {
      live = false
    }
  }, [connection, cluster, gk])

  const [burner, setBurner] = useState<BurnerWalletAdapter | null>(null)
  const [burnerNote, setBurnerNote] = useState<string | undefined>()
  useEffect(() => {
    if (cluster !== 'localnet') {
      setBurner(null)
      return
    }
    if (burner) return
    let live = true
    void createBurnerIfAllowed(connection).then((g) => {
      if (!live) return
      if (g.adapter) setBurner(g.adapter)
      setBurnerNote(g.reason)
    })
    return () => {
      live = false
    }
  }, [connection, cluster, burner])
  const wallets = useMemo(() => (burner ? [burner] : []), [burner])

  const [toastMsg, setToastMsg] = useState<ToastMessage | null>(null)
  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => setToastMsg({ id: Date.now(), text, tone }), [])
  const [tick, setTick] = useState(0)

  const lab: LabState = {
    cluster,
    setCluster: (c) => {
      setClusterState(c)
      setRpcOverride('')
    },
    rpcUrl: cfg.rpcUrl,
    setRpcUrl: (u) => setRpcOverride(u.trim()),
    cfg,
    connection,
    guard,
    recheckGuard: () => setGk((n) => n + 1),
    blockedReason: signingBlockedReason(cluster),
    burnerEnabled: burnerEnabled(),
    burnerNote,
    toast,
    tick,
    bump: () => setTick((n) => n + 1),
  }

  return (
    <ConnectionProvider endpoint={cfg.rpcUrl}>
      <WalletProvider wallets={wallets} autoConnect={false}>
        <Lab lab={lab} boot={boot} toastMsg={toastMsg} clearToast={() => setToastMsg(null)} />
      </WalletProvider>
    </ConnectionProvider>
  )
}

function Lab({ lab, boot, toastMsg, clearToast }: { lab: LabState; boot: CallbackResult; toastMsg: ToastMessage | null; clearToast: () => void }) {
  const { wallet, publicKey, connected, disconnect } = useWallet()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [deeplink, setDeeplink] = useState<DeeplinkConnection | null>(() => {
    try {
      return boot.type === 'connected' ? boot.connection : loadConnection()
    } catch {
      return null
    }
  })
  const [form, setForm] = useState<SendForm>(() => ({ to: Keypair.generate().publicKey.toBase58(), amount: '0.5', asset: 'sol' }))

  // The Demo Wallet signs only on localnet: leave it when the cluster changes.
  useEffect(() => {
    if (connected && wallet?.adapter.name === 'Demo Wallet' && lab.cluster !== 'localnet') void disconnect()
  }, [connected, wallet, lab.cluster, disconnect])

  const activeAddress = publicKey?.toBase58() ?? deeplink?.address ?? null
  const demoConnected = connected && wallet?.adapter.name === 'Demo Wallet'

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 sm:pb-16">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3 py-2">
        <div className="flex items-center gap-2.5">
          <svg aria-hidden width="30" height="30" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="14" fill="#121110" stroke="rgba(244,241,234,.12)" />
            <path d="M18 40V24l14-8 14 8v16l-14 8z" fill="none" stroke="#9AA5FF" strokeWidth="3" />
            <circle cx="32" cy="32" r="5" fill="#9AA5FF" />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight">{APP_NAME}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ClusterChip cluster={lab.cluster} guard={lab.guard} />
          {demoConnected && (
            <span data-testid="sim-badge" className="label rounded-full border border-[var(--ember)]/50 px-2.5 py-1.5 text-[var(--ember-hot)]">
              Simulated wallet
            </span>
          )}
          {activeAddress ? (
            <button type="button" aria-label="Wallet connected" onClick={() => setSheetOpen(true)} data-testid="header-pill">
              <AddressPill address={activeAddress} check />
            </button>
          ) : (
            <Button data-testid="header-connect" size="sm" onClick={() => setSheetOpen(true)}>
              Connect
            </Button>
          )}
        </div>
      </header>

      <Stagger i={0} className="mb-8 max-w-3xl">
        <h1 className="font-display text-[clamp(32px,6vw,52px)] font-bold leading-[1.02] tracking-[-0.04em]">Phantom, on desktop and on a phone.</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--ash)]">
          One connect button picks the right path for the device: the injected provider, Open in Phantom, or the encrypted deeplink. Transfers are signed by
          the wallet and submitted by this page, so they work on a local validator too.
        </p>
      </Stagger>

      <Stagger i={1} className="mb-6">
        <PathInspector burnerEnabled={lab.burnerEnabled} preferDeeplink={false} />
      </Stagger>

      <div className="grid gap-6 lg:grid-cols-2">
        <Stagger i={2}>
          <ConnectCard lab={lab} deeplink={deeplink} onOpen={() => setSheetOpen(true)} />
        </Stagger>
        <Stagger i={3}>
          <ClusterCard lab={lab} />
        </Stagger>
        <Stagger i={4}>
          <SignInCard lab={lab} />
        </Stagger>
        <Stagger i={5}>
          <SendCard lab={lab} form={form} setForm={setForm} activeAddress={activeAddress} />
        </Stagger>
        <Stagger i={6} className="lg:col-span-2">
          <DeeplinkPanel lab={lab} boot={boot} connection={deeplink} setConnection={setDeeplink} form={form} />
        </Stagger>
      </div>

      {!activeAddress && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--line)] bg-[var(--ink)]/95 px-4 pt-3 backdrop-blur sm:hidden" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
          <Button data-testid="sticky-connect" className="w-full" size="lg" onClick={() => setSheetOpen(true)}>
            Connect wallet
          </Button>
        </div>
      )}

      <ConnectSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        guard={lab.guard}
        onDeeplinkConnect={() => {
          setSheetOpen(false)
          document.querySelector<HTMLButtonElement>('[data-testid="deeplink-connect"]')?.click()
        }}
      />
      <Toast toast={toastMsg} onDone={clearToast} />
    </div>
  )
}
