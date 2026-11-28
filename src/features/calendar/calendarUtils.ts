/**
 * Calculs du calendrier multi-logements (sans React, testés unitairement).
 *
 * Toutes les dates sont des chaînes AAAA-MM-JJ manipulées en UTC « à midi »
 * pour éviter les décalages liés au fuseau et au changement d'heure.
 */

export type CalendarView = 'day' | 'week' | 'month'

const MS_DAY = 86_400_000

/** AAAA-MM-JJ → nombre de jours depuis 1970 (entier, sans fuseau). */
export function dayNumber(day: string): number {
  return Math.floor(Date.parse(`${day}T12:00:00Z`) / MS_DAY)
}

/** Nombre de jours depuis 1970 → AAAA-MM-JJ. */
export function fromDayNumber(n: number): string {
  return new Date(n * MS_DAY + MS_DAY / 2).toISOString().slice(0, 10)
}

/** Ajoute n jours à une date AAAA-MM-JJ. */
export function addDays(day: string, n: number): string {
  return fromDayNumber(dayNumber(day) + n)
}

/** Jour de la semaine, lundi = 0 … dimanche = 6. */
function weekdayMonday0(day: string): number {
  return (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7
}

/**
 * Période affichée pour une vue et une date de référence.
 * `end` est exclusif. Semaine = lundi → dimanche. Mois = 1er → dernier jour.
 */
export function rangeFor(view: CalendarView, anchor: string): { start: string; end: string } {
  if (view === 'day') return { start: anchor, end: addDays(anchor, 1) }
  if (view === 'week') {
    const start = addDays(anchor, -weekdayMonday0(anchor))
    return { start, end: addDays(start, 7) }
  }
  const start = `${anchor.slice(0, 7)}-01`
  const [y, m] = anchor.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return { start, end: next }
}

/** Date de référence après « suivant » (+1) ou « précédent » (-1). */
export function shiftAnchor(view: CalendarView, anchor: string, direction: 1 | -1): string {
  if (view === 'day') return addDays(anchor, direction)
  if (view === 'week') return addDays(anchor, 7 * direction)
  const [y, m] = anchor.split('-').map(Number)
  const total = y * 12 + (m - 1) + direction
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`
}

/** Liste des jours de la période. */
export function daysOf(range: { start: string; end: string }): string[] {
  const days: string[] = []
  for (let n = dayNumber(range.start); n < dayNumber(range.end); n++) days.push(fromDayNumber(n))
  return days
}

/** Séjour à placer sur la frise. */
export type StayLike = { id: string; check_in: string; check_out: string }

/** Barre positionnée : en « jours » depuis le début de la période (décimaux). */
export type Bar<T> = {
  item: T
  /** Début en jours (arrivée l'après-midi = +0.5) */
  left: number
  /** Longueur en jours */
  width: number
  /** Ligne d'empilement si plusieurs séjours se chevauchent */
  lane: number
  /** Le séjour commence avant / finit après la période affichée */
  clippedStart: boolean
  clippedEnd: boolean
}

/**
 * Place les séjours sur une frise de `range`.
 * Comme sur Airbnb, une barre va du milieu du jour d'arrivée au milieu du
 * jour de départ : un départ et une arrivée le même jour se touchent sans se chevaucher.
 */
export function layoutStays<T extends StayLike>(stays: T[], range: { start: string; end: string }): Bar<T>[] {
  const origin = dayNumber(range.start)
  const length = dayNumber(range.end) - origin
  const sorted = [...stays].sort((a, b) => a.check_in.localeCompare(b.check_in))
  const laneEnds: number[] = [] // fin (en jours) de la dernière barre de chaque ligne
  const bars: Bar<T>[] = []

  for (const item of sorted) {
    const rawStart = dayNumber(item.check_in) - origin + 0.5
    const rawEnd = dayNumber(item.check_out) - origin + 0.5
    if (rawEnd <= 0 || rawStart >= length) continue // hors période
    const left = Math.max(0, rawStart)
    const right = Math.min(length, rawEnd)
    let lane = laneEnds.findIndex((end) => end <= left)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = right
    bars.push({ item, left, width: right - left, lane, clippedStart: rawStart < 0, clippedEnd: rawEnd > length })
  }
  return bars
}

/** Ce qui se passe dans un logement un jour donné (vue Jour). */
export function dayStatus<T extends StayLike>(stays: T[], day: string): { arrivals: T[]; departures: T[]; staying: T[] } {
  return {
    arrivals: stays.filter((s) => s.check_in === day),
    departures: stays.filter((s) => s.check_out === day),
    staying: stays.filter((s) => s.check_in < day && s.check_out > day),
  }
}

const MONTH_FMT = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const DAY_FMT = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const SHORT_FMT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Titre de la période : « décembre 2026 », « 30 nov. – 6 déc. », « lundi 30 novembre ». */
export function rangeTitle(view: CalendarView, anchor: string): string {
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const at = (d: string) => new Date(`${d}T12:00:00Z`)
  if (view === 'month') return cap(MONTH_FMT.format(at(anchor)))
  if (view === 'day') return cap(DAY_FMT.format(at(anchor)))
  const { start, end } = rangeFor('week', anchor)
  return `${SHORT_FMT.format(at(start))} – ${SHORT_FMT.format(at(addDays(end, -1)))}`
}
