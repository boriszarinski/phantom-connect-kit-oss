import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from './cn'

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode
  /** Small numbered marker shown before the title, e.g. 1. */
  step?: number
  /** A 1px spot-coloured hairline on top. Use on one card at a time. */
  hairline?: boolean
}

export function Card({ title, step, hairline, className, children, ...rest }: CardProps) {
  return (
    <section
      className={cn('relative rounded-[14px] border border-[var(--line)] bg-[var(--ink-2)] p-5', className)}
      {...rest}
    >
      {hairline && <span aria-hidden className="absolute inset-x-5 top-0 h-px bg-[var(--spot)]" />}
      {title && (
        <h2 className="mb-4 flex items-center gap-2.5 font-display text-[17px] font-bold tracking-tight">
          {step !== undefined && (
            <span className="grid h-6 w-6 place-items-center rounded-full border border-[var(--line)] font-mono text-[11px] text-[var(--ash)]">
              {step}
            </span>
          )}
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}
