/**
 * Validation du formulaire de réservation (sans React, testée unitairement).
 */
import type { BookingInput } from '../properties/api'

/** Valeurs brutes du formulaire (tout en texte, comme les champs HTML). */
export type BookingForm = {
  check_in: string
  check_out: string
  guest_name: string
  guests_count: string
  notes: string
}

/** Convertit et valide la saisie ; renvoie les données ou un message d'erreur. */
export function validateBookingForm(form: BookingForm): { input: BookingInput | null; error: string | null } {
  if (!form.check_in || !form.check_out) return { input: null, error: "Indique les dates d'arrivée et de départ." }
  if (form.check_out <= form.check_in) return { input: null, error: "Le départ doit être après l'arrivée." }
  const count = form.guests_count.trim() === '' ? null : Number(form.guests_count)
  if (count !== null && (!Number.isInteger(count) || count < 1)) return { input: null, error: 'Nombre de voyageurs invalide.' }
  return {
    input: {
      check_in: form.check_in,
      check_out: form.check_out,
      guest_name: form.guest_name.trim() || null,
      guests_count: count,
      notes: form.notes.trim() || null,
      status: 'confirmed',
    },
    error: null,
  }
}
