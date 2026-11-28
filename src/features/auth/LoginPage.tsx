/**
 * Écran de connexion : e-mail + mot de passe.
 *
 * Pourquoi pas un « lien magique » par e-mail ? Sur iPhone, le lien s'ouvre
 * dans Safari et non dans la PWA installée : l'utilisateur ne serait pas
 * connecté dans l'app. Le mot de passe évite ce piège (et les quotas d'e-mails
 * du plan gratuit Supabase).
 */
import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { loginErrorMessage } from './authUtils'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    // En cas de succès, AuthProvider reçoit la session et l'app change d'écran.
    if (error) setError(loginErrorMessage(error.message))
    setBusy(false)
  }

  /** Envoie un e-mail de réinitialisation (lien vers l'écran « nouveau mot de passe »). */
  async function handleForgot() {
    if (!email.trim()) {
      setError("Saisis d'abord ton e-mail.")
      return
    }
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    })
    setBusy(false)
    if (error) setError('Envoi impossible. Réessaie plus tard.')
    else setInfo('Si ce compte existe, un e-mail vient de partir.')
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-6">
      <div className="text-center">
        <img src="/icon.svg" alt="" className="mx-auto mb-4 size-16" />
        <h1 className="text-2xl font-bold">Arvernes Homes Clean</h1>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          label="E-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Mot de passe"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {info && <p className="text-sm text-accent-700 dark:text-accent-500">{info}</p>}
        <Button type="submit" busy={busy}>
          Se connecter
        </Button>
        <button
          type="button"
          onClick={handleForgot}
          disabled={busy}
          className="min-h-12 text-sm text-zinc-500 underline-offset-4 active:underline"
        >
          Mot de passe oublié
        </button>
      </form>
    </main>
  )
}
