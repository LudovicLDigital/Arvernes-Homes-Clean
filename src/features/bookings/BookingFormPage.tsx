/**
 * Création / modification d'une réservation (admin).
 * - Réservation manuelle : tout est modifiable, suppression possible.
 * - Réservation importée (Airbnb / Booking) : dates figées (gérées par la
 *   plateforme), on peut seulement compléter nom, nb de voyageurs et notes.
 */
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BackLink } from '../../components/BackLink'
import { PageTitle } from '../../components/PageTitle'
import { Button } from '../../components/ui/Button'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { useAsync } from '../../hooks/useAsync'
import type { Booking } from '../../types/database'
import { createBooking, deleteBooking, getBooking, updateBooking } from '../properties/api'
import { validateBookingForm, type BookingForm } from './bookingUtils'
import { SourceBadge } from './SourceBadge'
import { ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { listMissionsForBooking } from '../missions/api'
import { MissionRow } from '../missions/MissionRow'

export function BookingFormPage() {
  const { id: propertyId = '', bookingId } = useParams()
  const { data, error, loading } = useAsync(async () => (bookingId ? getBooking(bookingId) : null), bookingId ?? 'new')
  if (bookingId && loading) return <LoadingState />
  if (error) return <ErrorState message={error} />
  return <BookingFormInner key={bookingId ?? 'new'} propertyId={propertyId} booking={data} />
}

function BookingFormInner({ propertyId, booking }: { propertyId: string; booking: Booking | null }) {
  const navigate = useNavigate()
  const imported = booking !== null && (booking.source === 'airbnb' || booking.source === 'booking')
  const [form, setForm] = useState<BookingForm>({
    check_in: booking?.check_in ?? '',
    check_out: booking?.check_out ?? '',
    guest_name: booking?.guest_name ?? '',
    guests_count: booking?.guests_count?.toString() ?? '',
    notes: booking?.notes ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const back = `/logements/${propertyId}`

  function set<K extends keyof BookingForm>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  /** Exécute une action d'écriture puis revient à la fiche logement. */
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFormError(null)
    try {
      await action()
      navigate(back, { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur')
      setBusy(false)
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const { input, error } = validateBookingForm(form)
    if (!input) {
      setFormError(error)
      return
    }
    if (!booking) {
      void run(() => createBooking(propertyId, input))
      return
    }
    // Pour une résa importée, on n'envoie que les champs autorisés ;
    // le statut (annulée ou non) se change avec le bouton dédié.
    const { status: _ignored, ...editable } = input
    const patch = imported
      ? { guest_name: input.guest_name, guests_count: input.guests_count, notes: input.notes }
      : editable
    void run(() => updateBooking(booking.id, patch))
  }

  const cancelled = booking?.status === 'cancelled'

  return (
    <>
      <BackLink to={back} />
      <div className="mb-4 flex items-center gap-3">
        <PageTitle>{booking ? 'Réservation' : 'Nouvelle réservation'}</PageTitle>
        {booking && (
          <span className="mb-4">
            <SourceBadge source={booking.source} />
          </span>
        )}
      </div>
      {imported && (
        <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
          Les dates sont gérées par {booking.source === 'airbnb' ? 'Airbnb' : 'Booking'} et mises à jour automatiquement.
        </p>
      )}
      {cancelled && <p className="mb-4 rounded-xl bg-zinc-100 p-3 text-sm dark:bg-zinc-800">Réservation annulée.</p>}
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Arrivée" type="date" required disabled={imported} value={form.check_in} onChange={(e) => set('check_in', e.target.value)} />
          <TextField label="Départ" type="date" required disabled={imported} value={form.check_out} onChange={(e) => set('check_out', e.target.value)} />
        </div>
        <TextField label="Nom du voyageur" value={form.guest_name} onChange={(e) => set('guest_name', e.target.value)} />
        <TextField label="Nombre de voyageurs" type="number" inputMode="numeric" min={1} value={form.guests_count} onChange={(e) => set('guests_count', e.target.value)} />
        <TextArea label="Notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        {formError && <p className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
        <Button type="submit" busy={busy}>
          Enregistrer
        </Button>
      </form>
      {booking && <LinkedMissions bookingId={booking.id} />}
      {booking && !imported && (
        <div className="mt-10 flex flex-col gap-3">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => run(() => updateBooking(booking.id, { status: cancelled ? 'confirmed' : 'cancelled' }))}
          >
            {cancelled ? 'Rétablir la réservation' : 'Annuler la réservation'}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => window.confirm('Supprimer définitivement cette réservation ?') && run(() => deleteBooking(booking.id))}
          >
            Supprimer
          </Button>
        </div>
      )}
    </>
  )
}

/** Missions rattachées à la réservation + bouton pour créer le ménage. */
function LinkedMissions({ bookingId }: { bookingId: string }) {
  const { data, error } = useAsync(() => listMissionsForBooking(bookingId), bookingId)
  return (
    <section className="mt-10 flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Missions</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {data && data.length > 0 && (
        <Card>
          {data.map((m) => (
            <MissionRow key={m.id} mission={m} showAssignee />
          ))}
        </Card>
      )}
      <ButtonLink to={`/missions/nouvelle?reservation=${bookingId}`} variant={data?.length ? 'secondary' : 'primary'}>
        Créer une mission pour ce séjour
      </ButtonLink>
    </section>
  )
}
