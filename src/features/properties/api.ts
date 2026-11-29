/**
 * Accès aux données « logements » et « réservations ».
 * Chaque fonction lève une Error au message lisible en cas d'échec,
 * pour être affichée telle quelle à l'écran.
 */
import { supabase } from '../../lib/supabase'
import type { Booking, Property } from '../../types/database'

/** Champs modifiables d'un logement depuis le formulaire. */
export type PropertyInput = Pick<
  Property,
  'name' | 'address' | 'color' | 'ical_airbnb_url' | 'ical_booking_url' | 'notes' | 'default_assignee_id' | 'cleaning_time'
>

/** Champs modifiables d'une réservation depuis le formulaire. */
export type BookingInput = Pick<Booking, 'check_in' | 'check_out' | 'guest_name' | 'guests_count' | 'notes' | 'status'>

export async function listProperties(): Promise<Property[]> {
  const { data, error } = await supabase.from('properties').select('*').eq('archived', false).order('name')
  if (error) throw new Error('Impossible de charger les logements.')
  return data
}

export async function getProperty(id: string): Promise<Property> {
  const { data, error } = await supabase.from('properties').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error('Impossible de charger le logement.')
  if (!data) throw new Error('Logement introuvable.')
  return data
}

/** Crée (id absent) ou met à jour un logement ; renvoie son id. */
export async function saveProperty(input: PropertyInput, id?: string): Promise<string> {
  if (id) {
    const { error } = await supabase.from('properties').update(input).eq('id', id)
    if (error) throw new Error("Enregistrement impossible.")
    return id
  }
  const { data, error } = await supabase.from('properties').insert(input).select('id').single()
  if (error) throw new Error("Création impossible.")
  return data.id
}

/** Archive un logement : il disparaît des listes mais son historique est conservé. */
export async function archiveProperty(id: string): Promise<void> {
  const { error } = await supabase.from('properties').update({ archived: true }).eq('id', id)
  if (error) throw new Error('Archivage impossible.')
}

/** Réservations d'un logement dont le départ est à partir de `fromDay` (AAAA-MM-JJ). */
export async function listBookings(propertyId: string, fromDay: string): Promise<Booking[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select('*')
    .eq('property_id', propertyId)
    .gte('check_out', fromDay)
    .order('check_in')
  if (error) throw new Error('Impossible de charger les réservations.')
  return data
}

export async function getBooking(id: string): Promise<Booking> {
  const { data, error } = await supabase.from('bookings').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error('Impossible de charger la réservation.')
  if (!data) throw new Error('Réservation introuvable.')
  return data
}

/** Crée une réservation manuelle (« Direct »). */
export async function createBooking(propertyId: string, input: BookingInput): Promise<void> {
  const { error } = await supabase.from('bookings').insert({ ...input, property_id: propertyId, source: 'manual' })
  if (error) throw new Error('Enregistrement impossible.')
}

/** Met à jour une réservation (la base refuse de changer les dates d'une résa importée). */
export async function updateBooking(id: string, patch: Partial<BookingInput>): Promise<void> {
  const { error } = await supabase.from('bookings').update(patch).eq('id', id)
  if (error) throw new Error('Enregistrement impossible.')
}

/** Supprime une réservation (réservée aux saisies manuelles dans l'interface). */
export async function deleteBooking(id: string): Promise<void> {
  const { error } = await supabase.from('bookings').delete().eq('id', id)
  if (error) throw new Error('Suppression impossible.')
}

/** Résumé renvoyé par la fonction serveur de synchro. */
export type SyncResult = {
  results: {
    propertyId: string
    name: string
    feeds: { source: string; created: number; updated: number; cancelled: number; error?: string }[]
  }[]
}

/**
 * Lance la synchro iCal côté serveur (functions/api/sync-ical.ts) pour un
 * logement ou tous. Envoie le jeton de session pour prouver qu'on est admin.
 */
export async function syncIcal(propertyId?: string): Promise<SyncResult> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Session expirée, reconnecte-toi.')
  let res: Response
  try {
    res = await fetch('/api/sync-ical', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(propertyId ? { propertyId } : {}),
    })
  } catch {
    throw new Error('Pas de connexion internet.')
  }
  if (!res.ok) throw new Error(`Synchronisation impossible (${res.status}).`)
  return (await res.json()) as SyncResult
}

/** Résume un résultat de synchro en une phrase. */
export function summarizeSync(result: SyncResult): string {
  let created = 0
  let cancelled = 0
  let errors = 0
  for (const r of result.results)
    for (const f of r.feeds) {
      created += f.created
      cancelled += f.cancelled
      if (f.error) errors++
    }
  const parts = [`${created} nouvelle${created > 1 ? 's' : ''} réservation${created > 1 ? 's' : ''}`]
  if (cancelled) parts.push(`${cancelled} annulée${cancelled > 1 ? 's' : ''}`)
  if (errors) parts.push(`${errors} flux en erreur`)
  return parts.join(' · ')
}

/** URL d'export iCal à coller dans une plateforme (qui ne doit pas réimporter ses propres résas). */
export function exportUrl(property: Property, forPlatform: 'airbnb' | 'booking'): string {
  return `${window.location.origin}/ical/${property.ical_export_token}.ics?exclude=${forPlatform}`
}
