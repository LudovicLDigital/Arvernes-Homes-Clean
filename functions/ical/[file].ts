/**
 * GET /ical/<jeton>.ics?exclude=airbnb|booking — export iCal d'un logement.
 *
 * URL à coller dans Airbnb et Booking (« importer un calendrier ») pour qu'ils
 * bloquent les dates réservées ailleurs (résas manuelles + autre plateforme).
 * `exclude` retire les réservations de la plateforme qui importe le flux,
 * pour qu'elle ne réimporte pas ses propres réservations.
 *
 * Accès public mais protégé par le jeton secret du logement.
 * Aucune donnée personnelle exportée : seulement des dates.
 */
import { generateIcal } from '../../src/lib/ical'
import type { BookingSource } from '../../src/types/database'
import { adminClient, type Env } from '../_lib/supabaseAdmin'

export const onRequestGet: PagesFunction<Env, 'file'> = async ({ params, request, env }) => {
  const token = String(params.file).replace(/\.ics$/, '')
  if (!/^[0-9a-f]{32}$/.test(token)) return new Response('Introuvable', { status: 404 })

  const db = adminClient(env)
  const { data: property } = await db.from('properties').select('id, name').eq('ical_export_token', token).maybeSingle()
  if (!property) return new Response('Introuvable', { status: 404 })

  // On exporte les séjours non terminés depuis plus de 30 jours.
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  const exclude = new URL(request.url).searchParams.get('exclude') as BookingSource | null
  let query = db
    .from('bookings')
    .select('id, check_in, check_out, source')
    .eq('property_id', property.id)
    .eq('status', 'confirmed')
    .gte('check_out', since)
  if (exclude === 'airbnb' || exclude === 'booking') query = query.neq('source', exclude)
  const { data: bookings, error } = await query
  if (error) return new Response('Erreur', { status: 500 })

  return new Response(generateIcal(property.name, bookings ?? [], new Date()), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}
