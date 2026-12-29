import { useEffect } from 'react'
import { holdBoot, releaseBoot } from '../lib/bootScreen'

/** Drives the loading screen in index.html: one continuous screen from the first frame to the app. */
export function Splash({ visible }: { visible: boolean }) {
  useEffect(() => { if (visible) holdBoot('launch'); else releaseBoot('launch') }, [visible])
  return null
}
