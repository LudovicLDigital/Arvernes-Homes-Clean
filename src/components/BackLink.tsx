/** Lien « ← Retour » en haut d'un écran de 2e niveau. */
import { Link } from 'react-router'

export function BackLink({ to, label = 'Retour' }: { to: string; label?: string }) {
  return (
    <Link to={to} className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1 px-1 text-accent-700 dark:text-accent-500">
      ← {label}
    </Link>
  )
}
