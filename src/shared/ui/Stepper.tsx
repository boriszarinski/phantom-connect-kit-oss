import { Check } from 'lucide-react'
import { cn } from './cn'

export interface Step {
  label: string
  state: 'todo' | 'active' | 'done'
}

export function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol className="m-0 flex list-none items-center gap-2 p-0" aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-2" aria-current={s.state === 'active' ? 'step' : undefined}>
          <span
            className={cn(
              'grid h-6 w-6 place-items-center rounded-full border font-mono text-[11px]',
              s.state === 'done' && 'border-[var(--ok)] text-[var(--ok)]',
              s.state === 'active' && 'border-[var(--spot)] text-[var(--spot)]',
              s.state === 'todo' && 'border-[var(--line)] text-[var(--ash)]',
            )}
          >
            {s.state === 'done' ? <Check aria-hidden size={12} /> : i + 1}
          </span>
          <span className={cn('text-[13px]', s.state === 'todo' ? 'text-[var(--ash)]' : 'text-[var(--bone)]')}>{s.label}</span>
          {i < steps.length - 1 && <span aria-hidden className="h-px w-5 bg-[var(--line)]" />}
        </li>
      ))}
    </ol>
  )
}
