/**
 * Bouton standard : grande zone tactile (min 48px), variantes principale / secondaire.
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'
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

const BASE =
  'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition-colors disabled:cursor-not-allowed'

export function Button({ variant = 'primary', busy = false, disabled, className = '', children, ...rest }: Props) {
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      className={`${BASE} ${VARIANTS[variant]} ${className}`}
    >
      {busy && <Spinner small />}
      {children}
    </button>
  )
}

/** Lien de navigation qui a l'apparence d'un bouton (évite un <button> dans un <a>). */
export function ButtonLink({ to, variant = 'primary', children }: { to: string; variant?: Variant; children: ReactNode }) {
  return (
    <Link to={to} className={`${BASE} ${VARIANTS[variant]}`}>
      {children}
    </Link>
  )
}
