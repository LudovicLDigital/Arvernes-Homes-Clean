/** Conteneur de liste / bloc : fond blanc, coins arrondis, séparateurs. */
import type { ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`divide-y divide-zinc-200 overflow-hidden rounded-xl bg-white ring-1 ring-zinc-200 dark:divide-zinc-800 dark:bg-zinc-900 dark:ring-zinc-800 ${className}`}
    >
      {children}
    </div>
  )
}
