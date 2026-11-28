/** Tests : un prestataire ne doit pas voir les onglets d'administration. */
import { describe, expect, it } from 'vitest'
import { tabsForRole } from './navigation'

describe('tabsForRole', () => {
  it('prestataire : seulement missions + profil', () => {
    expect(tabsForRole('cleaner').map((t) => t.to)).toEqual(['/missions', '/profil'])
  })
  it('admin : tous les onglets', () => {
    expect(tabsForRole('admin').map((t) => t.to)).toEqual(['/calendrier', '/missions', '/logements', '/equipe', '/profil'])
  })
})
