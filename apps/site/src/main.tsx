import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@cer10ai/spectrum/fonts.css'
import '@cer10ai/spectrum/styles.css'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
