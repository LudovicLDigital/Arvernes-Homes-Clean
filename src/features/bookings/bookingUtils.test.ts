/** Tests de validation du formulaire de réservation. */
import { describe, expect, it } from 'vitest'
import { validateBookingForm } from './bookingUtils'

const ok = { check_in: '2026-12-01', check_out: '2026-12-03', guest_name: ' Dupont ', guests_count: '2', notes: '' }

describe('validateBookingForm', () => {
  it('accepte une saisie valide et la nettoie', () => {
    expect(validateBookingForm(ok)).toEqual({
      input: { check_in: '2026-12-01', check_out: '2026-12-03', guest_name: 'Dupont', guests_count: 2, notes: null, status: 'confirmed' },
      error: null,
    })
  })
  it('refuse un départ avant ou égal à l’arrivée', () => {
    expect(validateBookingForm({ ...ok, check_out: '2026-12-01' }).error).toMatch(/après/)
  })
  it('refuse un nombre de voyageurs invalide', () => {
    expect(validateBookingForm({ ...ok, guests_count: '0' }).error).toMatch(/voyageurs/)
    expect(validateBookingForm({ ...ok, guests_count: '1.5' }).error).toMatch(/voyageurs/)
  })
  it('accepte un nombre de voyageurs vide', () => {
    expect(validateBookingForm({ ...ok, guests_count: '' }).input?.guests_count).toBeNull()
  })
})
