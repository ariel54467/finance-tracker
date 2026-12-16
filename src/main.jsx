import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/dm-sans'
import './index.css'
import App from './App.jsx'
import { InstallProvider } from './components/InstallApp'
import { AuthProvider } from './context/AuthContext'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <InstallProvider>
          <App />
        </InstallProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
