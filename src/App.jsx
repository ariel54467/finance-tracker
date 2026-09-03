import { Outlet, Route, Routes } from 'react-router-dom'
import './App.css'
import ProtectedRoute from './components/ProtectedRoute'
import TabBar from './components/TabBar'
import { DataProvider } from './context/DataContext'
import Login from './pages/Login'
import Home from './pages/Home'
import AddTransaction from './pages/AddTransaction'
import Insights from './pages/Insights'
import Settings from './pages/Settings'

function AppLayout() {
  return (
    <DataProvider>
      <div className="app-shell">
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
        <Route path="/insights" element={<Insights />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
    </Routes>
  )
}
