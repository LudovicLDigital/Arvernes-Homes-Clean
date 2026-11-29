/**
 * Création / modification d'un logement (admin).
 * En modification, affiche aussi les liens d'export iCal à coller dans
 * Airbnb et Booking, et permet d'archiver le logement.
 */
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BackLink } from '../../components/BackLink'
import { PageTitle } from '../../components/PageTitle'
import { Button } from '../../components/ui/Button'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { Select } from '../../components/ui/Select'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { useAsync } from '../../hooks/useAsync'
import type { Property } from '../../types/database'
import { listAssignees, type Assignee } from '../missions/api'
import { archiveProperty, exportUrl, getProperty, saveProperty, syncIcal, type PropertyInput } from './api'
import { PROPERTY_COLORS, validatePropertyInput } from './propertyUtils'

export function PropertyFormPage() {
  const { id } = useParams()
  const { data, error, loading } = useAsync(
    async () => {
      const [property, assignees] = await Promise.all([id ? getProperty(id) : null, listAssignees()])
      return { property, assignees }
    },
    id ?? 'new',
  )

  if (loading) return <LoadingState />
  if (error || !data) return <ErrorState message={error ?? 'Erreur'} />
  // key : réinitialise le formulaire si on passe d'un logement à un autre.
  return <PropertyForm key={id ?? 'new'} property={data.property} assignees={data.assignees} />
}

function PropertyForm({ property, assignees }: { property: Property | null; assignees: Assignee[] }) {
  const navigate = useNavigate()
  const [form, setForm] = useState<PropertyInput>({
    name: property?.name ?? '',
    address: property?.address ?? '',
    color: property?.color ?? PROPERTY_COLORS[0],
    ical_airbnb_url: property?.ical_airbnb_url ?? '',
    ical_booking_url: property?.ical_booking_url ?? '',
    notes: property?.notes ?? '',
    default_assignee_id: property?.default_assignee_id ?? '',
    cleaning_time: (property?.cleaning_time ?? '11:00').slice(0, 5),
  })
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  /** Met à jour un champ du formulaire. */
  function set<K extends keyof PropertyInput>(key: K, value: PropertyInput[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const { input, error } = validatePropertyInput(form)
    if (error) {
      setFormError(error)
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      const savedId = await saveProperty(input, property?.id)
      // Si un lien iCal a été ajouté ou modifié, on synchronise tout de suite
      // (sans bloquer : une erreur sera visible dans la liste des logements).
      const feedsChanged =
        input.ical_airbnb_url !== (property?.ical_airbnb_url ?? null) ||
        input.ical_booking_url !== (property?.ical_booking_url ?? null)
      if (feedsChanged && (input.ical_airbnb_url || input.ical_booking_url)) void syncIcal(savedId).catch(() => {})
      navigate(`/logements/${savedId}`, { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur')
      setBusy(false)
    }
  }

  async function handleArchive() {
    if (!property || !window.confirm(`Archiver « ${property.name} » ? Il n'apparaîtra plus dans l'app.`)) return
    setBusy(true)
    try {
      await archiveProperty(property.id)
      navigate('/logements', { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur')
      setBusy(false)
    }
  }

  return (
    <>
      <BackLink to={property ? `/logements/${property.id}` : '/logements'} />
      <PageTitle>{property ? 'Modifier le logement' : 'Nouveau logement'}</PageTitle>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField label="Nom" required value={form.name} onChange={(e) => set('name', e.target.value)} />
        <TextField label="Adresse" value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-zinc-600 dark:text-zinc-400">Couleur dans le calendrier</legend>
          <div className="flex flex-wrap gap-3">
            {PROPERTY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Couleur ${c}`}
                aria-pressed={form.color === c}
                onClick={() => set('color', c)}
                className={`size-11 rounded-full ring-offset-2 dark:ring-offset-zinc-950 ${form.color === c ? 'ring-2 ring-zinc-900 dark:ring-white' : ''}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>

        <TextField
          label="Lien iCal Airbnb (optionnel)"
          type="url"
          inputMode="url"
          placeholder="https://www.airbnb.fr/calendar/ical/…"
          value={form.ical_airbnb_url ?? ''}
          onChange={(e) => set('ical_airbnb_url', e.target.value)}
        />
        <TextField
          label="Lien iCal Booking (optionnel)"
          type="url"
          inputMode="url"
          placeholder="https://admin.booking.com/hotel/hoteladmin/ical.html?…"
          value={form.ical_booking_url ?? ''}
          onChange={(e) => set('ical_booking_url', e.target.value)}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium text-zinc-600 dark:text-zinc-400">Ménage automatique</legend>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Chaque réservation crée un ménage le jour du départ. Sans prestataire par défaut, il reste « à attribuer ».
          </p>
          <Select
            label="Prestataire par défaut"
            value={form.default_assignee_id ?? ''}
            onChange={(e) => set('default_assignee_id', e.target.value)}
          >
            <option value="">Aucun (à attribuer)</option>
            {assignees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name || 'Sans nom'}
                {a.role === 'admin' ? ' (manager)' : ''}
              </option>
            ))}
          </Select>
          <TextField
            label="Heure du ménage"
            type="time"
            required
            value={form.cleaning_time}
            onChange={(e) => set('cleaning_time', e.target.value)}
          />
        </fieldset>
        <TextArea label="Notes (codes d'accès, consignes…)" value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />

        {formError && <p className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
        <Button type="submit" busy={busy}>
          Enregistrer
        </Button>
      </form>

      {property && <ExportLinks property={property} />}

      {property && (
        <div className="mt-10">
          <Button variant="danger" onClick={handleArchive} disabled={busy}>
            Archiver ce logement
          </Button>
        </div>
      )}
    </>
  )
}

/** Liens à coller dans Airbnb / Booking pour bloquer les dates réservées ailleurs. */
function ExportLinks({ property }: { property: Property }) {
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(platform: 'airbnb' | 'booking') {
    await navigator.clipboard.writeText(exportUrl(property, platform))
    setCopied(platform)
  }

  return (
    <section className="mt-10 flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Bloquer les dates sur les plateformes</h2>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Colle ces liens dans « Importer un calendrier » d'Airbnb et de Booking : ils bloqueront les dates de tes
        réservations directes et de l'autre plateforme.
      </p>
      <Button variant="secondary" onClick={() => copy('airbnb')}>
        {copied === 'airbnb' ? 'Lien copié ✓' : 'Copier le lien pour Airbnb'}
      </Button>
      <Button variant="secondary" onClick={() => copy('booking')}>
        {copied === 'booking' ? 'Lien copié ✓' : 'Copier le lien pour Booking'}
      </Button>
    </section>
  )
}
