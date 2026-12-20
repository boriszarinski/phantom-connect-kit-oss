import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { SPRING } from './cn'

export interface AnimatedListItem {
  id: string
  node: ReactNode
}

/** Newest first, spring 350/28, at most maxVisible rows (default 8). Pass items newest first. */
export function AnimatedList({ items, maxVisible = 8 }: { items: AnimatedListItem[]; maxVisible?: number }) {
  const reduce = useReducedMotion()
  const visible = items.slice(0, maxVisible)
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      <AnimatePresence initial={false}>
        {visible.map((item) => (
          <motion.li
            key={item.id}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={SPRING}
          >
            {item.node}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
}
