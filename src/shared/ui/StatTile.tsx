import type { ReactNode } from 'react'
import { cn } from './cn'

export function StatTile({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-[10px] border border-[var(--line)] bg-[var(--ink-3)] px-3.5 py-3', className)}>
      <div className="label">{label}</div>
      <div className="mt-1 font-display text-xl font-bold tabular-nums tracking-tight">{children}</div>
    </div>
  )
}
