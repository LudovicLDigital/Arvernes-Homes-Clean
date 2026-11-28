/** Tests du parseur / générateur iCal et du plan de synchronisation. */
import { describe, expect, it } from 'vitest'
import { generateIcal, parseIcal, planSync, type ExistingBooking } from './ical'

// Extrait réaliste d'un flux Airbnb (lignes pliées, CRLF, blocage hôte).
const AIRBNB = [
  'BEGIN:VCALENDAR',
  'PRODID:-//Airbnb Inc//Hosting Calendar 1.0//EN',
  'BEGIN:VEVENT',
  'DTEND;VALUE=DATE:20261205',
  'DTSTART;VALUE=DATE:20261201',
  'UID:1418fb94e984-abc@airbnb.com',
  'DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMABC12',
  ' 3XY\\nPhone Number (Last 4 Digits): 1234',
  'SUMMARY:Reserved',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTEND;VALUE=DATE:20261220',
  'DTSTART;VALUE=DATE:20261215',
  'UID:blocked-1@airbnb.com',
  'SUMMARY:Airbnb (Not available)',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

const BOOKING = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:7d1d2c3e@booking.com
DTSTART;VALUE=DATE:20261210
DTEND;VALUE=DATE:20261212
SUMMARY:CLOSED - Not available
END:VEVENT
BEGIN:VEVENT
UID:broken@booking.com
DTSTART;VALUE=DATE:20261212
DTEND;VALUE=DATE:20261212
END:VEVENT
END:VCALENDAR`

describe('parseIcal', () => {
  it('lit les événements Airbnb, y compris les lignes pliées', () => {
    const events = parseIcal(AIRBNB)
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({
      uid: '1418fb94e984-abc@airbnb.com',
      start: '2026-12-01',
      end: '2026-12-05',
      summary: 'Reserved',
    })
    expect(events[0].description).toContain('HMABC123XY')
    expect(events[0].description).toContain('\nPhone')
  })

  it('ignore un événement sans durée', () => {
    expect(parseIcal(BOOKING).map((e) => e.uid)).toEqual(['7d1d2c3e@booking.com'])
  })

  it('accepte les dates avec heure', () => {
    const [e] = parseIcal('BEGIN:VEVENT\nUID:x\nDTSTART:20261201T150000Z\nDTEND:20261203T100000Z\nEND:VEVENT')
    expect([e.start, e.end]).toEqual(['2026-12-01', '2026-12-03'])
  })

  it('renvoie une liste vide pour un contenu qui n’est pas de l’iCal', () => {
    expect(parseIcal('<html>Erreur</html>')).toEqual([])
  })
})

describe('planSync', () => {
  const existing: ExistingBooking[] = [
    // Toujours dans le flux : mise à jour
    { id: 'b1', external_uid: '1418fb94e984-abc@airbnb.com', check_in: '2026-12-01', check_out: '2026-12-04', status: 'confirmed', notes: null },
    // Disparue du flux, à venir : annulée
    { id: 'b2', external_uid: 'gone@airbnb.com', check_in: '2026-12-08', check_out: '2026-12-10', status: 'confirmed', notes: null },
    // Disparue du flux mais passée : conservée
    { id: 'b3', external_uid: 'old@airbnb.com', check_in: '2026-10-01', check_out: '2026-10-03', status: 'confirmed', notes: null },
  ]

  it('importe les séjours, ignore les blocages Airbnb et annule les disparus', () => {
    const plan = planSync({ propertyId: 'p1', source: 'airbnb', events: parseIcal(AIRBNB), existing, today: '2026-11-28' })
    expect(plan.upserts).toHaveLength(1)
    expect(plan.upserts[0]).toMatchObject({
      property_id: 'p1',
      source: 'airbnb',
      check_in: '2026-12-01',
      check_out: '2026-12-05',
      notes: 'Code Airbnb : HMABC123XY',
    })
    expect(plan.cancelIds).toEqual(['b2'])
  })

  it('importe tout chez Booking (pas de distinction blocage / résa)', () => {
    const plan = planSync({ propertyId: 'p1', source: 'booking', events: parseIcal(BOOKING), existing: [], today: '2026-11-28' })
    expect(plan.upserts.map((u) => u.external_uid)).toEqual(['7d1d2c3e@booking.com'])
  })

  it('un flux vide annule toutes les réservations futures (attention aux flux en erreur)', () => {
    const plan = planSync({ propertyId: 'p1', source: 'airbnb', events: [], existing, today: '2026-11-28' })
    expect(plan.cancelIds).toEqual(['b1', 'b2'])
  })
})

describe('generateIcal', () => {
  it('produit un flux relisible par parseIcal, sans donnée personnelle', () => {
    const ics = generateIcal('Studio', [{ id: 'r1', check_in: '2026-12-01', check_out: '2026-12-03', source: 'manual' }], new Date('2026-11-28T10:00:00Z'))
    expect(ics).toContain('\r\nDTSTART;VALUE=DATE:20261201\r\n')
    expect(ics).toContain('DTSTAMP:20261128T100000Z')
    const [e] = parseIcal(ics)
    expect(e).toMatchObject({ uid: 'r1@arvernes-homes-clean', start: '2026-12-01', end: '2026-12-03' })
  })
})
