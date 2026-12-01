import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@cer10ai/spectrum/fonts.css'
import '@cer10ai/spectrum/styles.css'
import '@cer10ai/spectrum/products/motif.css'
import '@cer10ai/motif-ui/styles.css'
import dark from '@cer10ai/spectrum/tokens/dark.json'
import light from '@cer10ai/spectrum/tokens/light.json'
import motif from '@cer10ai/spectrum/tokens/motif-dark.json'
import '../styles.css'
import './design.css'
import { DesignReference } from './DesignReference'
import type { TokenMap } from './tokens'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesignReference dark={dark as TokenMap} light={light as TokenMap} motif={motif as TokenMap} />
  </StrictMode>,
)
