import { NavLink } from 'react-router-dom'
import { useWorkspace } from '../../store/WorkspaceProvider'
import { InstallMenuButton } from '../InstallGuide'
import { navItems } from './nav'


type SidebarProps = {
  open: boolean
  onNavigate: () => void
  onInstall: () => void
}

export function Sidebar({ open, onNavigate, onInstall }: SidebarProps) {
  const { logout } = useWorkspace()

  return (
    <aside className={`sidebar ${open ? 'sidebar--open' : ''}`}>
      <div className="sidebar__brand">
        <span className="sidebar__mark">W</span>
        <span className="sidebar__name">Wokr</span>
      </div>

      <nav className="sidebar__nav" aria-label="Primær navigation">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `sidebar__link${isActive ? ' sidebar__link--active' : ''}`
            }
            onClick={onNavigate}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar__bottom">
        <InstallMenuButton
          className="sidebar__logout"
          onOpen={() => {
            onNavigate()
            onInstall()
          }}
        />
        <button type="button" className="sidebar__logout" onClick={() => void logout()}>
          Log ud
        </button>
      </div>
    </aside>
  )
}
