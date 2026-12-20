import { useWallet } from '@solana/wallet-adapter-react'
import { Smartphone } from 'lucide-react'
import { needsOpenInPhantom } from '../../shared/phantom'
import { AddressPill, Button, Card } from '../../shared/ui'
import type { DeeplinkConnection } from '../../lib/deeplink'
import type { LabState } from '../types'

export function ConnectCard({
  lab,
  deeplink,
  onOpen,
}: {
  lab: LabState
  deeplink: DeeplinkConnection | null
  onOpen: () => void
}) {
  const { wallet, publicKey, connected, connecting, disconnect } = useWallet()
  const wrong = lab.guard && !lab.guard.ok
  const state = connecting ? 'connecting' : connected ? (wrong ? 'wrong-network' : 'connected') : deeplink ? 'deeplink' : 'idle'
  const text: Record<string, string> = {
    idle: 'Not connected',
    connecting: 'Waiting for approval',
    connected: 'Connected',
    'wrong-network': 'Connected, wrong network',
    deeplink: 'Connected through the deeplink (Path B)',
  }
  return (
    <Card step={1} title="Connect" hairline>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span
          data-testid="connect-state"
          data-state={state}
          className="mono inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--ink-3)] px-3 py-1.5"
        >
          <span
            aria-hidden
            className={`h-2 w-2 rounded-full ${state === 'connected' || state === 'deeplink' ? 'bg-[var(--ok)]' : state === 'wrong-network' ? 'bg-[var(--bad)]' : 'bg-[var(--ash)]'}`}
          />
          {text[state]}
        </span>
        {publicKey && <AddressPill address={publicKey.toBase58()} check />}
        {!publicKey && deeplink && <AddressPill address={deeplink.address} check />}
      </div>
      <p className="mb-4 text-sm text-[var(--ash)]">
        {needsOpenInPhantom()
          ? 'This phone browser has no Phantom provider. Open this page inside Phantom, or connect with the deeplink.'
          : 'One button, every environment: the sheet shows what this device can use.'}
      </p>
      {connected ? (
        <div className="flex items-center gap-3">
          <span className="text-sm text-[var(--ash)]">via {wallet?.adapter.name}</span>
          <Button variant="ghost" size="sm" onClick={() => void disconnect()}>
            Disconnect
          </Button>
        </div>
      ) : (
        <Button data-testid="connect-button" onClick={onOpen} className="w-full sm:w-auto">
          {needsOpenInPhantom() && <Smartphone aria-hidden size={16} />}
          Connect wallet
        </Button>
      )}
    </Card>
  )
}
