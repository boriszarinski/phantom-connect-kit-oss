import { ShieldAlert } from 'lucide-react'
import type { GuardResult } from '../cluster'

/** Red banner that blocks signing. Renders nothing while the guard is green or still checking. */
export function GuardBanner({ guard, extraReason }: { guard: GuardResult | null; extraReason?: string }) {
  const reason = extraReason ?? (guard && !guard.ok ? guard.reason : undefined)
  if (!reason) return null
  return (
    <div
      role="alert"
      data-testid="guard-banner"
      className="flex items-start gap-3 rounded-[10px] border border-[var(--bad)]/50 bg-[var(--bad)]/10 px-4 py-3 text-sm"
    >
      <ShieldAlert aria-hidden size={18} className="mt-0.5 shrink-0 text-[var(--bad)]" />
      <div>
        <div className="font-semibold text-[var(--bad)]">Refusing to sign</div>
        <div className="text-[var(--bone)]/85">{reason}</div>
      </div>
    </div>
  )
}
