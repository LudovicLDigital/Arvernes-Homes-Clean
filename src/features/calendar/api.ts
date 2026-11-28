/**
 * Chargement des données du calendrier : logements, séjours et missions
 * qui touchent la période affichée (3 requêtes en parallèle).
 */
import { supabase } from '../../lib/supabase'
import type { Booking, Mission, Profile, Property } from '../../types/database'

export type CalendarMission = Pick<Mission, 'id' | 'property_id' | 'kind' | 'status' | 'scheduled_at' | 'assignee_id'> & {
  assignee: Pick<Profile, 'full_name'> | null
}

export type CalendarData = {
  properties: Property[]
  bookings: Booking[]
  missions: CalendarMission[]
}

/** Minuit local du jour AAAA-MM-JJ, en ISO UTC (bornes des missions). */
function localMidnightIso(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString()
}

/** Charge tout ce qui chevauche [start, end[ (dates AAAA-MM-JJ, end exclusive). */
export async function loadCalendar(range: { start: string; end: string }): Promise<CalendarData> {
  const [properties, bookings, missions] = await Promise.all([
    supabase.from('properties').select('*').eq('archived', false).order('name'),
    supabase
      .from('bookings')
      .select('*')
      .eq('status', 'confirmed')
      .lt('check_in', range.end) // arrive avant la fin…
      .gte('check_out', range.start) // … et repart le jour du début ou après (départs du jour inclus)
      .order('check_in'),
    supabase
      .from('missions')
      .select('id, property_id, kind, status, scheduled_at, assignee_id, assignee:profiles!missions_assignee_id_fkey(full_name)')
      .gte('scheduled_at', localMidnightIso(range.start))
      .lt('scheduled_at', localMidnightIso(range.end))
      .order('scheduled_at'),
  ])
  if (properties.error || bookings.error || missions.error) throw new Error('Impossible de charger le calendrier.')
  return {
    properties: properties.data,
    bookings: bookings.data,
    // Voir features/missions/api.ts : typage des jointures nommées.
    missions: missions.data as unknown as CalendarMission[],
  }
}
