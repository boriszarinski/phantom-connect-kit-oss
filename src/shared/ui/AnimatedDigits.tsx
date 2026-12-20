import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { cn, SPRING } from './cn'

const numberOf = (s: string): number => Number(s.replace(/[^0-9.-]/g, ''))

/**
 * Per-digit blur-slide roll. Takes an already formatted string such as "12.5000".
 * Flashes to --ember-hot for 600 ms when the number goes up. Static under prefers-reduced-motion.
 */
export function AnimatedDigits({ value, className }: { value: string; className?: string }) {
  const reduce = useReducedMotion()
  const prev = useRef(value)
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    const increased = numberOf(value) > numberOf(prev.current)
    prev.current = value
    if (!increased || reduce) return
    setFlash(true)
    const t = setTimeout(() => setFlash(false), 600)
    return () => clearTimeout(t)
  }, [value, reduce])

  if (reduce) {
    return (
      <span data-testid="digits" className={cn('tabular-nums', className)}>
        {value}
      </span>
    )
  }
  // Keys count from the right so the units column keeps its identity when the length changes.
  const chars = value.split('')
  return (
    <span
      data-testid="digits"
      aria-label={value}
      className={cn('inline-flex tabular-nums transition-colors duration-300', className)}
      style={{ color: flash ? 'var(--ember-hot)' : undefined }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {chars.map((ch, i) => (
          <motion.span
            aria-hidden
            key={`${chars.length - i}-${ch}`}
            initial={{ y: '60%', opacity: 0, filter: 'blur(4px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: '-60%', opacity: 0, filter: 'blur(4px)' }}
            transition={SPRING}
            style={{ display: 'inline-block', whiteSpace: 'pre' }}
          >
            {ch}
          </motion.span>
        ))}
      </AnimatePresence>
    </span>
  )
}
