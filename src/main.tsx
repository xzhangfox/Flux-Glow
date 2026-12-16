import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './context/ThemeContext'
import { SkyBackdrop } from './components/sky/SkyBackdrop'
import { restoreAccount } from './lib/account'

// (who is signed in: only the Gemini auto edit needs it, so nothing waits for it)
void restoreAccount()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <div className="global-bg" />
      <SkyBackdrop />
      <App />
    </ThemeProvider>
  </StrictMode>,
)
