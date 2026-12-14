import { test as setup } from "@playwright/test";

export const AUTH_FILE = "e2e/.auth/user.json";

/** Einmal anmelden und die Sitzung für alle angemeldeten Tests speichern (schont das Login-Rate-Limit). */
setup("anmelden", async ({ page }) => {
  setup.skip(!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD, "E2E_EMAIL/E2E_PASSWORD nicht gesetzt");
  await page.goto("/login");
  await page.getByLabel("E-Mail").fill(process.env.E2E_EMAIL!);
  await page.getByLabel("Passwort", { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await page.waitForURL(/\/dashboard|\/projects/);
  await page.context().storageState({ path: AUTH_FILE });
});
