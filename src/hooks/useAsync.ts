/**
 * Petit hook de chargement de données : exécute une fonction asynchrone,
 * expose { data, error, loading } et une fonction reload().
 *
 * Évite d'ajouter une librairie (React Query…) pour un MVP de quelques écrans.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

type State<T> = { data: T | null; error: string | null; loading: boolean }

/**
 * @param fn  fonction qui renvoie les données ou lève une Error au message lisible
 * @param key clé texte : le chargement est relancé quand elle change (ex. l'id affiché)
 */
export function useAsync<T>(fn: () => Promise<T>, key: string): State<T> & { reload: () => void } {
  const [state, setState] = useState<State<T>>({ data: null, error: null, loading: true })
  const [version, setVersion] = useState(0)
  // Dernière version de fn, sans relancer le chargement à chaque rendu.
  const fnRef = useRef(fn)
  useEffect(() => {
    fnRef.current = fn
  })

  useEffect(() => {
    let cancelled = false
    fnRef.current().then(
      (data) => !cancelled && setState({ data, error: null, loading: false }),
      (e: unknown) =>
        !cancelled && setState({ data: null, error: e instanceof Error ? e.message : 'Erreur inconnue', loading: false }),
    )
    return () => {
      cancelled = true
    }
  }, [key, version])

  /** Relance le chargement (bouton « Réessayer », après une modification…). */
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true }))
    setVersion((v) => v + 1)
  }, [])

  return { ...state, reload }
}
