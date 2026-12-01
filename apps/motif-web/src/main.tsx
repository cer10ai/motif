import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import '@cer10ai/spectrum/fonts.css'
import '@cer10ai/spectrum/styles.css'
import '@cer10ai/spectrum/products/motif.css'
import '@cer10ai/motif-ui/styles.css'
import './styles.css'

registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
