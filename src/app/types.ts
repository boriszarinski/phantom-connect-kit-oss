import type { Connection } from '@solana/web3.js'
import type { Cluster, ClusterConfig, GuardResult } from '../shared/cluster'

/** Shared state of the lab, owned by App and read by the cards. */
export interface LabState {
  cluster: Cluster
  setCluster: (c: Cluster) => void
  rpcUrl: string
  setRpcUrl: (url: string) => void
  cfg: ClusterConfig
  connection: Connection
  guard: GuardResult | null
  recheckGuard: () => void
  /** A reason to block signing beyond the genesis guard (mainnet flag), or undefined. */
  blockedReason: string | undefined
  burnerEnabled: boolean
  burnerNote: string | undefined
  toast: (text: string, tone?: 'ok' | 'bad' | 'info') => void
  /** Bumped after any chain write so balances refresh. */
  tick: number
  bump: () => void
}

export interface SendForm {
  to: string
  amount: string
  asset: 'sol' | 'token'
}
