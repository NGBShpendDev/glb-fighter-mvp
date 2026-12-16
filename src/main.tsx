import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Dev-only handle for automated visual checks (scripts drive the store directly).
if (import.meta.env.DEV) {
  void import('./store/gameStore').then(({ useGameStore }) => {
    ;(window as unknown as { __game?: typeof useGameStore }).__game = useGameStore
  })
}
