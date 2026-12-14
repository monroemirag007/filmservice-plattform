import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Barrierefreiheit nach WCAG 2.1 AA (axe-core, dieselbe Prüfmaschine wie Lighthouse).
 * Schwere und kritische Verstöße lassen den Test scheitern; alle übrigen werden ausgegeben.
 */
async function audit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  const lines = result.violations.map(
    (v) => `${v.impact} · ${v.id} (${v.nodes.length}×): ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n    ")}`,
  );
  console.log(lines.length ? `\n${path}\n  ${lines.join("\n  ")}` : `  geprüft: ${path}`);
  const blocking = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), path).toEqual([]);
}

test.describe("öffentliche Seiten", () => {
  for (const path of ["/", "/login", "/register", "/forgot-password"]) {
    test(path, async ({ page }) => audit(page, path));
  }
});

test.describe("angemeldet", () => {
  test.skip(!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD, "E2E_EMAIL/E2E_PASSWORD nicht gesetzt");

  test.use({ storageState: "e2e/.auth/user.json" });

  test("Seiten der Produktion", async ({ page }) => {
    test.setTimeout(300_000);
    const pages = ["/dashboard", "/projects", "/services", "/providers", "/inquiries", "/settings/team", "/settings/security"];
    for (const path of pages) await audit(page, path);
    // Projektseiten des ersten sichtbaren Projekts
    await page.goto("/projects");
    const first = page.locator('a[href^="/projects/"]:not([href="/projects/new"])').first();
    if (await first.count()) {
      const href = (await first.getAttribute("href"))!;
      for (const sub of ["", "/needs", "/team", "/inquiries", "/edit"]) await audit(page, `${href}${sub}`);
    }
    // Detailseiten: erste Anforderung mit Anbietersuche, erster Anbieter, erste Vermittlung
    for (const [list, selector] of [
      ["/projects", "a:has-text(\"Anbieter finden\")"],
      ["/providers", "main a[href^=\"/providers/\"]"],
      ["/inquiries", "main a[href^=\"/inquiries/\"]"],
    ] as const) {
      await page.goto(list);
      if (list === "/projects" && (await first.count())) await page.goto(`${(await first.getAttribute("href"))!}/needs`);
      const link = page.locator(selector).first();
      if (await link.count()) await audit(page, (await link.getAttribute("href"))!);
    }
  });
});
