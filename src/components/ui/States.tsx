/**
 * États génériques d'un écran : chargement, erreur, vide.
 * Règle UX : chaque écran qui charge des données doit gérer ces trois cas.
 */
import type { ReactNode } from 'react'
import { Spinner } from './Spinner'

/** Plein écran (ou bloc) de chargement centré. */
export function LoadingState({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div className={`flex items-center justify-center ${fullScreen ? 'min-h-dvh' : 'py-16'}`}>
      <Spinner />
    </div>
  )
}

/** Message d'erreur avec action optionnelle (ex. « Réessayer »). */
export function ErrorState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      <p className="text-base text-red-600 dark:text-red-400">{message}</p>
      {action}
    </div>
  )
}

/** État vide : titre + explication courte + action optionnelle. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="text-sm text-zinc-500 dark:text-zinc-400">{children}</div>}
      {action && <div className="mt-4 w-full max-w-xs">{action}</div>}
    </div>
  )
}
