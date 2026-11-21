import { redirect } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { needRules, requirements, serviceCategories } from "@/infra/db/schema";
import { conditionsSchema } from "@/domain/needs/rules";
import { describeConditions, PRIORITY_LABEL } from "@/domain/needs/describe";
import { PHASE_KEYS, PHASE_LABELS } from "@/domain/projects/catalog";

export const metadata = { title: "Regelwerk" };

export default async function RulesAdminPage() {
  const { user } = await getAppContext();
  if (!user.isPlatformAdmin) redirect("/dashboard");
  const rules = await withRequestContext({ userId: user.id }, (tx) =>
    tx
      .select({
        key: needRules.key,
        name: needRules.name,
        version: needRules.version,
        active: needRules.active,
        priority: needRules.priority,
        conditions: needRules.conditions,
        rationale: needRules.rationaleDe,
        category: serviceCategories.nameDe,
        // Wie oft wurde die Regel übernommen / verworfen? (über alle Projekte, nur Zahlen)
        accepted: sql<number>`(select count(*)::int from ${requirements} r where r.rule_id = ${needRules.id} and r.status <> 'dismissed')`,
        dismissed: sql<number>`(select count(*)::int from ${requirements} r where r.rule_id = ${needRules.id} and r.status = 'dismissed')`,
      })
      .from(needRules)
      .innerJoin(serviceCategories, eq(serviceCategories.id, needRules.serviceCategoryId))
      .orderBy(desc(needRules.active), needRules.priority, needRules.name),
  );

  const parsed = rules.map((r) => ({ ...r, cond: conditionsSchema.safeParse(r.conditions) }));
  const firstPhase = (r: (typeof parsed)[number]) => (r.cond.success ? r.cond.data.phase_in?.[0] : undefined);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-sm text-muted">Plattform-Administration</p>
        <h1 className="text-2xl">Regelwerk der Bedarfserkennung</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Quelle der Wahrheit ist <code className="text-text">db/rules/need-rules.json</code> im Repository. Änderungen dort werden mit
          <code className="text-text"> npm run db:rules</code> eingespielt und automatisch versioniert. Übernommene Anforderungen behalten die Version, mit der sie entstanden sind.
        </p>
      </header>
      {PHASE_KEYS.map((phase) => {
        const inPhase = parsed.filter((r) => firstPhase(r) === phase);
        if (!inPhase.length) return null;
        return (
          <section key={phase} className="card space-y-3">
            <h2 className="text-lg">{PHASE_LABELS[phase]}</h2>
            <ul className="divide-y divide-line">
              {inPhase.map((r) => (
                <li key={r.key} className={`grid gap-2 py-3 sm:grid-cols-[1fr_auto] ${r.active ? "" : "opacity-50"}`}>
                  <div>
                    <p className="text-sm text-text">
                      {r.name} <span className="text-xs text-muted">· {r.category} · {PRIORITY_LABEL[r.priority]} · v{r.version}{r.active ? "" : " · inaktiv"}</span>
                    </p>
                    <p className="mt-1 text-xs text-muted">Wenn: {r.cond.success ? describeConditions(r.cond.data).join(" · ") : "ungültige Bedingungen"}</p>
                    <p className="mt-1 text-xs text-muted">{r.rationale}</p>
                  </div>
                  <p className="text-xs text-muted tabular-nums sm:text-right">
                    {r.accepted} übernommen<br />{r.dismissed} verworfen
                  </p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
