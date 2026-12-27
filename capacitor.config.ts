import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  // Reverse-domain id tied to the GitHub owner (s1po0).
  appId: 'io.github.s1po0.sipaneffects',
  appName: 'سیپان ئیفێکتس',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0B0714',
  },
}

export default config
