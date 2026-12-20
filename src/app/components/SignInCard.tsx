import { useWallet } from '@solana/wallet-adapter-react'
import bs58 from 'bs58'
import { Check, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { NonceStore, buildChallenge, verifySignIn } from '../../lib/siws'
import { Button, Card } from '../../shared/ui'
import { APP_NAME } from '../env'
import type { LabState } from '../types'

interface Outcome {
  message: string
  signature: Uint8Array
  verdict: { ok: true; address: string } | { ok: false; reason: string }
}

export function SignInCard({ lab }: { lab: LabState }) {
  const { publicKey, signMessage } = useWallet()
  const store = useRef(new NonceStore())
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<Outcome | null>(null)
  const [replay, setReplay] = useState<string | null>(null)

  const verify = (message: string, signature: Uint8Array) =>
    verifySignIn({ message, signature, domain: location.host, cluster: lab.cluster, store: store.current })

  const signIn = async () => {
    if (!publicKey || !signMessage) return
    setBusy(true)
    setReplay(null)
    try {
      const nonce = store.current.issue()
      const { message } = buildChallenge({
        domain: location.host,
        address: publicKey.toBase58(),
        uri: location.origin,
        cluster: lab.cluster,
        nonce,
        appName: APP_NAME,
      })
      const signature = await signMessage(new TextEncoder().encode(message))
      setOut({ message, signature, verdict: verify(message, signature) })
    } catch (e) {
      lab.toast(`Sign-in failed: ${(e as Error).message}`, 'bad')
    } finally {
      setBusy(false)
    }
  }

  const replayIt = () => {
    if (!out) return
    const r = verify(out.message, out.signature)
    setReplay(r.ok ? 'Accepted again (unexpected)' : `Refused: ${r.reason}`)
  }

  const reason = !publicKey ? 'Connect a wallet to sign in.' : !signMessage ? 'This wallet cannot sign messages.' : undefined
  return (
    <Card step={3} title="Sign in">
      <p className="mb-3 text-sm text-[var(--ash)]">
        Sign-In-With-Solana: the wallet signs a plain text message, the page checks domain, cluster, expiry and the ed25519 signature, then burns the nonce.
      </p>
      <Button data-testid="siws-button" onClick={() => void signIn()} disabled={Boolean(reason) || busy}>
        {busy ? 'Waiting for signature...' : 'Sign in with Solana'}
      </Button>
      {reason && <span className="ml-3 text-xs text-[var(--ash)]">{reason}</span>}
      {out && (
        <div className="mt-4 grid gap-3" data-testid="siws-result">
          <div>
            <div className="label mb-1">Message</div>
            <pre data-testid="siws-message" className="mono rounded-[10px] border border-[var(--line)] bg-[var(--ink-3)] p-3 text-[11.5px]">
              {out.message}
            </pre>
          </div>
          <div>
            <div className="label mb-1">Signature (base58)</div>
            <pre data-testid="siws-signature" className="mono text-[var(--ash)]">
              {bs58.encode(out.signature).slice(0, 44)}...
            </pre>
          </div>
          <div data-testid="siws-verdict" data-ok={String(out.verdict.ok)} className="flex items-center gap-2 text-sm">
            {out.verdict.ok ? (
              <>
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--ok)]/15 text-[var(--ok)]">
                  <Check aria-hidden size={14} />
                </span>
                Verified. Nonce burned.
              </>
            ) : (
              <>
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--bad)]/15 text-[var(--bad)]">
                  <X aria-hidden size={14} />
                </span>
                {out.verdict.reason}
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="ghost" data-testid="siws-replay" onClick={replayIt}>
              Replay the same signature
            </Button>
            {replay && (
              <span data-testid="siws-replay-result" className="text-xs text-[var(--ember-hot)]">
                {replay}
              </span>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
