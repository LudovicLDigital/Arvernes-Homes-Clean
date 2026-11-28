/**
 * Vue Jour : pour chaque logement, qui part, qui arrive, qui reste,
 * et les missions du jour avec heure et prestataire.
 */
import { Link } from 'react-router'
import { Card } from '../../components/ui/Card'
import type { Booking, Property } from '../../types/database'
import { formatTime, KIND_LABEL } from '../missions/missionUtils'
import type { CalendarMission } from './api'
import { dayStatus } from './calendarUtils'

/** Nom à afficher pour un séjour. */
function who(b: Booking): string {
  const name = b.guest_name ?? (b.source === 'airbnb' ? 'Voyageur Airbnb' : b.source === 'booking' ? 'Voyageur Booking' : 'Voyageur')
  return b.guests_count ? `${name} (${b.guests_count})` : name
}

export function DayView({
  day,
  properties,
  bookings,
  missions,
}: {
  day: string
  properties: Property[]
  bookings: Booking[]
  missions: CalendarMission[]
}) {
  return (
    <div className="flex flex-col gap-3">
      {properties.map((p) => {
        const s = dayStatus(
          bookings.filter((b) => b.property_id === p.id),
          day,
        )
        const ms = missions.filter((m) => m.property_id === p.id)
        const free = !s.arrivals.length && !s.departures.length && !s.staying.length
        const line = (label: string, b: Booking, tone: string) => (
          <Link key={`${label}-${b.id}`} to={`/logements/${p.id}/reservations/${b.id}`} className="flex gap-2 py-0.5 text-sm">
            <span className={`w-16 shrink-0 font-semibold ${tone}`}>{label}</span>
            <span className="truncate">{who(b)}</span>
          </Link>
        )
        return (
          <Card key={p.id}>
            <div className="px-4 py-3">
              <Link to={`/logements/${p.id}`} className="mb-1 flex items-center gap-2 font-semibold">
                <span className="size-3 rounded-full" style={{ backgroundColor: p.color }} />
                {p.name}
              </Link>
              {free && <p className="text-sm text-zinc-500 dark:text-zinc-400">Libre</p>}
              {s.departures.map((b) => line('Départ', b, 'text-amber-700 dark:text-amber-400'))}
              {s.arrivals.map((b) => line('Arrivée', b, 'text-accent-700 dark:text-accent-500'))}
              {s.staying.map((b) => line('Occupé', b, 'text-zinc-500'))}
            </div>
            {ms.map((m) => (
              <Link key={m.id} to={`/missions/${m.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm active:bg-zinc-50 dark:active:bg-zinc-800">
                <span className="w-12 font-semibold tabular-nums">{formatTime(m.scheduled_at)}</span>
                <span className="flex-1 truncate">
                  {m.status === 'done' ? '✓ ' : '🧹 '}
                  {KIND_LABEL[m.kind]} ·{' '}
                  <span className={m.assignee ? '' : 'font-medium text-red-600 dark:text-red-400'}>
                    {m.assignee?.full_name || 'Non attribuée'}
                  </span>
                </span>
              </Link>
            ))}
          </Card>
        )
      })}
    </div>
  )
}
