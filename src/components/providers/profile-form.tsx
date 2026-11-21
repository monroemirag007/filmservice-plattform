"use client";
import { useActionState, useState } from "react";
import { COUNTRY_CODES, PROJECT_TYPES, countryName } from "@/domain/projects/catalog";

type Category = { id: string; name: string; children: { id: string; name: string }[] };
export type ProfileValues = {
  displayName: string;
  description: string;
  website: string;
  contactEmail: string;
  contactPhone: string;
  contactFormUrl: string;
  services: { categoryId: string; note: string; projectTypes: string[] }[];
  regions: { countryCode: string; region: string; remotePossible: boolean }[];
  qualifications: { title: string; issuer: string; validUntil: string; evidenceUrl: string }[];
};
type ActionFn = (s: { error?: string; ok?: string } | undefined, f: FormData) => Promise<{ error?: string; ok?: string } | undefined>;

export const EMPTY_PROFILE: ProfileValues = {
  displayName: "",
  description: "",
  website: "",
  contactEmail: "",
  contactPhone: "",
  contactFormUrl: "",
  services: [],
  regions: [{ countryCode: "DE", region: "", remotePossible: false }],
  qualifications: [],
};

export function ProviderProfileForm({
  action,
  initial,
  categories,
  providerId,
  submitLabel,
}: {
  action: ActionFn;
  initial: ProfileValues;
  categories: Category[];
  providerId?: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [v, setV] = useState<ProfileValues>(initial);
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((s) => ({ ...s, [k]: val }));
  const has = (id: string) => v.services.some((s) => s.categoryId === id);
  const toggleService = (id: string) =>
    set("services", has(id) ? v.services.filter((s) => s.categoryId !== id) : [...v.services, { categoryId: id, note: "", projectTypes: [] }]);
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm transition ${active ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-text"}`;

  return (
    <form action={formAction} className="space-y-8">
      <input type="hidden" name="payload" value={JSON.stringify(v)} />
      {providerId && <input type="hidden" name="providerId" value={providerId} />}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      {state?.ok && <p className="notice" role="status">{state.ok}</p>}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="p-name">Name *</label>
          <input id="p-name" className="input" maxLength={200} value={v.displayName} onChange={(e) => set("displayName", e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="p-desc">Leistungsbeschreibung</label>
          <textarea id="p-desc" className="input min-h-28" maxLength={2000} value={v.description} onChange={(e) => set("description", e.target.value)} placeholder="Was bietet ihr Filmproduktionen an? Für welche Projekte seid ihr die Richtigen?" />
        </div>
        <div>
          <label className="label" htmlFor="p-web">Website</label>
          <input id="p-web" className="input" placeholder="https://" value={v.website} onChange={(e) => set("website", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="p-mail">Kontakt-E-Mail</label>
          <input id="p-mail" type="email" className="input" value={v.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="p-phone">Telefon</label>
          <input id="p-phone" className="input" value={v.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="p-form">Kontaktformular (URL)</label>
          <input id="p-form" className="input" placeholder="https://" value={v.contactFormUrl} onChange={(e) => set("contactFormUrl", e.target.value)} />
        </div>
      </section>

      <fieldset className="space-y-4">
        <legend className="label">Leistungen *</legend>
        {categories.map((c) => (
          <div key={c.id} className="space-y-2">
            <button type="button" aria-pressed={has(c.id)} className={chip(has(c.id))} onClick={() => toggleService(c.id)}>{c.name}</button>
            {c.children.length > 0 && (
              <div className="flex flex-wrap gap-2 pl-4">
                {c.children.map((s) => (
                  <button key={s.id} type="button" aria-pressed={has(s.id)} className={chip(has(s.id))} onClick={() => toggleService(s.id)}>{s.name}</button>
                ))}
              </div>
            )}
          </div>
        ))}
        {v.services.length > 0 && (
          <div className="space-y-2 rounded-lg border border-line p-3">
            <p className="text-xs text-muted">Optional: Spezialisierung und Projektarten je Leistung</p>
            {v.services.map((s, i) => {
              const name = categories.flatMap((c) => [c, ...c.children]).find((c) => c.id === s.categoryId)?.name;
              return (
                <div key={s.categoryId} className="grid gap-2 sm:grid-cols-[10rem_1fr]">
                  <span className="pt-2 text-sm">{name}</span>
                  <div className="space-y-2">
                    <input aria-label={`Spezialisierung ${name}`} className="input" placeholder="z. B. internationale Koproduktionen" value={s.note} onChange={(e) => set("services", v.services.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(PROJECT_TYPES).map(([k, l]) => (
                        <button key={k} type="button" aria-pressed={s.projectTypes.includes(k)} className={`${chip(s.projectTypes.includes(k))} px-2 py-0.5 text-xs`} onClick={() => set("services", v.services.map((x, j) => (j === i ? { ...x, projectTypes: x.projectTypes.includes(k) ? x.projectTypes.filter((p) => p !== k) : [...x.projectTypes, k] } : x)))}>{l}</button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="label">Tätig in *</legend>
        {v.regions.map((r, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[12rem_1fr_auto_auto] sm:items-center">
            <select aria-label="Land" className="input" value={r.countryCode} onChange={(e) => set("regions", v.regions.map((x, j) => (j === i ? { ...x, countryCode: e.target.value } : x)))}>
              {COUNTRY_CODES.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}
            </select>
            <input aria-label="Region" className="input" placeholder="Region (leer = ganzes Land)" value={r.region} onChange={(e) => set("regions", v.regions.map((x, j) => (j === i ? { ...x, region: e.target.value } : x)))} />
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={r.remotePossible} onChange={(e) => set("regions", v.regions.map((x, j) => (j === i ? { ...x, remotePossible: e.target.checked } : x)))} className="accent-[var(--color-accent)]" />
              auch aus der Ferne
            </label>
            <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => set("regions", v.regions.filter((_, j) => j !== i))}>Entfernen</button>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => set("regions", [...v.regions, { countryCode: "DE", region: "", remotePossible: false }])}>+ Land hinzufügen</button>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="label">Qualifikationen und Zulassungen</legend>
        {v.qualifications.map((q, i) => (
          <div key={i} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-2">
            <input aria-label="Titel" className="input sm:col-span-2" placeholder="z. B. Fachanwältin für Urheber- und Medienrecht" value={q.title} onChange={(e) => set("qualifications", v.qualifications.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
            <input aria-label="Ausgestellt von" className="input" placeholder="Ausgestellt von" value={q.issuer} onChange={(e) => set("qualifications", v.qualifications.map((x, j) => (j === i ? { ...x, issuer: e.target.value } : x)))} />
            <input aria-label="Gültig bis" type="date" className="input" value={q.validUntil} onChange={(e) => set("qualifications", v.qualifications.map((x, j) => (j === i ? { ...x, validUntil: e.target.value } : x)))} />
            <input aria-label="Nachweis-Link" className="input sm:col-span-2" placeholder="Link zum Nachweis (optional, https://)" value={q.evidenceUrl} onChange={(e) => set("qualifications", v.qualifications.map((x, j) => (j === i ? { ...x, evidenceUrl: e.target.value } : x)))} />
            <button type="button" className="justify-self-start text-xs text-muted hover:text-danger" onClick={() => set("qualifications", v.qualifications.filter((_, j) => j !== i))}>Entfernen</button>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => set("qualifications", [...v.qualifications, { title: "", issuer: "", validUntil: "", evidenceUrl: "" }])}>+ Qualifikation hinzufügen</button>
      </fieldset>

      <div className="border-t border-line pt-6">
        <button className="btn-primary" disabled={pending}>{pending ? "Wird gespeichert …" : submitLabel}</button>
      </div>
    </form>
  );
}
