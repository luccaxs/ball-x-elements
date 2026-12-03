// Configuração pronta para compilar em app mobile nativo com Capacitor:
// 1. npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
// 2. npm run build
// 3. npx cap add android  (ou ios)
// 4. npx cap sync && npx cap open android

const config = {
  appId: 'com.ballxelements.game',
  appName: 'Ball x Elements',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  android: {
    backgroundColor: '#12131c'
  },
  ios: {
    backgroundColor: '#12131c',
    contentInset: 'automatic'
  }
};

export default config;
