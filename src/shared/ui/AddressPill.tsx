import { Check } from 'lucide-react'
import { cn } from './cn'

/** 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU becomes 7xKX...gAsU. */
export function shortAddress(address: string, head = 4, tail = 4): string {
  return address.length <= head + tail + 3 ? address : `${address.slice(0, head)}...${address.slice(-tail)}`
}

export function AddressPill({ address, check, className }: { address: string; check?: boolean; className?: string }) {
  return (
    <span
      data-testid="address-pill"
      title={address}
      className={cn(
        'mono inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--ink-3)] px-3 py-1.5 text-[var(--bone)]',
        className,
      )}
    >
      {check && <Check aria-hidden size={13} className="text-[var(--ok)]" />}
      {shortAddress(address)}
    </span>
  )
}
