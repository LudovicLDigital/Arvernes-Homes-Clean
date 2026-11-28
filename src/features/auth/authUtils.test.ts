/** Tests unitaires des utilitaires d'authentification. */
import { describe, expect, it } from 'vitest'
import { homePathForRole, loginErrorMessage, validatePassword } from './authUtils'

describe('validatePassword', () => {
  it('refuse un mot de passe trop court', () => {
    expect(validatePassword('abc', 'abc')).toMatch(/8 caractères/)
  })
  it('refuse une confirmation différente', () => {
    expect(validatePassword('motdepasse1', 'motdepasse2')).toMatch(/correspondent/)
  })
  it('accepte un mot de passe valide', () => {
    expect(validatePassword('motdepasse1', 'motdepasse1')).toBeNull()
  })
})

describe('loginErrorMessage', () => {
  it('traduit les identifiants invalides', () => {
    expect(loginErrorMessage('Invalid login credentials')).toBe('E-mail ou mot de passe incorrect.')
  })
  it('a un message par défaut', () => {
    expect(loginErrorMessage('???')).toBe('Connexion impossible. Réessaie.')
  })
})

describe('homePathForRole', () => {
  it('envoie l’admin au calendrier et le prestataire à ses missions', () => {
    expect(homePathForRole('admin')).toBe('/calendrier')
    expect(homePathForRole('cleaner')).toBe('/missions')
  })
})
