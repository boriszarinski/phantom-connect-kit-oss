import { useEffect, useState } from 'react'
import { CLUSTERS, GENESIS_HASHES, type Cluster } from '../../shared/cluster'
import { Button, Card, GuardBanner } from '../../shared/ui'
import { MOCK_RPC_URL } from '../env'
import type { LabState } from '../types'

export function ClusterCard({ lab }: { lab: LabState }) {
  const [draft, setDraft] = useState(lab.rpcUrl)
  useEffect(() => setDraft(lab.rpcUrl), [lab.rpcUrl])
  const g = lab.guard
  return (
    <Card step={2} title="Cluster and guard">
      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <label className="grid gap-1.5">
          <span className="label">Cluster</span>
          <select aria-label="Cluster" data-testid="cluster-select" value={lab.cluster} onChange={(e) => lab.setCluster(e.target.value as Cluster)}>
            {CLUSTERS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5">
          <span className="label">RPC URL</span>
          <div className="flex gap-2">
            <input
              aria-label="RPC URL"
              data-testid="rpc-input"
              className="mono"
              value={draft}
              spellCheck={false}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && lab.setRpcUrl(draft)}
            />
            <Button data-testid="rpc-apply" variant="ghost" onClick={() => lab.setRpcUrl(draft)}>
              Apply
            </Button>
          </div>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" data-testid="rpc-reset" onClick={() => lab.setRpcUrl('')}>
          Default RPC
        </Button>
        {MOCK_RPC_URL && (
          <Button size="sm" variant="ghost" data-testid="rpc-mock" onClick={() => lab.setRpcUrl(MOCK_RPC_URL)}>
            Use mock devnet-hash RPC
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={lab.recheckGuard}>
          Re-check
        </Button>
      </div>

      <div className="mt-4 rounded-[10px] border border-[var(--line)] bg-[var(--ink-3)] p-3.5" data-testid="guard-verdict" data-ok={g ? String(g.ok) : 'checking'}>
        <div className="label mb-1">Guard verdict</div>
        {g === null ? (
          <div className="text-sm text-[var(--ash)]">Checking genesis hash...</div>
        ) : g.ok ? (
          <div className="text-sm">
            <span className="text-[var(--ok)]">Genesis matches {g.cluster}.</span>
            <div className="mono mt-1 break-all text-[var(--ash)]">{g.genesisHash}</div>
          </div>
        ) : (
          <div className="text-sm text-[var(--bad)]">{g.reason}</div>
        )}
      </div>
      <div className="mt-3">
        <GuardBanner guard={g} extraReason={g?.ok ? lab.blockedReason : undefined} />
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-[var(--ash)]">
        Phantom note: Phantom lists only Devnet and Testnet for Solana (Testnet Mode) and cannot add a custom RPC. It cannot reach a local validator, so
        the Phantom deeplink path always asks for devnet. On localnet the page signs with the Demo Wallet. Public genesis hashes the guard knows:
        mainnet-beta {GENESIS_HASHES['mainnet-beta'].slice(0, 6)}..., devnet {GENESIS_HASHES.devnet.slice(0, 6)}..., testnet{' '}
        {GENESIS_HASHES.testnet.slice(0, 6)}...
      </p>
    </Card>
  )
}
