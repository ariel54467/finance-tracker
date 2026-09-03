import { NavLink } from 'react-router-dom'

// Five slots is the most the mobile bar holds comfortably. Debts and History are
// reached from their cards on Home rather than competing for a tab.
const LEFT = [
  { to: '/', label: 'Home', icon: '⌂', end: true },
  { to: '/insights', label: 'Insights', icon: '▣' },
]

const RIGHT = [
  { to: '/coach', label: 'Coach', icon: '✦' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
]

function navClass(extraClass = '') {
  return ({ isActive }) => ['tab', extraClass, isActive ? 'active' : ''].filter(Boolean).join(' ')
}

function Tab({ item }) {
  return (
    <NavLink to={item.to} end={item.end} className={navClass(item.extraClass)}>
      <span className="tab-ico" aria-hidden="true">
        {item.icon}
      </span>
      {item.label}
    </NavLink>
  )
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

        {LEFT.map((item) => (
          <Tab key={item.to} item={item} />
        ))}

        <NavLink to="/add" className={({ isActive }) => `tab-add ${isActive ? 'active' : ''}`}>
          <span className="tab-add-icon" aria-hidden="true">
            +
          </span>
          <span className="tab-add-text">Add transaction</span>
        </NavLink>

        {RIGHT.map((item) => (
          <Tab key={item.to} item={item} />
        ))}
      </div>
    </nav>
  )
}
