/** Tests de validation du formulaire logement. */
import { describe, expect, it } from 'vitest'
import { validatePropertyInput } from './propertyUtils'

const base = { name: ' Studio ', address: '  ', color: '#0d9488', ical_airbnb_url: '', ical_booking_url: null, notes: '', drive_folder_id: '' }

describe('validatePropertyInput', () => {
  it('nettoie les champs vides en null', () => {
    const { input, error } = validatePropertyInput(base)
    expect(error).toBeNull()
    expect(input).toMatchObject({ name: 'Studio', address: null, ical_airbnb_url: null, notes: null })
  })
  it('exige un nom', () => {
    expect(validatePropertyInput({ ...base, name: ' ' }).error).toMatch(/nom/)
  })
  it('convertit webcal:// en https://', () => {
    expect(validatePropertyInput({ ...base, ical_airbnb_url: 'webcal://www.airbnb.fr/calendar/ical/1.ics' }).input.ical_airbnb_url).toBe(
      'https://www.airbnb.fr/calendar/ical/1.ics',
    )
  })
  it("garde l'identifiant du dossier Drive", () => {
    const url = 'https://drive.google.com/drive/folders/1rBEdznFEFQUelnROexnqGJlJALn4f8Yy?usp=sharing'
    expect(validatePropertyInput({ ...base, drive_folder_id: url }).input.drive_folder_id).toBe('1rBEdznFEFQUelnROexnqGJlJALn4f8Yy')
    expect(validatePropertyInput({ ...base, drive_folder_id: 'https://example.com' }).error).toMatch(/Drive/)
  })
  it('refuse un lien non https', () => {
    expect(validatePropertyInput({ ...base, ical_booking_url: 'pas un lien' }).error).toMatch(/https/)
  })
})
