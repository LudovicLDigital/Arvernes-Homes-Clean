/**
 * Frise multi-logements (vues Semaine et Mois) : une ligne par logement,
 * une colonne par jour, les séjours en barres colorées, les missions en pastilles.
 *
 * En vue Mois la frise est plus large que l'écran : elle défile horizontalement,
 * la colonne des logements reste fixe (sticky).
 */
import { Link } from 'react-router'
import type { Booking, Property } from '../../types/database'
import { localDayKey } from '../missions/missionUtils'
import type { CalendarMission } from './api'
import { daysOf, layoutStays } from './calendarUtils'

const LANE_HEIGHT = 26 // px par ligne de séjours
const ROW_PADDING = 22 // px : place pour les pastilles de mission sous les barres
const WEEKDAY = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/** Libellé court d'un séjour dans sa barre. */
function stayLabel(b: Booking): string {
  if (b.guest_name) return b.guest_name
  return b.source === 'airbnb' ? 'Airbnb' : b.source === 'booking' ? 'Booking' : 'Direct'
}

export function Timeline({
  range,
  properties,
  bookings,
  missions,
  today,
  wide,
}: {
  range: { start: string; end: string }
  properties: Property[]
  bookings: Booking[]
  missions: CalendarMission[]
  today: string
  /** Vue Mois : colonnes de largeur fixe + défilement horizontal */
  wide: boolean
}) {
  const days = daysOf(range)
  const n = days.length
  // Largeur de la zone des jours : 100 % en semaine, 2.5rem par jour en mois.
  const gridStyle = wide ? { width: `${n * 2.5}rem` } : { width: '100%' }
  const pct = (x: number) => `${(x / n) * 100}%`

  return (
    <div className="overflow-x-auto rounded-xl bg-white ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
      <div className="flex min-w-full" style={wide ? { width: `calc(6rem + ${n * 2.5}rem)` } : undefined}>
        {/* Colonne fixe des logements */}
        <div className="sticky left-0 z-10 w-24 shrink-0 border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="h-11 border-b border-zinc-200 dark:border-zinc-800" />
          {properties.map((p) => {
            const lanes = Math.max(1, ...layoutStays(bookings.filter((b) => b.property_id === p.id), range).map((b) => b.lane + 1))
            return (
              <Link
                key={p.id}
                to={`/logements/${p.id}`}
                className="flex items-center gap-1.5 border-b border-zinc-200 px-2 text-xs font-medium last:border-b-0 dark:border-zinc-800"
                style={{ height: lanes * LANE_HEIGHT + ROW_PADDING }}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                <span className="line-clamp-2">{p.name}</span>
              </Link>
            )
          })}
        </div>

        {/* Zone des jours */}
        <div className="relative flex-1" style={gridStyle}>
          {/* En-tête des jours */}
          <div className="flex h-11 border-b border-zinc-200 dark:border-zinc-800">
            {days.map((d) => {
              const weekday = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7
              const isToday = d === today
              return (
                <div key={d} className={`flex flex-1 flex-col items-center justify-center text-[11px] ${weekday >= 5 ? 'bg-zinc-50 dark:bg-zinc-950/40' : ''}`}>
                  <span className="text-zinc-400">{WEEKDAY[weekday]}</span>
                  <span className={`flex size-6 items-center justify-center rounded-full font-semibold ${isToday ? 'bg-accent-600 text-white' : ''}`}>
                    {Number(d.slice(8))}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Une ligne par logement */}
          {properties.map((p) => {
            const bars = layoutStays(bookings.filter((b) => b.property_id === p.id), range)
            const lanes = Math.max(1, ...bars.map((b) => b.lane + 1))
            const propMissions = missions.filter((m) => m.property_id === p.id)
            return (
              <div
                key={p.id}
                className="relative border-b border-zinc-200 last:border-b-0 dark:border-zinc-800"
                style={{ height: lanes * LANE_HEIGHT + ROW_PADDING }}
              >
                {/* Fond : week-ends + aujourd'hui */}
                <div className="absolute inset-0 flex">
                  {days.map((d) => {
                    const wd = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7
                    return (
                      <div
                        key={d}
                        className={`flex-1 border-r border-zinc-100 last:border-r-0 dark:border-zinc-800/60 ${wd >= 5 ? 'bg-zinc-50 dark:bg-zinc-950/40' : ''} ${d === today ? 'bg-accent-50 dark:bg-accent-700/10' : ''}`}
                      />
                    )
                  })}
                </div>
                {/* Séjours */}
                {bars.map((bar) => (
                  <Link
                    key={bar.item.id}
                    to={`/logements/${p.id}/reservations/${bar.item.id}`}
                    title={stayLabel(bar.item)}
                    className={`absolute flex items-center overflow-hidden px-1.5 text-[11px] font-semibold whitespace-nowrap text-white ${bar.clippedStart ? 'rounded-l-none' : 'rounded-l-md'} ${bar.clippedEnd ? 'rounded-r-none' : 'rounded-r-md'}`}
                    style={{
                      left: pct(bar.left),
                      width: pct(bar.width),
                      top: 4 + bar.lane * LANE_HEIGHT,
                      height: LANE_HEIGHT - 4,
                      backgroundColor: p.color,
                    }}
                  >
                    {stayLabel(bar.item)}
                  </Link>
                ))}
                {/* Missions : pastille sous les barres, le jour de la mission */}
                {propMissions.map((m) => {
                  const index = days.indexOf(localDayKey(m.scheduled_at))
                  if (index < 0) return null
                  const done = m.status === 'done'
                  const unassigned = !m.assignee_id
                  return (
                    <Link
                      key={m.id}
                      to={`/missions/${m.id}`}
                      aria-label={`Mission ${m.assignee?.full_name ?? 'non attribuée'}`}
                      className={`absolute flex h-4 items-center justify-center rounded text-[10px] leading-none ${
                        done
                          ? 'bg-accent-100 text-accent-700'
                          : unassigned
                            ? 'bg-red-100 text-red-700 ring-1 ring-red-300'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                      style={{ left: `calc(${pct(index)} + 2px)`, width: `calc(${pct(1)} - 4px)`, bottom: 3 }}
                    >
                      {done ? '✓' : '🧹'}
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
