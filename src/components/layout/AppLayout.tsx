import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { useWorkspace } from '../../store/WorkspaceProvider'

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { data } = useWorkspace()

  useEffect(() => {
    document.title = `Wokr — ${data.business.name}`
  }, [data.business.name])

  return (
    <div className="app-shell">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />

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
          <Outlet />
        </main>
      </div>
    </div>
  )
}
