/**
 * Fiche d'un logement (admin) : réservations à venir + accès à la modification.
 * Action principale : ajouter une réservation manuelle.
 */
import { Link, useParams } from 'react-router'
import { BackLink } from '../../components/BackLink'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useAsync } from '../../hooks/useAsync'
import { formatStay, todayIso } from '../../lib/dates'
import { SourceBadge } from '../bookings/SourceBadge'
import { getProperty, listBookings } from './api'

export function PropertyDetailPage() {
  const { id = '' } = useParams()
  const { data, error, loading, reload } = useAsync(
    async () => Promise.all([getProperty(id), listBookings(id, todayIso())]),
    id,
  )

  if (loading && !data) return <LoadingState />
  if (error || !data) return <ErrorState message={error ?? 'Erreur'} action={<Button variant="secondary" onClick={reload}>Réessayer</Button>} />
  const [property, bookings] = data

  return (
    <>
      <BackLink to="/logements" label="Logements" />
      <div className="mb-4 flex items-start gap-3">
        <span className="mt-2.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: property.color }} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{property.name}</h1>
          {property.address && <p className="text-sm text-zinc-500 dark:text-zinc-400">{property.address}</p>}
        </div>
        <Link to={`/logements/${property.id}/modifier`} className="min-h-11 px-2 py-2 font-medium text-accent-700 dark:text-accent-500">
          Modifier
        </Link>
      </div>

      {property.last_sync_error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          Synchro en erreur : {property.last_sync_error}
        </p>
      )}

      <h2 className="mb-2 text-lg font-semibold">Réservations à venir</h2>
      {bookings.length === 0 ? (
        <EmptyState title="Aucune réservation à venir" />
      ) : (
        <Card className="mb-4">
          {bookings.map((b) => (
            <Link
              key={b.id}
              to={`/logements/${property.id}/reservations/${b.id}`}
              className={`flex items-center gap-3 px-4 py-3 active:bg-zinc-50 dark:active:bg-zinc-800 ${b.status === 'cancelled' ? 'opacity-50' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${b.status === 'cancelled' ? 'line-through' : ''}`}>{formatStay(b.check_in, b.check_out)}</p>
                <p className="truncate text-sm text-zinc-500 dark:text-zinc-400">
                  {b.status === 'cancelled' ? 'Annulée' : (b.guest_name ?? 'Voyageur')}
                  {b.guests_count ? ` · ${b.guests_count} pers.` : ''}
                </p>
              </div>
              <SourceBadge source={b.source} />
            </Link>
          ))}
        </Card>
      )}
      <ButtonLink to={`/logements/${property.id}/reservations/nouvelle`}>Ajouter une réservation</ButtonLink>
      {property.notes && (
        <section className="mt-8">
          <h2 className="mb-2 text-lg font-semibold">Notes</h2>
          <p className="whitespace-pre-line text-zinc-700 dark:text-zinc-300">{property.notes}</p>
        </section>
      )}
    </>
  )
}
