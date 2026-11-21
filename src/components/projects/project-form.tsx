"use client";
import { useActionState, useMemo, useState } from "react";
import {
  BUDGET_BANDS,
  COUNTRY_CODES,
  COUNTRY_ROLES,
  DISTRIBUTION_CHANNELS,
  FINANCING_STATUS,
  GENRES,
  PHASE_KEYS,
  PHASE_LABELS,
  PROJECT_TYPES,
  countryName,
  type PhaseKey,
} from "@/domain/projects/catalog";

type CountryRole = keyof typeof COUNTRY_ROLES;
type Location = { countryCode: string; region: string; city: string; description: string };
export type ProjectFormValues = {
  title: string;
  projectType: string;
  genres: string[];
  description: string;
  phase: PhaseKey | "";
  countries: { code: string; role: CountryRole }[];
  locations: Location[];
  plannedStart: string;
  plannedEnd: string;
  budgetBand: string;
  distributionChannels: string[];
};
type Financials = { financingStatus: string; budgetTotal: string };
type ActionFn = (state: { error?: string } | undefined, form: FormData) => Promise<{ error?: string } | undefined>;

const EMPTY: ProjectFormValues = {
  title: "",
  projectType: "",
  genres: [],
  description: "",
  phase: "",
  countries: [],
  locations: [],
  plannedStart: "",
  plannedEnd: "",
  budgetBand: "",
  distributionChannels: [],
};

const STEPS = ["Das Projekt", "Produktion", "Budget"] as const;

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm transition ${
        active ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:border-muted hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function ProjectForm({
  action,
  initial,
  projectId,
  withFinancials,
  submitLabel,
}: {
  action: ActionFn;
  initial?: ProjectFormValues;
  projectId?: string;
  withFinancials: boolean;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [step, setStep] = useState(0);
  const [v, setV] = useState<ProjectFormValues>(initial ?? EMPTY);
  const [fin, setFin] = useState<Financials>({ financingStatus: "open", budgetTotal: "" });
  const [query, setQuery] = useState("");
  const [stepError, setStepError] = useState<string | null>(null);
  const set = <K extends keyof ProjectFormValues>(k: K, val: ProjectFormValues[K]) => setV((s) => ({ ...s, [k]: val }));

  const countryOptions = useMemo(
    () =>
      COUNTRY_CODES.map((code) => ({ code, name: countryName(code) }))
        .filter((c) => !query || c.name.toLowerCase().includes(query.toLowerCase()) || c.code.includes(query.toUpperCase()))
        .sort((a, b) => a.name.localeCompare(b.name, "de")),
    [query],
  );
  const selectedCodes = [...new Set(v.countries.map((c) => c.code))];

  function setCountryRole(code: string, role: CountryRole, on: boolean) {
    let next = v.countries.filter((c) => !(c.code === code && c.role === role));
    if (on) {
      if (role === "primary") next = next.filter((c) => c.role !== "primary");
      next.push({ code, role });
    }
    set("countries", next);
  }
  function addCountry(code: string) {
    if (selectedCodes.includes(code)) return;
    const role: CountryRole = v.countries.some((c) => c.role === "primary") ? "shooting" : "primary";
    set("countries", [...v.countries, { code, role }]);
    setQuery("");
  }

  function validate(s: number): string | null {
    if (s === 0) {
      if (!v.title.trim()) return "Bitte einen Titel angeben.";
      if (!v.projectType) return "Bitte eine Projektart wählen.";
    }
    if (s === 1) {
      if (!v.phase) return "Bitte die aktuelle Phase wählen.";
      if (!v.countries.length) return "Bitte mindestens ein Land angeben.";
      if (v.countries.filter((c) => c.role === "primary").length !== 1) return "Bitte genau ein Hauptland festlegen.";
      if (v.locations.some((l) => !l.countryCode)) return "Bitte bei jedem Drehort das Land wählen.";
      if (v.plannedStart && v.plannedEnd && v.plannedEnd < v.plannedStart) return "Das Ende liegt vor dem Start.";
    }
    if (s === 2 && !v.budgetBand) return "Bitte eine Budgetspanne wählen (oder „Noch offen“).";
    return null;
  }
  function go(to: number) {
    if (to > step) {
      for (let s = step; s < to; s++) {
        const e = validate(s);
        if (e) {
          setStepError(e);
          setStep(s);
          return;
        }
      }
    }
    setStepError(null);
    setStep(to);
  }

  const payload = JSON.stringify({ project: v, financials: withFinancials ? fin : null });

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        for (let s = 0; s < STEPS.length; s++) {
          const err = validate(s);
          if (err) {
            e.preventDefault();
            setStepError(err);
            setStep(s);
            return;
          }
        }
      }}
      className="space-y-8"
    >
      <input type="hidden" name="payload" value={payload} />
      {projectId && <input type="hidden" name="projectId" value={projectId} />}

      <ol className="grid grid-cols-3 gap-2" aria-label="Schritte">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => go(i)}
              aria-current={i === step ? "step" : undefined}
              className={`w-full border-t-2 pt-3 text-left text-sm transition ${
                i === step ? "border-accent text-text" : i < step ? "border-accent/50 text-muted" : "border-line text-muted"
              }`}
            >
              <span className="block font-display text-xs text-accent sm:inline">{String(i + 1).padStart(2, "0")}</span>
              <span className="block truncate sm:ml-2 sm:inline">{label}</span>
            </button>
          </li>
        ))}
      </ol>

      {(stepError || state?.error) && <p className="error" role="alert">{stepError ?? state?.error}</p>}

      {/* Schritt 1 */}
      <section hidden={step !== 0} className="space-y-6">
        <div>
          <label className="label" htmlFor="title">Titel *</label>
          <input id="title" className="input" maxLength={200} value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="Arbeitstitel genügt" />
        </div>
        <fieldset>
          <legend className="label">Projektart *</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(PROJECT_TYPES).map(([k, label]) => (
              <Chip key={k} active={v.projectType === k} onClick={() => set("projectType", k)}>{label}</Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">Genres <span className="font-normal text-muted">(mehrere möglich)</span></legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(GENRES).map(([k, label]) => (
              <Chip key={k} active={v.genres.includes(k)} onClick={() => set("genres", toggle(v.genres, k))}>{label}</Chip>
            ))}
          </div>
        </fieldset>
        <div>
          <label className="label" htmlFor="description">Kurzbeschreibung</label>
          <textarea id="description" className="input min-h-28" maxLength={1000} value={v.description} onChange={(e) => set("description", e.target.value)} />
          <p className="mt-1 text-xs text-muted">Nur für dein Team. Wird nie automatisch an Anbieter weitergegeben.</p>
        </div>
      </section>

      {/* Schritt 2 */}
      <section hidden={step !== 1} className="space-y-6">
        <fieldset>
          <legend className="label">Aktuelle Phase *</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {PHASE_KEYS.map((k, i) => (
              <button
                key={k}
                type="button"
                aria-pressed={v.phase === k}
                onClick={() => set("phase", k)}
                className={`rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                  v.phase === k ? "border-accent bg-accent/10 text-text" : "border-line text-muted hover:text-text"
                }`}
              >
                <span className="font-display text-xs text-accent">{String(i + 1).padStart(2, "0")}</span> {PHASE_LABELS[k]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="label">Länder *</legend>
          <input className="input" placeholder="Land suchen, z. B. Spanien" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Land suchen" />
          {query && (
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-line bg-bg" role="listbox">
              {countryOptions.slice(0, 12).map((c) => (
                <li key={c.code}>
                  <button type="button" onClick={() => addCountry(c.code)} disabled={selectedCodes.includes(c.code)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-surface-2 disabled:opacity-40">
                    {c.name} <span className="text-muted">{c.code}</span>
                  </button>
                </li>
              ))}
              {!countryOptions.length && <li className="px-3 py-2 text-sm text-muted">Kein Treffer</li>}
            </ul>
          )}
          {selectedCodes.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {selectedCodes.map((code) => (
                <li key={code} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <span className="min-w-32 text-sm">{countryName(code)}</span>
                  <div className="flex flex-1 flex-wrap gap-2">
                    {(Object.keys(COUNTRY_ROLES) as CountryRole[]).map((role) => (
                      <Chip key={role} active={v.countries.some((c) => c.code === code && c.role === role)} onClick={() => setCountryRole(code, role, !v.countries.some((c) => c.code === code && c.role === role))}>
                        {COUNTRY_ROLES[role]}
                      </Chip>
                    ))}
                  </div>
                  <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => set("countries", v.countries.filter((c) => c.code !== code))}>Entfernen</button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">Genau ein Hauptland. Ein Land kann zugleich Koproduktions- und Drehland sein.</p>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="label">Drehorte</legend>
          {v.locations.map((l, i) => (
            <div key={i} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[10rem_1fr_1fr_auto]">
              <select aria-label="Land" className="input" value={l.countryCode} onChange={(e) => set("locations", v.locations.map((x, j) => (j === i ? { ...x, countryCode: e.target.value } : x)))}>
                <option value="">Land …</option>
                {(selectedCodes.length ? selectedCodes : [...COUNTRY_CODES]).map((c) => <option key={c} value={c}>{countryName(c)}</option>)}
              </select>
              <input aria-label="Region" className="input" placeholder="Region" value={l.region} onChange={(e) => set("locations", v.locations.map((x, j) => (j === i ? { ...x, region: e.target.value } : x)))} />
              <input aria-label="Stadt" className="input" placeholder="Stadt / Ort" value={l.city} onChange={(e) => set("locations", v.locations.map((x, j) => (j === i ? { ...x, city: e.target.value } : x)))} />
              <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => set("locations", v.locations.filter((_, j) => j !== i))}>Entfernen</button>
              <input aria-label="Notiz" className="input sm:col-span-4" placeholder="Notiz (optional), z. B. Innenmotiv, Strand" value={l.description} onChange={(e) => set("locations", v.locations.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
            </div>
          ))}
          <button type="button" className="btn-ghost" onClick={() => set("locations", [...v.locations, { countryCode: selectedCodes[0] ?? "", region: "", city: "", description: "" }])}>
            + Drehort hinzufügen
          </button>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="start">Geplanter Start</label>
            <input id="start" type="date" className="input" value={v.plannedStart} onChange={(e) => set("plannedStart", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="end">Geplantes Ende</label>
            <input id="end" type="date" className="input" value={v.plannedEnd} min={v.plannedStart || undefined} onChange={(e) => set("plannedEnd", e.target.value)} />
          </div>
        </div>

        <fieldset>
          <legend className="label">Geplante Auswertung <span className="font-normal text-muted">(wichtig für Förderungen)</span></legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(DISTRIBUTION_CHANNELS).map(([k, label]) => (
              <Chip key={k} active={v.distributionChannels.includes(k)} onClick={() => set("distributionChannels", toggle(v.distributionChannels, k))}>{label}</Chip>
            ))}
          </div>
        </fieldset>
      </section>

      {/* Schritt 3 */}
      <section hidden={step !== 2} className="space-y-6">
        <fieldset>
          <legend className="label">Budgetspanne *</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {Object.entries(BUDGET_BANDS).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={v.budgetBand === k} onClick={() => set("budgetBand", k)} className={`rounded-lg border px-3 py-2.5 text-left text-sm tabular-nums transition ${v.budgetBand === k ? "border-accent bg-accent/10 text-text" : "border-line text-muted hover:text-text"}`}>
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Die Spanne sehen alle Projektmitglieder. Sie reicht für die Erkennung der nächsten Schritte.</p>
        </fieldset>

        {withFinancials && (
          <div className="space-y-4 rounded-xl border border-accent/30 bg-accent/5 p-4">
            <div>
              <p className="text-sm font-semibold">Vertrauliche Finanzdaten <span className="font-normal text-muted">(optional)</span></p>
              <p className="text-xs text-muted">Nur für Personen mit Finanzrecht sichtbar. Das exakte Budget wird verschlüsselt gespeichert und nie automatisch geteilt.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="financing">Finanzierungsstatus</label>
                <select id="financing" className="input" value={fin.financingStatus} onChange={(e) => setFin({ ...fin, financingStatus: e.target.value })}>
                  {Object.entries(FINANCING_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="budget">Exaktes Budget (EUR)</label>
                <input id="budget" inputMode="numeric" className="input tabular-nums" placeholder="z. B. 800.000" value={fin.budgetTotal} onChange={(e) => setFin({ ...fin, budgetTotal: e.target.value })} />
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="flex justify-between border-t border-line pt-6">
        <button type="button" className="btn-ghost" onClick={() => go(step - 1)} disabled={step === 0}>Zurück</button>
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn-primary" onClick={() => go(step + 1)}>Weiter</button>
        ) : (
          <button className="btn-primary" disabled={pending}>{pending ? "Wird gespeichert …" : submitLabel}</button>
        )}
      </div>
    </form>
  );
}
