/**
 * Lecture et écriture de calendriers iCal (.ics), le format d'échange
 * qu'Airbnb et Booking proposent gratuitement pour synchroniser les dispos.
 *
 * Code « pur » (aucun accès réseau ni base) : utilisé par la fonction serveur
 * de synchronisation (functions/) et testé unitairement (ical.test.ts).
 *
 * Limites connues des flux iCal Airbnb / Booking :
 * - pas de nom de voyageur ni de prix, seulement les dates (+ un code de résa chez Airbnb) ;
 * - mise à jour côté plateformes toutes les ~30 min à 2 h, pas en temps réel.
 */

import type { BookingSource } from '../types/database'

/** Un événement lu dans un flux iCal. Dates au format AAAA-MM-JJ, fin exclusive. */
export type IcalEvent = {
  uid: string
  start: string
  end: string
  summary: string
  description: string
}

/** Rassemble les lignes « pliées » (une ligne qui commence par un espace prolonge la précédente). */
function unfold(text: string): string[] {
  return text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
}

/** Décode les caractères échappés d'une valeur iCal (\n, \, \; \\). */
function unescapeText(value: string): string {
  return value.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
}

/** Échappe une valeur texte pour l'écrire dans un .ics. */
function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n')
}

/**
 * Convertit une date iCal en AAAA-MM-JJ.
 * Accepte « 20261201 » (date seule, cas d'Airbnb/Booking) et « 20261201T150000Z ».
 */
function toIsoDate(value: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim())
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/** Analyse un flux iCal et renvoie ses événements valides (UID + dates cohérentes). */
export function parseIcal(text: string): IcalEvent[] {
  const events: IcalEvent[] = []
  let current: Partial<IcalEvent> | null = null

  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') {
      current = {}
      continue
    }
    if (line === 'END:VEVENT') {
      if (current?.uid && current.start && current.end && current.end > current.start) {
        events.push({
          uid: current.uid,
          start: current.start,
          end: current.end,
          summary: current.summary ?? '',
          description: current.description ?? '',
        })
      }
      current = null
      continue
    }
    if (!current) continue

    // Format d'une ligne : NOM;PARAM=…:VALEUR (on ignore les paramètres)
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const name = line.slice(0, colon).split(';')[0].toUpperCase()
    const value = line.slice(colon + 1)

    switch (name) {
      case 'UID':
        current.uid = value.trim()
        break
      case 'DTSTART':
        current.start = toIsoDate(value) ?? undefined
        break
      case 'DTEND':
        current.end = toIsoDate(value) ?? undefined
        break
      case 'SUMMARY':
        current.summary = unescapeText(value)
        break
      case 'DESCRIPTION':
        current.description = unescapeText(value)
        break
    }
  }
  return events
}

/**
 * Faut-il importer cet événement comme une réservation ?
 * Airbnb exporte aussi les dates bloquées à la main par l'hôte
 * (« Airbnb (Not available) ») : ce ne sont pas des séjours, on les ignore.
 * Booking ne distingue pas réservation et blocage : tout est importé.
 */
export function isRealBooking(source: BookingSource, event: IcalEvent): boolean {
  if (source === 'airbnb') return !/not available/i.test(event.summary)
  return true
}

/** Extrait le code de réservation Airbnb (HM…) de la description, s'il existe. */
export function airbnbReservationCode(description: string): string | null {
  const m = /reservations\/details\/([A-Z0-9]+)/i.exec(description)
  return m ? m[1] : null
}

/** Réservation déjà en base, telle que lue pour la synchro. */
export type ExistingBooking = {
  id: string
  external_uid: string | null
  check_in: string
  check_out: string
  status: 'confirmed' | 'cancelled'
  notes: string | null
}

/** Ligne à insérer / mettre à jour en base. */
export type BookingUpsert = {
  property_id: string
  source: BookingSource
  external_uid: string
  check_in: string
  check_out: string
  status: 'confirmed'
  notes: string | null
}

/**
 * Calcule ce que la synchro doit écrire, sans toucher à la base.
 *
 * - Chaque événement du flux devient une réservation (créée ou mise à jour via son UID).
 * - Une réservation importée qui a DISPARU du flux et n'est pas encore terminée
 *   est marquée « annulée » (c'est ainsi qu'Airbnb/Booking signalent une annulation).
 * - Les séjours passés qui disparaissent du flux sont laissés tels quels (historique).
 *
 * @param today date du jour AAAA-MM-JJ (paramètre pour rendre la fonction testable)
 */
export function planSync(params: {
  propertyId: string
  source: BookingSource
  events: IcalEvent[]
  existing: ExistingBooking[]
  today: string
}): { upserts: BookingUpsert[]; cancelIds: string[] } {
  const { propertyId, source, events, existing, today } = params
  const kept = events.filter((e) => isRealBooking(source, e))
  const incomingUids = new Set(kept.map((e) => e.uid))

  const upserts: BookingUpsert[] = kept.map((e) => {
    const code = source === 'airbnb' ? airbnbReservationCode(e.description) : null
    return {
      property_id: propertyId,
      source,
      external_uid: e.uid,
      check_in: e.start,
      check_out: e.end,
      status: 'confirmed',
      notes: code ? `Code Airbnb : ${code}` : null,
    }
  })

  const cancelIds = existing
    .filter((b) => b.external_uid && !incomingUids.has(b.external_uid))
    .filter((b) => b.status === 'confirmed' && b.check_out >= today)
    .map((b) => b.id)

  return { upserts, cancelIds }
}

/** Réservation à exporter vers Airbnb / Booking pour bloquer les dates. */
export type ExportBooking = {
  id: string
  check_in: string
  check_out: string
  source: BookingSource
}

/** Replie une ligne iCal à 74 caractères (exigence du format). */
function fold(line: string): string {
  const parts: string[] = []
  for (let i = 0; i < line.length; i += 74) parts.push((i === 0 ? '' : ' ') + line.slice(i, i + 74))
  return parts.join('\r\n')
}

/**
 * Génère un flux iCal des réservations d'un logement, à coller dans Airbnb / Booking
 * pour qu'ils bloquent les dates prises ailleurs (évite les doubles réservations).
 * Aucune donnée personnelle (nom du voyageur…) n'est exportée.
 *
 * @param now horodatage DTSTAMP (paramètre pour la testabilité)
 */
export function generateIcal(calendarName: string, bookings: ExportBooking[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const compact = (d: string) => d.replace(/-/g, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Arvernes Homes Clean//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ]
  for (const b of bookings) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${b.id}@arvernes-homes-clean`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(b.check_in)}`,
      `DTEND;VALUE=DATE:${compact(b.check_out)}`,
      'SUMMARY:Réservé',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
