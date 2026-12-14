import { defineConfig } from "@playwright/test";

/**
 * Browser-Tests (Barrierefreiheit, Durchklick-Tests). Nutzt den installierten Microsoft Edge,
 * damit kein eigener Browser heruntergeladen werden muss. Erwartet einen laufenden Dev-Server (npm run dev).
 * Anmeldedaten eines lokalen Testkontos ohne 2FA-Pflicht über E2E_EMAIL / E2E_PASSWORD.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.env.E2E_CHANNEL ?? "msedge",
    locale: "de-DE",
    colorScheme: "dark",
  },
  projects: [
    { name: "setup", testMatch: /auth.setup.ts/ },
    { name: "desktop", dependencies: ["setup"], use: { viewport: { width: 1280, height: 900 } } },
    { name: "mobil", dependencies: ["setup"], use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
