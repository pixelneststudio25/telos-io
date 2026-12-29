import pkg from '../../package.json'

declare const __BUILD_NUMBER__: number

/** Matches Android's version for an APK build; otherwise the one in package.json. */
export const APP_VERSION: string = __BUILD_NUMBER__ > 0 ? `1.0.${__BUILD_NUMBER__}` : pkg.version
