import { Outlet, Route, Routes } from 'react-router-dom'
import './App.css'
import ProtectedRoute from './components/ProtectedRoute'
import TabBar from './components/TabBar'
import OfflineBar from './components/OfflineBar'
import { DataProvider } from './context/DataContext'
import Login from './pages/Login'
import Home from './pages/Home'
import AddTransaction from './pages/AddTransaction'
import Insights from './pages/Insights'
import Debts from './pages/Debts'
import History from './pages/History'
import Savings from './pages/Savings'
import Coach from './pages/Coach'
import Settings from './pages/Settings'

function AppLayout() {
  return (
    <DataProvider>
      <div className="app-shell">
        <OfflineBar />
        <TabBar />
        <main className="app-content">
          <Outlet />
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
