import { NavLink } from 'react-router-dom'

const items = [
  { to: '/', label: 'Home', icon: '\u2302', end: true },
  { to: '/insights', label: 'Insights', icon: '\u25a3' },
  { to: '/settings', label: 'Settings', icon: '\u2699' },
  { to: '/add', label: 'Add', icon: '\u270e', extraClass: 'tab-add-link' },
]

function navClass(extraClass = '') {
  return ({ isActive }) => ['tab', extraClass, isActive ? 'active' : ''].filter(Boolean).join(' ')
}

export default function TabBar() {
  return (
    <nav className="tabbar" aria-label="Primary navigation">
      <div className="tabbar-inner">
        <div className="nav-brand">
          <span className="nav-logo" aria-hidden="true">
            $
          </span>
          <span>
            <strong>FinanceTracker</strong>
            <small>Money dashboard</small>
          </span>
        </div>

        {items.slice(0, 2).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={navClass(item.extraClass)}
          >
            <span className="tab-ico" aria-hidden="true">
              {item.icon}
            </span>
            {item.label}
          </NavLink>
        ))}

        <NavLink to="/add" className={({ isActive }) => `tab-add ${isActive ? 'active' : ''}`}>
          <span className="tab-add-icon" aria-hidden="true">
            +
          </span>
          <span className="tab-add-text">Add transaction</span>
        </NavLink>

        {items.slice(2).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={navClass(item.extraClass)}
          >
            <span className="tab-ico" aria-hidden="true">
              {item.icon}
            </span>
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
