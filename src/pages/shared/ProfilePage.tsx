/**
 * Profil : modifier son nom, changer son mot de passe, se déconnecter.
 */
import { useState, type FormEvent } from 'react'
import { PageTitle } from '../../components/PageTitle'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../features/auth/AuthContext'
import { SetPasswordPage } from '../../features/auth/SetPasswordPage'
import { supabase } from '../../lib/supabase'

const ROLE_LABEL = { admin: 'Manager', cleaner: 'Prestataire' } as const

export function ProfilePage() {
  const { profile, session, refreshProfile, signOut } = useAuth()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)

  if (!profile) return null

  if (changingPassword) {
    return (
      <SetPasswordPage
        onDone={() => {
          setChangingPassword(false)
          setMessage({ ok: true, text: 'Mot de passe modifié.' })
        }}
        onCancel={() => setChangingPassword(false)}
      />
    )
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!profile) return
    setBusy(true)
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', profile.id)
    setBusy(false)
    if (error) setMessage({ ok: false, text: "Enregistrement impossible. Réessaie." })
    else {
      setMessage({ ok: true, text: 'Enregistré.' })
      await refreshProfile()
    }
  }

  return (
    <>
      <PageTitle>Profil</PageTitle>
      <p className="mb-6 text-sm text-zinc-500 dark:text-zinc-400">
        {session?.user.email} · {ROLE_LABEL[profile.role]}
      </p>
      <form onSubmit={handleSave} className="flex flex-col gap-4">
        <TextField label="Nom affiché" value={name} onChange={(e) => setName(e.target.value)} />
        {message && (
          <p className={`text-sm ${message.ok ? 'text-accent-700 dark:text-accent-500' : 'text-red-600'}`}>
            {message.text}
          </p>
        )}
        <Button type="submit" busy={busy} disabled={name.trim() === profile.full_name}>
          Enregistrer
        </Button>
      </form>
      <div className="mt-10 flex flex-col gap-3">
        <Button variant="secondary" onClick={() => setChangingPassword(true)}>
          Changer de mot de passe
        </Button>
        <Button variant="danger" onClick={signOut}>
          Se déconnecter
        </Button>
      </div>
    </>
  )
}
