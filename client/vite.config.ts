import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    // Installable app ("Add to Home Screen"). Only the app shell (HTML, JS, CSS, fonts, icons)
    // is cached. API responses are never cached, so personal data is always fresh and is not
    // left on the device.
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "theme-init.js", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Beyond Borders: Study Abroad",
        short_name: "Beyond Borders",
        description: "Countries, scholarships, universities, applications and visas in one place.",
        theme_color: "#4f46e5",
        background_color: "#0b1020",
        display: "standalone",
        orientation: "portrait",
        start_url: "/dashboard",
        scope: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Only the Latin font files; other scripts download on demand if ever needed.
        globIgnores: ["**/*cyrillic*", "**/*greek*", "**/*vietnamese*"],
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
});
