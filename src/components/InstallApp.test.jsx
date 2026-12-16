import { afterEach, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import InstallApp from './InstallApp'
import Login from '../pages/Login'
import ProtectedRoute from './ProtectedRoute'

const auth = { user: null, loading: false }
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('react-router-dom', async (original) => ({
  ...await original(),
  Navigate: ({ to, state }) => <span>{to}|{state?.from}</span>,
}))

afterEach(() => {
  auth.user = null
  vi.unstubAllGlobals()
})

it.each([
  { userAgent: 'iPhone' },
  { userAgent: 'Safari', platform: 'MacIntel', maxTouchPoints: 5 },
])('shows Safari instructions on Apple mobile devices', (device) => {
  vi.stubGlobal('navigator', device)
  const html = renderToStaticMarkup(<InstallApp />)
  expect(html).toContain('Open as Web App')
  expect(html).not.toContain('Android')
  expect(html).not.toContain('phone-qr.png')
})

it('offers Chrome menu instructions without a native installation prompt', () => {
  vi.stubGlobal('navigator', { userAgent: 'Android' })
  const html = renderToStaticMarkup(<InstallApp />)
  expect(html).toContain('Install app')
  expect(html).toContain('Chrome')
  expect(html).not.toContain('Safari')
})

it('provides the phone QR code and a direct link on desktop', () => {
  vi.stubGlobal('navigator', { userAgent: 'Desktop' })
  const html = renderToStaticMarkup(<InstallApp />)
  expect(html).toContain('/phone-qr.png')
  expect(html).toContain('https://financetracker-56832.web.app/')
})

it.each(['/add', '/history', '/coach'])('returns to %s when signing in from an app shortcut', (path) => {
  const gate = renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}><ProtectedRoute /></MemoryRouter>,
  )
  expect(gate).toContain('/login|' + path)
  auth.user = { uid: 'test' }
  const login = renderToStaticMarkup(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: path } }]}><Login /></MemoryRouter>,
  )
  expect(login).toContain(path + '|')
})
