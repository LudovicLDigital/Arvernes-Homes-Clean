/**
 * Formatage des dates en français. Les dates de séjour sont des chaînes
 * AAAA-MM-JJ (sans heure) : on les manipule sans fuseau pour éviter les
 * décalages d'un jour liés au fuseau horaire.
 */

/** Convertit AAAA-MM-JJ en Date à midi UTC (insensible au fuseau). */
function parseDay(day: string): Date {
  return new Date(`${day}T12:00:00Z`)
}

const DAY_FMT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** « sam. 5 déc. » */
export function formatDay(day: string): string {
  return DAY_FMT.format(parseDay(day))
}

/** Nombre de nuits entre arrivée et départ. */
export function nights(checkIn: string, checkOut: string): number {
  return Math.round((parseDay(checkOut).getTime() - parseDay(checkIn).getTime()) / 86_400_000)
}

/** « sam. 5 déc. → mar. 8 déc. · 3 nuits » */
export function formatStay(checkIn: string, checkOut: string): string {
  const n = nights(checkIn, checkOut)
  return `${formatDay(checkIn)} → ${formatDay(checkOut)} · ${n} nuit${n > 1 ? 's' : ''}`
}

/** Date du jour AAAA-MM-JJ dans le fuseau de l'appareil. */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j ». */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return "à l'instant"
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  return `il y a ${Math.floor(hours / 24)} j`
}
