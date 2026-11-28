/**
 * Choix d'un nouveau mot de passe.
 * Affiché après un lien d'invitation ou de réinitialisation, et accessible
 * depuis le profil pour changer son mot de passe.
 */
import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { validatePassword } from './authUtils'

export function SetPasswordPage({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const invalid = validatePassword(password, confirm)
    if (invalid) {
      setError(invalid)
      return
    }
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError("Impossible d'enregistrer le mot de passe. Réessaie.")
    else onDone()
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <h1 className="text-2xl font-bold">Choisis ton mot de passe</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          label="Nouveau mot de passe"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          label="Confirmer"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <Button type="submit" busy={busy}>
          Enregistrer
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Annuler
          </Button>
        )}
      </form>
    </main>
  )
}
