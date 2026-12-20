import { LAMPORTS_PER_SOL, PublicKey, Connection } from '@solana/web3.js'
import { ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  CALLBACK_PATH,
  b58,
  buildConnectUrl,
  callbackUrl,
  clearPending,
  clearSession,
  generateDappKeypair,
  loadPending,
  phantomClusterFor,
  prepareSignTransaction,
  saveKeypair,
  savePending,
  sendSignedTransaction,
  type CallbackResult,
  type DeeplinkConnection,
} from '../../lib/deeplink'
import { assertClusterMatches, type Cluster } from '../../shared/cluster'
import { transferSolTx } from '../../shared/tx'
import { AddressPill, Button, Card, Stepper } from '../../shared/ui'
import { fmtSol, readBalances } from '../hooks'
import type { LabState, SendForm } from '../types'


type Phase = 'idle' | 'opening-connect' | 'opening-sign' | 'finishing' | 'done' | 'error'

interface Done {
  signature: string
  beforeFrom: number
  afterFrom: number
  beforeTo: number
  afterTo: number
  to: string
  lamports: number
}

/** Pause so the "Opening Phantom" state is visible before the page leaves. */
const OPEN_DELAY_MS = 900

export function DeeplinkPanel({
  lab,
  boot,
  connection,
  setConnection,
  form,
}: {
  lab: LabState
  boot: CallbackResult
  connection: DeeplinkConnection | null
  setConnection: (c: DeeplinkConnection | null) => void
  form: SendForm
}) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string>('')
  const [done, setDone] = useState<Done | null>(null)
  const handled = useRef(false)

  // Finish whatever Phantom sent back, once.
  useEffect(() => {
    if (handled.current) return
    handled.current = true
    if (boot.type === 'connected') {
      lab.toast('Connected through Phantom (deeplink)', 'ok')
    } else if (boot.type === 'error') {
      setPhase('error')
      setError(`${boot.message} (code ${boot.code})`)
    } else if (boot.type === 'signed') {
      void finish(boot.transaction)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const finish = async (signedTx: string) => {
    setPhase('finishing')
    try {
      const pending = loadPending()
      if (!pending) throw new Error('No pending transaction (the session expired). Sign again.')
      const conn = new Connection(pending.rpcUrl, 'confirmed')
      const guard = await assertClusterMatches(conn, pending.cluster as Cluster)
      if (!guard.ok) throw new Error(guard.reason ?? 'Guard refused')
      const signature = await sendSignedTransaction(conn, signedTx, { blockhash: pending.blockhash, lastValidBlockHeight: pending.lastValidBlockHeight, expectedMessage: pending.expectedMessage })
      const afterFrom = (await readBalances(conn, pending.from)).sol ?? 0
      const afterTo = (await readBalances(conn, pending.to)).sol ?? 0
      clearPending()
      setDone({ signature, beforeFrom: pending.beforeFrom, afterFrom, beforeTo: pending.beforeTo, afterTo, to: pending.to, lamports: Number(pending.lamports ?? 0) })
      setPhase('done')
      lab.bump()
    } catch (e) {
      setPhase('error')
      setError((e as Error).message)
    }
  }

  const connect = () => {
    const kp = generateDappKeypair()
    saveKeypair(kp)
    const url = buildConnectUrl({
      appUrl: location.origin,
      dappPublicKey: b58.encode(kp.publicKey),
      redirectLink: callbackUrl(location.origin),
      cluster: phantomClusterFor(lab.cluster),
    })
    setPhase('opening-connect')
    setTimeout(() => location.assign(url), OPEN_DELAY_MS)
  }

  const sign = async () => {
    if (!connection) return
    setError('')
    try {
      const to = new PublicKey(form.to)
      const from = new PublicKey(connection.address)
      const lamports = Math.round(Number(form.amount) * LAMPORTS_PER_SOL)
      const { blockhash, lastValidBlockHeight } = await lab.connection.getLatestBlockhash('confirmed')
      const tx = transferSolTx(from, to, lamports)
      tx.feePayer = from
      tx.recentBlockhash = blockhash
      const beforeFrom = (await readBalances(lab.connection, connection.address)).sol ?? 0
      const beforeTo = (await readBalances(lab.connection, form.to)).sol ?? 0
      const url = prepareSignTransaction({ tx, origin: location.origin })
      savePending({
        expectedMessage: b58.encode(tx.serializeMessage()),
        from: connection.address,
        to: form.to,
        kind: 'sol',
        lamports: String(lamports),
        rpcUrl: lab.cfg.rpcUrl,
        cluster: lab.cluster,
        beforeFrom,
        beforeTo,
        blockhash,
        lastValidBlockHeight,
      })
      setPhase('opening-sign')
      setTimeout(() => location.assign(url), OPEN_DELAY_MS)
    } catch (e) {
      setPhase('error')
      setError((e as Error).message)
    }
  }

  const reset = () => {
    clearSession()
    setConnection(null)
    setDone(null)
    setPhase('idle')
    setError('')
  }

  const canSign = Boolean(connection) && lab.guard?.ok === true && !lab.blockedReason && phase !== 'opening-sign' && phase !== 'finishing'
  const opening = phase === 'opening-connect' || phase === 'opening-sign'
  return (
    <Card title="Path B: deeplink" className="lg:col-span-2" data-testid="deeplink-panel">
      <p className="mb-4 max-w-3xl text-sm text-[var(--ash)]">
        For a phone that stays in its own browser: the page opens Phantom with an encrypted v1/connect link, Phantom answers with a redirect back to{' '}
        <span className="mono">{CALLBACK_PATH}</span>. Signing uses v1/signTransaction (sign only), then this page submits the raw bytes to the configured RPC.
        Phantom does not support localnet, so the link asks for {phantomClusterFor(lab.cluster)}.
      </p>
      <div className="mb-4">
        <Stepper
          steps={[
            { label: 'Connect', state: connection ? 'done' : opening && phase === 'opening-connect' ? 'active' : 'active' },
            { label: 'Sign', state: done ? 'done' : phase === 'opening-sign' || phase === 'finishing' ? 'active' : connection ? 'active' : 'todo' },
            { label: 'Confirm', state: done ? 'done' : 'todo' },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button data-testid="deeplink-connect" variant={connection ? 'ghost' : 'primary'} onClick={connect} disabled={opening || phase === 'finishing'}>
          Connect via deeplink
        </Button>
        <Button data-testid="deeplink-sign" onClick={() => void sign()} disabled={!canSign}>
          Sign via Phantom
        </Button>
        {connection && (
          <>
            <AddressPill address={connection.address} check />
            <Button size="sm" variant="ghost" onClick={reset}>
              Forget session
            </Button>
          </>
        )}
      </div>
      {!connection && <p className="mt-2 text-xs text-[var(--ash)]">Sign via Phantom unlocks after the deeplink connect.</p>}
      {connection && !canSign && !opening && phase !== 'finishing' && (
        <p className="mt-2 text-xs text-[var(--ash)]">{lab.guard?.ok ? lab.blockedReason : 'Signing is blocked while the guard is red.'}</p>
      )}
      {opening && (
        <div data-testid="deeplink-opening" className="mt-4 flex items-center gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--ink-3)] p-4 text-sm">
          <span aria-hidden className="pulse-ring h-4 w-4 bg-[var(--spot)]" />
          Opening Phantom...
        </div>
      )}
      {phase === 'finishing' && (
        <div data-testid="deeplink-finishing" className="mt-4 text-sm text-[var(--ash)]">
          Phantom signed. Submitting to {lab.cfg.rpcUrl}...
        </div>
      )}
      {phase === 'error' && (
        <div data-testid="deeplink-error" role="alert" className="mt-4 rounded-[10px] border border-[var(--bad)]/50 bg-[var(--bad)]/10 p-3 text-sm text-[var(--bad)]">
          {error}
        </div>
      )}
      {done && (
        <div data-testid="deeplink-done" className="mt-4 rounded-[10px] border border-[var(--ok)]/40 bg-[var(--ok)]/5 p-4 text-sm">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--ok)]">Confirmed</span>
            <AddressPill address={done.signature} />
            <a data-testid="deeplink-explorer" className="inline-flex items-center gap-1 text-[var(--spot)] hover:underline" href={lab.cfg.explorerTx(done.signature)} target="_blank" rel="noreferrer">
              Explorer <ExternalLink aria-hidden size={12} />
            </a>
          </div>
          <div className="mono text-[var(--ash)]">
            you {fmtSol(done.beforeFrom)} to {fmtSol(done.afterFrom)}, recipient {fmtSol(done.beforeTo)} to {fmtSol(done.afterTo)}
          </div>
        </div>
      )}
    </Card>
  )
}
