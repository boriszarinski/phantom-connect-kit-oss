import { useWallet } from '@solana/wallet-adapter-react'
import { Check } from 'lucide-react'
import { useMemo } from 'react'
import {
  ENVIRONMENT_LABELS,
  PATH_LABELS,
  choosePath,
  getDiagnostics,
  type PathChoice,
} from '../../shared/phantom'
import { mwaEnabled } from '../../shared/mwa'
import { cn } from '../../shared/ui'

const TREE: { id: PathChoice; n: number; text: string }[] = [
  { id: 'injected', n: 1, text: 'Injected provider: normal wallet-adapter connect (desktop extension or Phantom in-app browser)' },
  { id: 'open-in-phantom', n: 2, text: 'Phone, no provider: Open in Phantom (a link that opens this page in Phantom)' },
  { id: 'deeplink', n: 3, text: 'Phone, stay in this browser: v1/connect deeplink round trip' },
  { id: 'mwa', n: 4, text: 'Optional (VITE_ENABLE_MWA=1): Mobile Wallet Adapter on Android Chrome' },
  { id: 'demo-wallet', n: 5, text: 'Localnet only (VITE_ENABLE_BURNER=1): Demo Wallet, simulated' },
]

function Chip({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <span className="mono inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--ink-3)] px-2.5 py-1">
      <span className="text-[var(--ash)]">{label}</span>
      <span className={ok === undefined ? '' : ok ? 'text-[var(--ok)]' : 'text-[var(--bad)]'}>{value}</span>
    </span>
  )
}

export function PathInspector({ burnerEnabled, preferDeeplink }: { burnerEnabled: boolean; preferDeeplink: boolean }) {
  const { wallets } = useWallet()
  const diag = useMemo(() => getDiagnostics(), [])
  const demoPresent = wallets.some((w) => w.adapter.name === 'Demo Wallet')
  const path = choosePath({ kind: diag.kind, burnerEnabled: burnerEnabled && demoPresent, mwaEnabled: mwaEnabled(), preferDeeplink })
  const names = wallets.map((w) => w.adapter.name)

  // The demo wallet is the default on a desktop with no Phantom, so the inspector says so.
  const headline =
    diag.kind === 'desktop-none' && burnerEnabled && demoPresent
      ? `${ENVIRONMENT_LABELS[diag.kind]}: test wallet on localnet`
      : ENVIRONMENT_LABELS[diag.kind]

  return (
    <section aria-label="Path inspector" data-testid="path-inspector" className="rounded-[14px] border border-[var(--line)] bg-[var(--ink-2)] p-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="label">Path inspector</span>
        <span data-testid="inspector-env" className="font-display text-lg font-bold tracking-tight">
          {headline}
        </span>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="label">Chosen path</span>
        <span data-testid="inspector-path" data-path={path} className="mono rounded-full border border-[var(--spot)]/60 px-2.5 py-1 text-[var(--spot)]">
          {PATH_LABELS[path]}
        </span>
      </div>
      <div className="flex flex-wrap gap-2" data-testid="diagnostics">
        <Chip label="secure context" value={diag.secureContext ? 'yes' : 'no'} ok={diag.secureContext} />
        <Chip label="injected" value={diag.injected ? 'yes' : 'no'} />
        <Chip label="UA" value={diag.uaClass} />
        <Chip label="wallets" value={names.length ? names.join(', ') : 'none'} />
      </div>
      {diag.injectionNote && (
        <p data-testid="injection-note" className="mt-3 text-sm text-[var(--ember-hot)]">
          {diag.injectionNote}
        </p>
      )}
      <p className="mt-3 text-xs text-[var(--ash)]">
        Phantom injects only on https, localhost and 127.0.0.1, never on plain http LAN addresses or inside iframes.
      </p>
      <ol className="m-0 mt-4 grid list-none gap-1.5 p-0">
        {TREE.map((t) => (
          <li
            key={t.id}
            className={cn(
              'flex items-start gap-2.5 rounded-[8px] px-2 py-1 text-[13px]',
              path === t.id ? 'bg-[var(--spot)]/10 text-[var(--bone)]' : 'text-[var(--ash)]',
            )}
          >
            <span className="mono mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[var(--line)] text-[10px]">
              {path === t.id ? <Check aria-hidden size={11} className="text-[var(--spot)]" /> : t.n}
            </span>
            {t.text}
          </li>
        ))}
      </ol>
    </section>
  )
}
