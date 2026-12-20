import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { cn, SPRING } from './cn'

export interface ToastMessage {
  id: number
  text: string
  tone?: 'ok' | 'bad' | 'info'
}

export function Toast({ toast, onDone, ms = 4000 }: { toast: ToastMessage | null; onDone: () => void; ms?: number }) {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(onDone, ms)
    return () => clearTimeout(t)
  }, [toast, onDone, ms])
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(16px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={SPRING}
            className={cn(
              'pointer-events-auto rounded-[10px] border bg-[var(--ink-2)] px-4 py-2.5 text-sm',
              toast.tone === 'bad' ? 'border-[var(--bad)]/50' : toast.tone === 'ok' ? 'border-[var(--ok)]/50' : 'border-[var(--line)]',
            )}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
