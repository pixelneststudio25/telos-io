import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import './styles/app.css'
import './lib/backgroundPref'
import { LazyMotion } from 'motion/react'
import { AppShell } from './app/AppShell'
import { startInstallCapture } from './lib/install'
import { isNative } from './lib/native'

// The browser offers installation once, early. Listen before anything renders so the offer is never missed.
startInstallCapture()
if (isNative()) void import('./lib/nativeShell').then((s) => s.startNativeShell())

createRoot(document.getElementById('root')!).render(<StrictMode>
    <LazyMotion features={() => import('./motion/features').then((r) => r.default)} strict>
      <AppShell askSetup />
    </LazyMotion>
  </StrictMode>)
