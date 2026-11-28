/** Tests des utilitaires de dates. */
import { describe, expect, it } from 'vitest'
import { formatStay, nights, timeAgo, todayIso } from './dates'

describe('dates', () => {
  it('compte les nuits, y compris au changement d’heure', () => {
    expect(nights('2026-12-01', '2026-12-04')).toBe(3)
    expect(nights('2026-03-28', '2026-03-30')).toBe(2)
  })
  it('formate un séjour en français', () => {
    expect(formatStay('2026-12-05', '2026-12-06')).toBe('sam. 5 déc. → dim. 6 déc. · 1 nuit')
  })
  it('donne la date du jour locale', () => {
    expect(todayIso(new Date(2026, 0, 9))).toBe('2026-01-09')
  })
  it('affiche un temps relatif', () => {
    const now = new Date('2026-11-28T12:00:00Z')
    expect(timeAgo('2026-11-28T11:55:00Z', now)).toBe('il y a 5 min')
    expect(timeAgo('2026-11-28T09:00:00Z', now)).toBe('il y a 3 h')
  })
})
