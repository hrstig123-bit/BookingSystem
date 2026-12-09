import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { navItems } from './nav'
import { InstallGuide } from '../InstallGuide'
import { useWorkspace } from '../../store/WorkspaceProvider'

/** Det, siderne kan bruge fra layoutet via useOutletContext. */
export type LayoutContext = { openInstallGuide: () => void }

const NAV_ICONS: Record<string, string> = {
  '/': 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z',
  '/kalender': 'M5 6.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1zM4 10.5h16M8.5 4v4M15.5 4v4',
  '/kunder': 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M15.5 4.3a3.5 3.5 0 0 1 0 6.4M17.5 14.7c1.7.7 2.8 2.5 3 5.3',
  '/beskeder': 'M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9.5L5 20.5V17H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  '/indstillinger':
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.3 1-1.8 3.1-1.6-.6a7 7 0 0 1-1.8 1l-.3 1.7h-3.6l-.3-1.7a7 7 0 0 1-1.8-1l-1.6.6-1.8-3.1 1.3-1a7 7 0 0 1 0-2.1l-1.3-1 1.8-3.1 1.6.6a7 7 0 0 1 1.8-1l.3-1.7h3.6l.3 1.7a7 7 0 0 1 1.8 1l1.6-.6 1.8 3.1-1.3 1a7 7 0 0 1 0 2.1z',
}

/** Menulinje nederst på telefonen – som i en app. Vises kun på små skærme (se index.css). */
function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Menu">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `bottom-nav__link${isActive ? ' bottom-nav__link--active' : ''}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d={NAV_ICONS[item.to]}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const { data } = useWorkspace()
  const openInstallGuide = useCallback(() => setInstallOpen(true), [])

  useEffect(() => {
    document.title = `Wokr — ${data.business.name}`
  }, [data.business.name])

  return (
    <div className="app-shell">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} onInstall={openInstallGuide} />

      {menuOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Luk menu"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <div className="app-main">
        <header className="topbar">
          <button
            type="button"
            className="menu-button"
            aria-label="Åbn menu"
            onClick={() => setMenuOpen(true)}
          >
            <span />
            <span />
            <span />
          </button>
          <p className="topbar__business">{data.business.name}</p>
        </header>
        <main className="page">
          <Outlet context={{ openInstallGuide } satisfies LayoutContext} />
        </main>
      </div>

      <BottomNav />
      {installOpen ? <InstallGuide onClose={() => setInstallOpen(false)} /> : null}
    </div>
  )
}
