import type { CapacitorConfig } from '@capacitor/cli'

// Android app (sideloaded APK). The web build is bundled inside the APK (dist-app/, built with base './'),
// so Graphite works fully offline; the only network use is Uplink update checks.
const config: CapacitorConfig = {
  appId: 'com.greywolf.graphite',
  appName: 'Graphite',
  webDir: 'dist-app',
  backgroundColor: '#141619',
  android: { backgroundColor: '#141619', allowMixedContent: false, captureInput: false, webContentsDebuggingEnabled: false },
  plugins: {
    SplashScreen: { launchShowDuration: 600, launchAutoHide: true, backgroundColor: '#141619', showSpinner: false, androidScaleType: 'CENTER_CROP', splashFullScreen: false, splashImmersive: false },
    StatusBar: { backgroundColor: '#141619', style: 'DARK', overlaysWebView: false },
  },
}
export default config
