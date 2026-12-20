import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes, AnchorHTMLAttributes } from 'react'
import { cn } from './cn'

export const buttonStyles = cva(
  'inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
  {
    variants: {
      variant: {
        primary: 'bg-[var(--spot)] text-[var(--ink)] hover:brightness-110',
        ember: 'bg-[var(--ember)] text-[var(--ink)] hover:brightness-110',
        ghost: 'border border-[var(--line)] bg-transparent text-[var(--bone)] hover:bg-[var(--ink-3)]',
        danger: 'border border-[var(--bad)]/40 bg-transparent text-[var(--bad)] hover:bg-[var(--bad)]/10',
      },
      size: { md: '', sm: 'min-h-9 px-3 text-[13px]', lg: 'min-h-12 px-5 text-[15px]' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

type Variants = VariantProps<typeof buttonStyles>

export function Button({ variant, size, className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & Variants) {
  return <button type={type} className={cn(buttonStyles({ variant, size }), className)} {...rest} />
}

/** A real anchor styled like a button. Open in Phantom must be one: Phantom needs a click on a link. */
export function ButtonLink({ variant, size, className, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & Variants) {
  return <a className={cn(buttonStyles({ variant, size }), className)} {...rest} />
}
