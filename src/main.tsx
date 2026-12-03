import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './context/ThemeContext'
import { SkyBackdrop } from './components/sky/SkyBackdrop'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <div className="global-bg" />
      <SkyBackdrop />
      <App />
    </ThemeProvider>
  </StrictMode>,
)
