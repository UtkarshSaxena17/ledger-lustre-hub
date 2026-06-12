import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.ledgerlustre.app",
  appName: "Ledger Lustre",
  webDir: "dist",

  // Android-specific WebView settings
  android: {
    // Allow mixed content for API calls from the WebView
    allowMixedContent: true,
    // Use the newer Chrome-based WebView
    useLegacyBridge: false,
  },

  // Plugin configuration
  plugins: {
    // Status bar appearance inside the WebView
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#ffffff",
    },
    // Splash screen while the WebView loads
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: "#ffffff",
      showSpinner: false,
    },
  },

  // Development server for live-reload (uncomment during dev)
  // server: {
  //   url: "http://192.168.31.118:8080",
  //   cleartext: true,
  // },
};

export default config;
