/**
 * Bouton standard : grande zone tactile (min 48px), variantes principale / secondaire.
 */
import type { ButtonHTMLAttributes } from 'react'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary' | 'danger'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  /** Affiche un spinner et désactive le bouton */
  busy?: boolean
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent-600 text-white active:bg-accent-700 disabled:bg-accent-600/50',
  secondary:
    'bg-white text-zinc-900 ring-1 ring-zinc-300 active:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700 dark:active:bg-zinc-800',
  danger: 'bg-white text-red-600 ring-1 ring-red-200 active:bg-red-50 dark:bg-zinc-900 dark:ring-red-900',
}

export function Button({ variant = 'primary', busy = false, disabled, className = '', children, ...rest }: Props) {
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    >
      {busy && <Spinner small />}
      {children}
    </button>
  )
}
