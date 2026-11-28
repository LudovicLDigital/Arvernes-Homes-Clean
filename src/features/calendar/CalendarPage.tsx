/**
 * Calendrier (admin) : tous les logements d'un coup, en vue Jour / Semaine / Mois.
 * Navigation précédent / suivant / aujourd'hui, filtre par logement.
 * La vue et la date sont gardées dans l'URL (?vue=mois&date=2026-12-01) :
 * le bouton retour d'iOS revient au même endroit.
 */
import { useSearchParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { ErrorState, EmptyState, LoadingState } from '../../components/ui/States'
import { ButtonLink } from '../../components/ui/Button'
import { useAsync } from '../../hooks/useAsync'
import { todayIso } from '../../lib/dates'
import { loadCalendar } from './api'
import { rangeFor, rangeTitle, shiftAnchor, type CalendarView } from './calendarUtils'
import { DayView } from './DayView'
import { Timeline } from './Timeline'

const VIEWS: { value: CalendarView; label: string; param: string }[] = [
  { value: 'day', label: 'Jour', param: 'jour' },
  { value: 'week', label: 'Semaine', param: 'semaine' },
  { value: 'month', label: 'Mois', param: 'mois' },
]

export function CalendarPage() {
  const [params, setParams] = useSearchParams()
  const today = todayIso()
  const view = VIEWS.find((v) => v.param === params.get('vue'))?.value ?? 'week'
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : today
  const propertyFilter = params.get('logement') ?? ''
  const range = rangeFor(view, anchor)

  const { data, error, loading, reload } = useAsync(() => loadCalendar(range), `${range.start}_${range.end}`)

  /** Met à jour un ou plusieurs paramètres de l'URL. */
  function update(next: Partial<{ vue: CalendarView; date: string; logement: string }>) {
    const p = new URLSearchParams(params)
    if (next.vue) p.set('vue', VIEWS.find((v) => v.value === next.vue)!.param)
    if (next.date) p.set('date', next.date)
    if (next.logement !== undefined) {
      if (next.logement) p.set('logement', next.logement)
      else p.delete('logement')
    }
    setParams(p, { replace: true })
  }

  const properties = data?.properties.filter((p) => !propertyFilter || p.id === propertyFilter) ?? []

  return (
    <>
      {/* Titre + navigation */}
      <div className="mb-3 flex items-center gap-2">
        <h1 className="flex-1 truncate text-xl font-bold">{rangeTitle(view, anchor)}</h1>
        <button aria-label="Précédent" onClick={() => update({ date: shiftAnchor(view, anchor, -1) })} className="size-11 rounded-full text-xl active:bg-zinc-200 dark:active:bg-zinc-800">
          ‹
        </button>
        <button onClick={() => update({ date: today })} className="h-11 rounded-full px-3 text-sm font-semibold text-accent-700 active:bg-zinc-200 dark:text-accent-500 dark:active:bg-zinc-800">
          Auj.
        </button>
        <button aria-label="Suivant" onClick={() => update({ date: shiftAnchor(view, anchor, 1) })} className="size-11 rounded-full text-xl active:bg-zinc-200 dark:active:bg-zinc-800">
          ›
        </button>
      </div>

      {/* Choix de la vue */}
      <div role="tablist" className="mb-3 grid grid-cols-3 rounded-xl bg-zinc-200 p-1 dark:bg-zinc-800">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            role="tab"
            aria-selected={view === v.value}
            onClick={() => update({ vue: v.value })}
            className={`min-h-10 rounded-lg text-sm font-semibold ${view === v.value ? 'bg-white shadow-sm dark:bg-zinc-950' : 'text-zinc-600 dark:text-zinc-400'}`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Filtre logement (seulement s'il y en a plusieurs) */}
      {data && data.properties.length > 1 && (
        <select
          aria-label="Logement affiché"
          value={propertyFilter}
          onChange={(e) => update({ logement: e.target.value })}
          className="mb-3 min-h-11 w-full appearance-none rounded-xl bg-white px-4 text-sm ring-1 ring-zinc-300 dark:bg-zinc-900 dark:ring-zinc-700"
        >
          <option value="">Tous les logements</option>
          {data.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}

      {loading && !data && <LoadingState />}
      {error && <ErrorState message={error} action={<Button variant="secondary" onClick={reload}>Réessayer</Button>} />}
      {data && data.properties.length === 0 && (
        <EmptyState title="Aucun logement" action={<ButtonLink to="/logements/nouveau">Ajouter un logement</ButtonLink>}>
          Le calendrier affichera les séjours et missions de tes logements.
        </EmptyState>
      )}
      {data && properties.length > 0 && (
        <div className={loading ? 'opacity-60 transition-opacity' : ''}>
          {view === 'day' ? (
            <DayView day={anchor} properties={properties} bookings={data.bookings} missions={data.missions} />
          ) : (
            <Timeline range={range} properties={properties} bookings={data.bookings} missions={data.missions} today={today} wide={view === 'month'} />
          )}
          {view !== 'day' && (
            <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
              🧹 mission à faire · ✓ terminée · rouge = non attribuée. Touche un séjour ou une mission pour l'ouvrir.
            </p>
          )}
        </div>
      )}
    </>
  )
}
