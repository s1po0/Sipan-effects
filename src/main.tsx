import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { useGameStore } from './store/useGameStore'
import './index.css'

if (import.meta.env.DEV) {
  ;(window as unknown as { __newroz?: typeof useGameStore }).__newroz = useGameStore
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
