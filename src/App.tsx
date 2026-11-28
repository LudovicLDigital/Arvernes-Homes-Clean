/**
 * Racine de l'app : vérifie la configuration, l'état de connexion,
 * puis aiguille vers les écrans selon le rôle.
 */
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { Button } from './components/ui/Button'
import { ErrorState, LoadingState } from './components/ui/States'
import { useAuth } from './features/auth/AuthContext'
import { LoginPage } from './features/auth/LoginPage'
import { homePathForRole } from './features/auth/authUtils'
import { RequireRole } from './features/auth/RequireRole'
import { SetPasswordPage } from './features/auth/SetPasswordPage'
import { missingEnv } from './lib/env'
import { BookingFormPage } from './features/bookings/BookingFormPage'
import { MissionDetailPage } from './features/missions/MissionDetailPage'
import { MissionFormPage } from './features/missions/MissionFormPage'
import { MissionsPage } from './features/missions/MissionsPage'
import { PropertiesPage } from './features/properties/PropertiesPage'
import { PropertyDetailPage } from './features/properties/PropertyDetailPage'
import { PropertyFormPage } from './features/properties/PropertyFormPage'
import { TeamPage } from './pages/admin/TeamPage'
import { ComingSoonPage } from './pages/shared/ComingSoonPage'
import { ProfilePage } from './pages/shared/ProfilePage'

export default function App() {
  const missing = missingEnv()
  if (missing.length > 0) {
    return <ErrorState message={`Configuration manquante : ${missing.join(', ')} (voir README).`} />
  }
  return <AuthGate />
}

/** Choisit l'écran selon l'état d'authentification. */
function AuthGate() {
  const { loading, session, profile, error, mustSetPassword, setMustSetPassword, signOut } = useAuth()

  if (loading) return <LoadingState fullScreen />
  if (!session) return <LoginPage />
  if (mustSetPassword) return <SetPasswordPage onDone={() => setMustSetPassword(false)} />
  if (!profile) {
    return (
      <div className="flex min-h-dvh items-center">
        <ErrorState
          message={error ?? 'Profil introuvable.'}
          action={
            <Button variant="secondary" onClick={signOut} className="max-w-xs">
              Se déconnecter
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to={homePathForRole(profile.role)} replace />} />
          <Route path="missions">
            <Route index element={<MissionsPage />} />
            <Route path=":id" element={<MissionDetailPage />} />
            <Route element={<RequireRole role="admin" />}>
              <Route path="nouvelle" element={<MissionFormPage />} />
              <Route path=":id/modifier" element={<MissionFormPage />} />
            </Route>
          </Route>
          <Route path="profil" element={<ProfilePage />} />
          <Route
            path="calendrier"
            element={
              <RequireRole role="admin">
                <ComingSoonPage title="Calendrier" />
              </RequireRole>
            }
          />
          <Route path="logements" element={<RequireRole role="admin" />}>
            <Route index element={<PropertiesPage />} />
            <Route path="nouveau" element={<PropertyFormPage />} />
            <Route path=":id" element={<PropertyDetailPage />} />
            <Route path=":id/modifier" element={<PropertyFormPage />} />
            <Route path=":id/reservations/nouvelle" element={<BookingFormPage />} />
            <Route path=":id/reservations/:bookingId" element={<BookingFormPage />} />
          </Route>
          <Route
            path="equipe"
            element={
              <RequireRole role="admin">
                <TeamPage />
              </RequireRole>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
