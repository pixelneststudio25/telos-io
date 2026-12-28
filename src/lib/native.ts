import { Capacitor } from '@capacitor/core'

/** True only inside the installed Android app. */
export const isNative = (): boolean => Capacitor.isNativePlatform()
