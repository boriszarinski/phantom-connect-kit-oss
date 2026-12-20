import type { Cluster, GuardResult } from '../cluster'
import { shortGenesis } from '../cluster'
import { cn } from './cn'

export interface ClusterChipProps {
  cluster: Cluster
  /** null while the guard is still checking. */
  guard: GuardResult | null
  className?: string
}

export function ClusterChip({ cluster, guard, className }: ClusterChipProps) {
  const state = guard === null ? 'checking' : guard.ok ? 'ok' : 'bad'
  const dot = state === 'ok' ? 'bg-[var(--ok)]' : state === 'bad' ? 'bg-[var(--bad)]' : 'bg-[var(--ash)]'
  return (
    <span
      data-testid="cluster-chip"
      data-state={state}
      className={cn('mono inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--ink-3)] px-3 py-1.5', className)}
      aria-label={`Cluster ${cluster}, guard ${state}`}
    >
      <span aria-hidden className={cn('h-2 w-2 rounded-full', dot)} />
      <span>{cluster}</span>
      {guard?.genesisHash && <span className="text-[var(--ash)]">{shortGenesis(guard.genesisHash)}</span>}
    </span>
  )
}
