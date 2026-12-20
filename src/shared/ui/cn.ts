import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Spring constants shared by every animated primitive. */
export const SPRING = { type: 'spring', stiffness: 350, damping: 28 } as const
