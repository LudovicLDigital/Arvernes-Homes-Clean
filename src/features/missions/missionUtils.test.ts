/** Tests des utilitaires de missions. */
import { describe, expect, it } from 'vitest'
import { dayHeading, defaultCleaningTime, fromLocalInput, groupByDay, toLocalInput } from './missionUtils'

describe('missionUtils', () => {
  it('fait l’aller-retour heure locale ↔ ISO', () => {
    expect(toLocalInput(fromLocalInput('2026-12-05T11:00'))).toBe('2026-12-05T11:00')
  })
  it('propose le jour du départ à 11h pour le ménage', () => {
    expect(defaultCleaningTime('2026-12-05')).toBe('2026-12-05T11:00')
  })
  it('regroupe par jour en gardant l’ordre', () => {
    const items = ['2026-12-05T09:00', '2026-12-05T15:00', '2026-12-06T10:00'].map((v) => ({ scheduled_at: fromLocalInput(v) }))
    expect(groupByDay(items).map((g) => [g.day, g.items.length])).toEqual([
      ['2026-12-05', 2],
      ['2026-12-06', 1],
    ])
  })
  it('titre les jours proches', () => {
    const now = new Date(2026, 11, 5, 8, 0)
    expect(dayHeading('2026-12-05', now)).toBe("Aujourd'hui")
    expect(dayHeading('2026-12-06', now)).toBe('Demain')
    expect(dayHeading('2026-12-08', now)).toBe('Mardi 8 décembre')
  })
})
