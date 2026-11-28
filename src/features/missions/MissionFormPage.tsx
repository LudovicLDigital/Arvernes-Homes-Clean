/**
 * Création / modification d'une mission (admin).
 * Peut être pré-remplie depuis une réservation : /missions/nouvelle?reservation=<id>
 * (logement + séjour + jour du départ à 11h).
 */
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { BackLink } from '../../components/BackLink'
import { PageTitle } from '../../components/PageTitle'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Select'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { useAsync } from '../../hooks/useAsync'
import { formatStay, todayIso } from '../../lib/dates'
import type { Booking, MissionKind, Profile, Property } from '../../types/database'
import { getBooking, listBookings, listProperties } from '../properties/api'
import { createMission, deleteMission, getMission, listAssignees, updateMission, type MissionWithContext } from './api'
import { defaultCleaningTime, fromLocalInput, KIND_LABEL, toLocalInput } from './missionUtils'

type FormData = {
  mission: MissionWithContext | null
  prefill: Booking | null
  properties: Property[]
  assignees: Pick<Profile, 'id' | 'full_name' | 'role'>[]
}

export function MissionFormPage() {
  const { id } = useParams()
  const [search] = useSearchParams()
  const bookingId = search.get('reservation')
  const { data, error, loading } = useAsync<FormData>(
    async () => {
      const [mission, prefill, properties, assignees] = await Promise.all([
        id ? getMission(id) : null,
        bookingId ? getBooking(bookingId) : null,
        listProperties(),
        listAssignees(),
      ])
      return { mission, prefill, properties, assignees }
    },
    `${id}-${bookingId}`,
  )
  if (loading) return <LoadingState />
  if (error || !data) return <ErrorState message={error ?? 'Erreur'} />
  if (data.properties.length === 0) return <ErrorState message="Ajoute d'abord un logement." />
  return <MissionForm {...data} />
}

function MissionForm({ mission, prefill, properties, assignees }: FormData) {
  const navigate = useNavigate()
  const [propertyId, setPropertyId] = useState(mission?.property_id ?? prefill?.property_id ?? properties[0].id)
  const [bookingId, setBookingId] = useState<string>(mission?.booking_id ?? prefill?.id ?? '')
  const [assigneeId, setAssigneeId] = useState<string>(mission?.assignee_id ?? '')
  const [kind, setKind] = useState<MissionKind>(mission?.kind ?? 'cleaning')
  const [when, setWhen] = useState(
    mission ? toLocalInput(mission.scheduled_at) : prefill ? defaultCleaningTime(prefill.check_out) : '',
  )
  const [instructions, setInstructions] = useState(mission?.instructions ?? '')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Réservations du logement choisi (pour le lien mission ↔ séjour).
  const bookings = useAsync(() => listBookings(propertyId, todayIso(new Date(Date.now() - 30 * 86_400_000))), propertyId)

  /** Choisir un séjour propose automatiquement le jour du départ à 11h. */
  function chooseBooking(id: string) {
    setBookingId(id)
    const b = bookings.data?.find((x) => x.id === id)
    if (b && kind === 'cleaning') setWhen(defaultCleaningTime(b.check_out))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!when) {
      setFormError('Indique la date et l’heure.')
      return
    }
    const input = {
      property_id: propertyId,
      booking_id: bookingId || null,
      assignee_id: assigneeId || null,
      kind,
      scheduled_at: fromLocalInput(when),
      instructions: instructions.trim() || null,
    }
    setBusy(true)
    setFormError(null)
    try {
      const savedId = mission ? (await updateMission(mission.id, input), mission.id) : await createMission(input)
      navigate(`/missions/${savedId}`, { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur')
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!mission || !window.confirm('Supprimer cette mission ?')) return
    setBusy(true)
    try {
      await deleteMission(mission.id)
      navigate('/missions', { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur')
      setBusy(false)
    }
  }

  return (
    <>
      <BackLink to={mission ? `/missions/${mission.id}` : '/missions'} />
      <PageTitle>{mission ? 'Modifier la mission' : 'Nouvelle mission'}</PageTitle>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Select
          label="Logement"
          value={propertyId}
          onChange={(e) => {
            setPropertyId(e.target.value)
            setBookingId('')
          }}
        >
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select label="Réservation liée" value={bookingId} onChange={(e) => chooseBooking(e.target.value)} disabled={bookings.loading}>
          <option value="">Aucune</option>
          {bookings.data
            ?.filter((b) => b.status === 'confirmed' || b.id === bookingId)
            .map((b) => (
              <option key={b.id} value={b.id}>
                {formatStay(b.check_in, b.check_out)}
                {b.guest_name ? ` · ${b.guest_name}` : ''}
              </option>
            ))}
        </Select>
        <Select label="Type" value={kind} onChange={(e) => setKind(e.target.value as MissionKind)}>
          {Object.entries(KIND_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <TextField label="Date et heure" type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} />
        <Select label="Prestataire" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
          <option value="">Non attribuée</option>
          {assignees.map((a) => (
            <option key={a.id} value={a.id}>
              {a.full_name || 'Sans nom'}
              {a.role === 'admin' ? ' (manager)' : ''}
            </option>
          ))}
        </Select>
        <TextArea label="Consignes" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        {formError && <p className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
        <Button type="submit" busy={busy}>
          Enregistrer
        </Button>
      </form>
      {mission && (
        <div className="mt-10">
          <Button variant="danger" onClick={handleDelete} disabled={busy}>
            Supprimer la mission
          </Button>
        </div>
      )}
    </>
  )
}
