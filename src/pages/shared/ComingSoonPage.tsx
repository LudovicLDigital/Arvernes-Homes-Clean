/**
 * Écran provisoire pour les onglets livrés dans les prochaines PR
 * (calendrier, logements, missions). Sera remplacé feature par feature.
 */
import { PageTitle } from '../../components/PageTitle'
import { EmptyState } from '../../components/ui/States'

export function ComingSoonPage({ title }: { title: string }) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
      <EmptyState title="Bientôt disponible">Cet écran arrive dans une prochaine mise à jour.</EmptyState>
    </>
  )
}
