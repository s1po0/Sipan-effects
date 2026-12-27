import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { useStudioStore } from './store/useStudioStore'
import './index.css'

if (import.meta.env.DEV) {
  ;(window as unknown as { __sipan?: typeof useStudioStore }).__sipan = useStudioStore
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
