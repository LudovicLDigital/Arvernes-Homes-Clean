/**
 * Libellés et calculs liés aux missions (sans React, testés unitairement).
 */
import type { MissionKind, MissionStatus } from '../../types/database'

export const KIND_LABEL: Record<MissionKind, string> = {
  cleaning: 'Ménage',
  checkin_inspection: "État des lieux d'entrée",
  checkout_inspection: 'État des lieux de sortie',
  other: 'Autre',
}

export const STATUS_LABEL: Record<MissionStatus, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  done: 'Terminée',
}

/** Heure par défaut d'un ménage le jour du départ (check-out en général à 11h). */
export const DEFAULT_CLEANING_HOUR = 11

/** Convertit une date ISO en valeur pour <input type="datetime-local"> (heure locale). */
export function toLocalInput(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Convertit la valeur d'un <input type="datetime-local"> (heure locale) en ISO UTC. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString()
}

/** Valeur datetime-local par défaut pour le ménage d'un séjour : jour du départ à 11h. */
export function defaultCleaningTime(checkOut: string): string {
  return `${checkOut}T${String(DEFAULT_CLEANING_HOUR).padStart(2, '0')}:00`
}

const DAY_FMT = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const TIME_FMT = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** « 14:30 » */
export function formatTime(iso: string): string {
  return TIME_FMT.format(new Date(iso))
}

/** Clé AAAA-MM-JJ du jour local d'une date ISO (pour regrouper par jour). */
export function localDayKey(iso: string): string {
  return toLocalInput(iso).slice(0, 10)
}

/** « Aujourd'hui », « Demain » ou « samedi 5 décembre ». */
export function dayHeading(dayKey: string, now: Date = new Date()): string {
  const today = localDayKey(now.toISOString())
  const tomorrow = localDayKey(new Date(now.getTime() + 86_400_000).toISOString())
  if (dayKey === today) return "Aujourd'hui"
  if (dayKey === tomorrow) return 'Demain'
  const label = DAY_FMT.format(new Date(`${dayKey}T12:00:00`))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** Regroupe des éléments datés par jour local, en conservant l'ordre. */
export function groupByDay<T extends { scheduled_at: string }>(items: T[]): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = []
  for (const item of items) {
    const day = localDayKey(item.scheduled_at)
    const last = groups[groups.length - 1]
    if (last?.day === day) last.items.push(item)
    else groups.push({ day, items: [item] })
  }
  return groups
}

/** « 1 voyageur », « 3 voyageurs », ou null si inconnu. */
export function guestsLabel(count: number | null | undefined): string | null {
  if (!count) return null
  return `${count} voyageur${count > 1 ? 's' : ''}`
}
