import { registerPlugin } from '@capacitor/core'

export const Power = registerPlugin<{
  status(): Promise<{ unrestricted: boolean; maker: string }>
  openAppSettings(): Promise<void>
}>('Power')

/** Menu names differ between Android versions, so these say what to look for. */
export function batterySteps(maker: string): string[] {
  const m = maker.toLowerCase()
  const common = 'Open Battery (or App battery usage) and choose Unrestricted, or “Don’t optimise”.'
  if (/tecno|infinix|itel|transsion/.test(m)) return [common, 'In Phone Master or Settings, find Auto-start and allow Telos.', 'Open recent apps and lock Telos so clearing apps leaves it alone.']
  if (/gionee/.test(m)) return [common, 'Look for Auto-start or Background apps in Settings or the phone manager, and allow Telos.', 'Open recent apps and lock Telos, if your phone offers it.']
  if (/xiaomi|redmi|poco/.test(m)) return [common, 'Turn on Autostart for Telos.']
  if (/samsung/.test(m)) return [common, 'Under Battery, make sure Telos is not listed as a sleeping app.']
  return [common, 'If your phone has Auto-start settings, allow Telos there.']
}
