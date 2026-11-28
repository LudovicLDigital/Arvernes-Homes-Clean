/** Tests des calculs du calendrier. */
import { describe, expect, it } from 'vitest'
import { daysOf, dayStatus, layoutStays, rangeFor, rangeTitle, shiftAnchor } from './calendarUtils'

describe('rangeFor', () => {
  it('semaine du lundi au dimanche', () => {
    expect(rangeFor('week', '2026-12-03')).toEqual({ start: '2026-11-30', end: '2026-12-07' })
    expect(rangeFor('week', '2026-12-06')).toEqual({ start: '2026-11-30', end: '2026-12-07' }) // dimanche
  })
  it('mois complet, y compris décembre', () => {
    expect(rangeFor('month', '2026-12-15')).toEqual({ start: '2026-12-01', end: '2027-01-01' })
    expect(daysOf(rangeFor('month', '2027-02-10'))).toHaveLength(28)
  })
  it('jour', () => {
    expect(rangeFor('day', '2026-03-29')).toEqual({ start: '2026-03-29', end: '2026-03-30' })
  })
})

describe('shiftAnchor', () => {
  it('passe au mois suivant / précédent en changeant d’année', () => {
    expect(shiftAnchor('month', '2026-12-15', 1)).toBe('2027-01-01')
    expect(shiftAnchor('month', '2026-01-15', -1)).toBe('2025-12-01')
  })
  it('semaine et jour', () => {
    expect(shiftAnchor('week', '2026-12-03', 1)).toBe('2026-12-10')
    expect(shiftAnchor('day', '2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('layoutStays', () => {
  const week = rangeFor('week', '2026-12-03') // 30 nov → 6 déc

  it('place un séjour du milieu de l’arrivée au milieu du départ', () => {
    const [bar] = layoutStays([{ id: 'a', check_in: '2026-12-01', check_out: '2026-12-03' }], week)
    expect(bar).toMatchObject({ left: 1.5, width: 2, lane: 0, clippedStart: false, clippedEnd: false })
  })

  it('un départ et une arrivée le même jour restent sur la même ligne', () => {
    const bars = layoutStays(
      [
        { id: 'a', check_in: '2026-12-01', check_out: '2026-12-03' },
        { id: 'b', check_in: '2026-12-03', check_out: '2026-12-05' },
      ],
      week,
    )
    expect(bars.map((b) => b.lane)).toEqual([0, 0])
  })

  it('empile deux séjours qui se chevauchent', () => {
    const bars = layoutStays(
      [
        { id: 'a', check_in: '2026-12-01', check_out: '2026-12-04' },
        { id: 'b', check_in: '2026-12-02', check_out: '2026-12-05' },
      ],
      week,
    )
    expect(bars.map((b) => b.lane)).toEqual([0, 1])
  })

  it('coupe les séjours qui débordent et ignore ceux hors période', () => {
    const bars = layoutStays(
      [
        { id: 'a', check_in: '2026-11-25', check_out: '2026-12-02' },
        { id: 'b', check_in: '2026-12-05', check_out: '2026-12-12' },
        { id: 'c', check_in: '2026-11-20', check_out: '2026-11-25' },
      ],
      week,
    )
    expect(bars.map((b) => [b.item.id, b.left, b.width, b.clippedStart, b.clippedEnd])).toEqual([
      ['a', 0, 2.5, true, false],
      ['b', 5.5, 1.5, false, true],
    ])
  })
})

describe('dayStatus', () => {
  it('distingue arrivées, départs et séjours en cours', () => {
    const stays = [
      { id: 'a', check_in: '2026-12-01', check_out: '2026-12-03' },
      { id: 'b', check_in: '2026-12-03', check_out: '2026-12-06' },
      { id: 'c', check_in: '2026-12-02', check_out: '2026-12-05' },
    ]
    const s = dayStatus(stays, '2026-12-03')
    expect([s.departures, s.arrivals, s.staying].map((l) => l.map((x) => x.id))).toEqual([['a'], ['b'], ['c']])
  })
})

describe('rangeTitle', () => {
  it('titre lisible', () => {
    expect(rangeTitle('month', '2026-12-15')).toBe('Décembre 2026')
    expect(rangeTitle('week', '2026-12-03')).toBe('30 nov. – 6 déc.')
    expect(rangeTitle('day', '2026-11-30')).toBe('Lundi 30 novembre')
  })
})
