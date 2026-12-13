import { NavLink } from 'react-router-dom'

import { ChartColumn, HandCoins, History, House, PiggyBank, Settings, Sparkles } from 'lucide-react'

const LEFT = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/insights', label: 'Insights', icon: ChartColumn },
  { to: '/history', label: 'History', icon: History, extraClass: 'desktop-tab' },
  { to: '/savings', label: 'Savings', icon: PiggyBank, extraClass: 'desktop-tab' },
  { to: '/debts', label: 'Debts', icon: HandCoins, extraClass: 'desktop-tab' },
]

const RIGHT = [
  { to: '/coach', label: 'Coach', icon: Sparkles },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function navClass(extraClass = '') {
  return ({ isActive }) => ['tab', extraClass, isActive ? 'active' : ''].filter(Boolean).join(' ')
}

function Tab({ item }) {
  return (
    <NavLink to={item.to} end={item.end} className={navClass(item.extraClass)}>
      <item.icon size={20} strokeWidth={1.85} aria-hidden="true" />
      {item.label}
    </NavLink>
  )
}

export default function TabBar() {
  return (
    <nav className="tabbar" aria-label="Primary navigation">
      <div className="tabbar-inner">
        <div className="nav-brand">
          <img src="/favicon.svg" width="36" alt="" />
          <span>
            <strong>FinanceTracker</strong>
            <small>Money dashboard</small>
          </span>
        </div>

        {LEFT.map((item) => (
          <Tab key={item.to} item={item} />
        ))}

        <NavLink aria-label="Add transaction" to="/add" className={({ isActive }) => `tab-add ${isActive ? 'active' : ''}`}>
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
