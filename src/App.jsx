import { lazy, Suspense } from 'react'
import { useAuth } from './context/AuthContext'
import { Outlet, Route, Routes } from 'react-router-dom'
import './App.css'
import ProtectedRoute from './components/ProtectedRoute'
import TabBar from './components/TabBar'
import OfflineBar from './components/OfflineBar'
import { DataProvider } from './context/DataContext'
import Login from './pages/Login'
const Home = lazy(() => import('./pages/Home'))
const AddTransaction = lazy(() => import('./pages/AddTransaction'))
const Insights = lazy(() => import('./pages/Insights'))
const Debts = lazy(() => import('./pages/Debts'))
const History = lazy(() => import('./pages/History'))
const Savings = lazy(() => import('./pages/Savings'))
const Coach = lazy(() => import('./pages/Coach'))
const Settings = lazy(() => import('./pages/Settings'))

function AppLayout() {
  const { user } = useAuth()
  return (
    <DataProvider key={user.uid}>
      <div className="app-shell">
        {/* Without this, reaching the page means tabbing through every nav item
            first, on every page. Visible only once it has focus. */}
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <OfflineBar />
        <TabBar />
        <main className="app-content" id="main">
          <Suspense fallback={<div className="center-screen"><div className="spinner" /></div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </DataProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Home />} />
        <Route path="/add" element={<AddTransaction />} />
        {/* Same form in edit mode — see AddTransaction. */}
        <Route path="/edit/:id" element={<AddTransaction />} />
        <Route path="/insights" element={<Insights />} />
        <Route path="/debts" element={<Debts />} />
        <Route path="/history" element={<History />} />
        <Route path="/savings" element={<Savings />} />
        <Route path="/coach" element={<Coach />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
    </Routes>
  )
}
