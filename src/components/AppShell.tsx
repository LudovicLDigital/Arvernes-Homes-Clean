/**
 * Squelette des écrans connectés : en-tête + contenu + barre d'onglets en bas
 * (atteignable au pouce sur iPhone). Les onglets dépendent du rôle.
 */
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../features/auth/AuthContext'
import { tabsForRole } from './navigation'

export function AppShell() {
  const { profile } = useAuth()
  if (!profile) return null
  const tabs = tabsForRole(profile.role)

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
        <ul className="mx-auto flex max-w-3xl">
          {tabs.map((tab) => (
            <li key={tab.to} className="flex-1">
              <NavLink
                to={tab.to}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                    isActive ? 'text-accent-600' : 'text-zinc-500 dark:text-zinc-400'
                  }`
                }
              >
                <span aria-hidden className="text-xl leading-none">
                  {tab.icon}
                </span>
                {tab.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
