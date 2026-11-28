/** Pastille indiquant la provenance d'une réservation. */
import type { BookingSource } from '../../types/database'

const LABEL: Record<BookingSource, string> = {
  airbnb: 'Airbnb',
  booking: 'Booking',
  manual: 'Direct',
  other: 'Autre',
}

// Couleurs neutres volontairement discrètes (une seule couleur d'accent dans l'app).
const STYLE: Record<BookingSource, string> = {
  airbnb: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
  booking: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  manual: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
  other: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
}

export function SourceBadge({ source }: { source: BookingSource }) {
  return <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STYLE[source]}`}>{LABEL[source]}</span>
}
