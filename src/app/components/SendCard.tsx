import { useWallet } from '@solana/wallet-adapter-react'
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction } from '@solana/web3.js'
import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { SIGN_ONLY_REASON, signThenSend, transferSolTx } from '../../shared/tx'
import { AddressPill, AnimatedDigits, AnimatedList, Button, Card, StatTile } from '../../shared/ui'
import { DEMO_DECIMALS, DEMO_MINT, DEMO_SYMBOL, RELAY_URL } from '../env'
import { fmtSol, fmtToken, readBalances, useBalances, type Balances } from '../hooks'
import type { LabState, SendForm } from '../types'

interface Result {
  signature: string
  asset: 'sol' | 'token'
  amount: string
  before: { you: Balances; to: Balances }
  after: { you: Balances; to: Balances }
  at: number
}

export function SendCard({
  lab,
  form,
  setForm,
  activeAddress,
}: {
  lab: LabState
  form: SendForm
  setForm: (f: SendForm) => void
  activeAddress: string | null
}) {
  const { publicKey, signTransaction, wallet } = useWallet()
  const [busy, setBusy] = useState<string | null>(null)
  const [results, setResults] = useState<Result[]>([])

  const toValid = (() => {
    try {
      return new PublicKey(form.to)
    } catch {
      return null
    }
  })()
  const you = useBalances(lab.connection, activeAddress, lab.tick)
  const them = useBalances(lab.connection, toValid ? form.to : null, lab.tick)

  const demoOnPublic = wallet?.adapter.name === 'Demo Wallet' && lab.cluster !== 'localnet'
  const guardOk = lab.guard?.ok === true && !lab.blockedReason
  const blocked = !publicKey
    ? activeAddress
      ? 'Connected through the deeplink: use the Path B panel below to sign.'
      : 'Connect a wallet first.'
    : !guardOk
      ? 'Signing is blocked while the guard is red.'
      : demoOnPublic
        ? 'The Demo Wallet signs only on localnet.'
        : !toValid
          ? 'Enter a valid recipient address.'
          : !(Number(form.amount) > 0)
            ? 'Enter an amount above zero.'
            : form.asset === 'token' && !DEMO_MINT
              ? 'No demo mint configured (run npm run localnet:start).'
              : undefined

  const airdrop = async () => {
    if (!activeAddress) return
    setBusy('airdrop')
    try {
      const sig = await lab.connection.requestAirdrop(new PublicKey(activeAddress), 2 * LAMPORTS_PER_SOL)
      const bh = await lab.connection.getLatestBlockhash('confirmed')
      await lab.connection.confirmTransaction({ signature: sig, ...bh }, 'confirmed')
      lab.toast('Airdropped 2 SOL from the local faucet', 'ok')
      lab.bump()
    } catch (e) {
      lab.toast(`Airdrop failed: ${(e as Error).message}`, 'bad')
    } finally {
      setBusy(null)
    }
  }

  const tokenFaucet = async () => {
    if (!activeAddress) return
    setBusy('faucet')
    try {
      const res = await fetch(`${RELAY_URL}/faucet/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ address: activeAddress, amount: 100 }),
      })
      const body = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !body.ok) throw new Error(body.error ?? `HTTP ${res.status}`)
      lab.toast(`Sent 100 ${DEMO_SYMBOL} from the dev faucet`, 'ok')
      lab.bump()
    } catch (e) {
      lab.toast(`Token faucet unavailable: ${(e as Error).message}`, 'bad')
    } finally {
      setBusy(null)
    }
  }

  const send = async () => {
    if (!publicKey || !toValid) return
    setBusy('send')
    try {
      const tx = new Transaction()
      if (form.asset === 'sol') {
        tx.add(...transferSolTx(publicKey, toValid, Math.round(Number(form.amount) * LAMPORTS_PER_SOL)).instructions)
      } else {
        const mint = new PublicKey(DEMO_MINT)
        const fromAta = getAssociatedTokenAddressSync(mint, publicKey)
        const toAta = getAssociatedTokenAddressSync(mint, toValid, true)
        tx.add(
          createAssociatedTokenAccountIdempotentInstruction(publicKey, toAta, toValid, mint),
          createTransferCheckedInstruction(fromAta, mint, toAta, publicKey, BigInt(Math.round(Number(form.amount) * 10 ** DEMO_DECIMALS)), DEMO_DECIMALS),
        )
      }
      const beforeYou = await readBalances(lab.connection, publicKey.toBase58())
      const beforeTo = await readBalances(lab.connection, toValid.toBase58())
      const signature = await signThenSend({ publicKey, signTransaction }, tx, lab.connection)
      const afterYou = await readBalances(lab.connection, publicKey.toBase58())
      const afterTo = await readBalances(lab.connection, toValid.toBase58())
      setResults((r) => [
        { signature, asset: form.asset, amount: form.amount, before: { you: beforeYou, to: beforeTo }, after: { you: afterYou, to: afterTo }, at: Date.now() },
        ...r,
      ])
      lab.bump()
      lab.toast('Confirmed on chain', 'ok')
    } catch (e) {
      lab.toast(`Send failed: ${(e as Error).message}`, 'bad')
    } finally {
      setBusy(null)
    }
  }

  const isToken = form.asset === 'token'
  const fmt = isToken ? fmtToken : fmtSol
  const pick = (b: Balances) => (isToken ? b.token : b.sol)
  return (
    <Card step={4} title="Send">
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-[130px_1fr]">
          <label className="grid gap-1.5">
            <span className="label">Asset</span>
            <select aria-label="Asset" data-testid="asset-select" value={form.asset} onChange={(e) => setForm({ ...form, asset: e.target.value as 'sol' | 'token' })}>
              <option value="sol">SOL</option>
              {DEMO_MINT && <option value="token">{DEMO_SYMBOL} (SPL)</option>}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="label">Amount</span>
            <input aria-label="Amount" data-testid="amount-input" className="mono" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </label>
        </div>
        <label className="grid gap-1.5">
          <span className="label">Recipient</span>
          <div className="flex gap-2">
            <input aria-label="Recipient" data-testid="recipient-input" className="mono" spellCheck={false} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
            <Button variant="ghost" onClick={() => setForm({ ...form, to: Keypair.generate().publicKey.toBase58() })}>
              New
            </Button>
          </div>
        </label>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <StatTile label={`You (${isToken ? DEMO_SYMBOL : 'SOL'})`}>
          <span data-testid="balance-you">
            <AnimatedDigits value={fmt(pick(you))} />
          </span>
        </StatTile>
        <StatTile label={`Recipient (${isToken ? DEMO_SYMBOL : 'SOL'})`}>
          <span data-testid="balance-to">
            <AnimatedDigits value={fmt(pick(them))} />
          </span>
        </StatTile>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {lab.cluster === 'localnet' && (
          <Button variant="ghost" data-testid="airdrop-button" disabled={!activeAddress || busy !== null || !lab.guard?.ok} onClick={() => void airdrop()}>
            {busy === 'airdrop' ? 'Airdropping...' : 'Airdrop 2 SOL'}
          </Button>
        )}
        {lab.cluster === 'localnet' && isToken && (
          <Button variant="ghost" data-testid="faucet-button" disabled={!activeAddress || busy !== null || !lab.guard?.ok} onClick={() => void tokenFaucet()}>
            {busy === 'faucet' ? 'Sending...' : `Get 100 ${DEMO_SYMBOL}`}
          </Button>
        )}
        <Button data-testid="send-button" disabled={Boolean(blocked) || busy !== null} onClick={() => void send()}>
          {busy === 'send' ? 'Signing, then sending...' : 'Sign, then send'}
        </Button>
      </div>
      {blocked && <p className="mt-2 text-xs text-[var(--ash)]">{blocked}</p>}
      <p className="mt-3 text-xs leading-relaxed text-[var(--ash)]">Sign-only: {SIGN_ONLY_REASON}</p>

      {results.length > 0 && (
        <div className="mt-4" data-testid="send-results">
          <div className="label mb-2">Confirmed</div>
          <AnimatedList
            items={results.map((r) => ({
              id: r.signature,
              node: (
                <div className="rounded-[10px] border border-[var(--line)] bg-[var(--ink-3)] p-3 text-sm" data-testid="send-result">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {r.amount} {r.asset === 'sol' ? 'SOL' : DEMO_SYMBOL}
                    </span>
                    <AddressPill address={r.signature} />
                    <a
                      data-testid="explorer-link"
                      className="inline-flex items-center gap-1 text-[var(--spot)] underline-offset-2 hover:underline"
                      href={lab.cfg.explorerTx(r.signature)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Explorer <ExternalLink aria-hidden size={12} />
                    </a>
                  </div>
                  <div className="mono text-[var(--ash)]" data-testid="before-after">
                    you {(r.asset === 'sol' ? fmtSol : fmtToken)(r.asset === 'sol' ? r.before.you.sol : r.before.you.token)} to{' '}
                    {(r.asset === 'sol' ? fmtSol : fmtToken)(r.asset === 'sol' ? r.after.you.sol : r.after.you.token)}, recipient{' '}
                    {(r.asset === 'sol' ? fmtSol : fmtToken)(r.asset === 'sol' ? r.before.to.sol : r.before.to.token)} to{' '}
                    {(r.asset === 'sol' ? fmtSol : fmtToken)(r.asset === 'sol' ? r.after.to.sol : r.after.to.token)}
                  </div>
                </div>
              ),
            }))}
          />
        </div>
      )}
    </Card>
  )
}
