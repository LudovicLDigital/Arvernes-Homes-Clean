/**
 * POST /api/sync-ical — importe les réservations Airbnb / Booking depuis leurs flux iCal.
 *
 * Appelée :
 * - par le bouton « Synchroniser » de l'app (admin connecté) ;
 * - toutes les 30 min par une tâche planifiée Supabase (pg_cron, voir README).
 *
 * Corps optionnel : { "propertyId": "<uuid>" } pour un seul logement.
 *
 * Point critique : si un flux renvoie une page d'erreur, on NE touche à rien
 * (sinon toutes les réservations futures seraient marquées annulées).
 */
import { parseIcal, planSync, type ExistingBooking } from '../../src/lib/ical'
import type { BookingSource } from '../../src/types/database'
import { adminClient, json, requireAdminOrCron, type AdminClient, type Env } from '../_lib/supabaseAdmin'

/** Résultat de la synchro d'un flux, renvoyé à l'app. */
type FeedResult = { source: BookingSource; created: number; updated: number; cancelled: number; error?: string }

/** Télécharge un flux iCal ; lève une erreur lisible s'il est invalide. */
async function fetchFeed(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ArvernesHomesClean/1.0 (calendar sync)' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`Flux inaccessible (HTTP ${res.status})`)
  const text = await res.text()
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error("Le lien ne renvoie pas un calendrier iCal")
  return text
}

/** Date du jour AAAA-MM-JJ, heure de Paris (les check-out sont en heure locale). */
function todayInParis(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())
}

/** Synchronise un flux (un logement × une plateforme). */
async function syncFeed(db: AdminClient, propertyId: string, source: BookingSource, url: string): Promise<FeedResult> {
  const events = parseIcal(await fetchFeed(url))

  const { data: existingRows, error: readError } = await db
    .from('bookings')
    .select('id, external_uid, check_in, check_out, status, notes')
    .eq('property_id', propertyId)
    .eq('source', source)
  if (readError) throw new Error('Lecture des réservations impossible')
  const existing: ExistingBooking[] = existingRows ?? []

  const plan = planSync({ propertyId, source, events, existing, today: todayInParis() })
  const byUid = new Map(existing.map((b) => [b.external_uid, b]))

  // Nouvelles réservations : insertion complète (avec la note « Code Airbnb »).
  const inserts = plan.upserts.filter((u) => !byUid.has(u.external_uid))
  if (inserts.length > 0) {
    const { error } = await db.from('bookings').insert(inserts)
    if (error) throw new Error('Création des réservations impossible')
  }

  // Réservations connues : on ne met à jour que dates / statut, pour ne pas
  // écraser le nom du voyageur ou les notes saisis dans l'app.
  let updated = 0
  for (const u of plan.upserts) {
    const old = byUid.get(u.external_uid)
    if (!old) continue
    if (old.check_in === u.check_in && old.check_out === u.check_out && old.status === 'confirmed') continue
    const { error } = await db
      .from('bookings')
      .update({ check_in: u.check_in, check_out: u.check_out, status: 'confirmed' })
      .eq('id', old.id)
    if (error) throw new Error('Mise à jour des réservations impossible')
    updated++
  }

  if (plan.cancelIds.length > 0) {
    const { error } = await db.from('bookings').update({ status: 'cancelled' }).in('id', plan.cancelIds)
    if (error) throw new Error('Annulation des réservations impossible')
  }

  return { source, created: inserts.length, updated, cancelled: plan.cancelIds.length }
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const db = adminClient(env)
  const denied = await requireAdminOrCron(request, env, db)
  if (denied) return denied

  const body = (await request.json().catch(() => ({}))) as { propertyId?: string }
  let query = db.from('properties').select('id, name, ical_airbnb_url, ical_booking_url').eq('archived', false)
  if (body.propertyId) query = query.eq('id', body.propertyId)
  const { data: properties, error } = await query
  if (error) return json({ error: 'Lecture des logements impossible' }, 500)

  const results = []
  for (const p of properties ?? []) {
    const feeds: [BookingSource, string | null][] = [
      ['airbnb', p.ical_airbnb_url],
      ['booking', p.ical_booking_url],
    ]
    const feedResults: FeedResult[] = []
    for (const [source, url] of feeds) {
      if (!url) continue
      try {
        feedResults.push(await syncFeed(db, p.id, source, url))
      } catch (e) {
        feedResults.push({ source, created: 0, updated: 0, cancelled: 0, error: e instanceof Error ? e.message : 'Erreur inconnue' })
      }
    }
    const errors = feedResults.filter((f) => f.error).map((f) => `${f.source} : ${f.error}`)
    await db
      .from('properties')
      .update({ last_synced_at: new Date().toISOString(), last_sync_error: errors.length ? errors.join(' · ') : null })
      .eq('id', p.id)
    results.push({ propertyId: p.id, name: p.name, feeds: feedResults })
  }

  return json({ results })
}
