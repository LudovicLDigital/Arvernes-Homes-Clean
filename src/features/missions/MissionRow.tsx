/**
 * Ligne de mission dans une liste : heure, logement, type, prestataire, statut.
 */
import { Link } from 'react-router'
import type { MissionWithContext } from './api'
import { formatTime, KIND_LABEL, STATUS_LABEL } from './missionUtils'

const STATUS_STYLE = {
  todo: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
  in_progress: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  done: 'bg-accent-100 text-accent-700 dark:bg-accent-700/30 dark:text-accent-100',
} as const

export function MissionRow({ mission, showAssignee }: { mission: MissionWithContext; showAssignee: boolean }) {
  const unassigned = showAssignee && !mission.assignee
  const guests = mission.booking?.status === 'confirmed' ? mission.booking.guests_count : null
  return (
    <Link to={`/missions/${mission.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-zinc-50 dark:active:bg-zinc-800">
      <span className="w-12 shrink-0 text-sm font-semibold tabular-nums">{formatTime(mission.scheduled_at)}</span>
      <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: mission.property?.color ?? '#a1a1aa' }} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{mission.property?.name ?? 'Logement'}</p>
        <p className={`truncate text-sm ${unassigned ? 'font-medium text-red-600 dark:text-red-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
          {KIND_LABEL[mission.kind]}
          {guests ? ` · ${guests} pers.` : ''}
          {showAssignee && ` · ${mission.assignee?.full_name || 'À attribuer'}`}
        </p>
      </div>
      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[mission.status]}`}>{STATUS_LABEL[mission.status]}</span>
    </Link>
  )
}
