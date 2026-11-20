"use client";
import { useActionState } from "react";
import { createCompanyAction } from "../actions";

const countries: [string, string][] = [
  ["DE", "Deutschland"], ["AT", "Österreich"], ["CH", "Schweiz"], ["ES", "Spanien"], ["FR", "Frankreich"],
  ["IT", "Italien"], ["NL", "Niederlande"], ["BE", "Belgien"], ["PL", "Polen"], ["CZ", "Tschechien"],
  ["DK", "Dänemark"], ["SE", "Schweden"], ["GB", "Vereinigtes Königreich"], ["IE", "Irland"], ["PT", "Portugal"],
];

export function OnboardingForm() {
  const [state, action, pending] = useActionState(createCompanyAction, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <p className="error">{state.error}</p>}
      <fieldset>
        <legend className="label">Art des Unternehmens</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer gap-3 rounded-lg border border-line p-3 has-checked:border-accent">
            <input type="radio" name="kind" value="production" defaultChecked className="mt-1" />
            <span>
              <span className="block text-sm font-medium">Produktion</span>
              <span className="text-xs text-muted">Ich realisiere Filmprojekte</span>
            </span>
          </label>
          <label className="flex cursor-pointer gap-3 rounded-lg border border-line p-3 has-checked:border-accent">
            <input type="radio" name="kind" value="provider" className="mt-1" />
            <span>
              <span className="block text-sm font-medium">Dienstleister</span>
              <span className="text-xs text-muted">Ich biete Services für Produktionen an</span>
            </span>
          </label>
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="name">Firmenname</label>
        <input className="input" id="name" name="name" required minLength={2} maxLength={200} />
      </div>
      <div>
        <label className="label" htmlFor="country">Sitz</label>
        <select className="input" id="country" name="country" defaultValue="DE">
          {countries.map(([code, label]) => (
            <option key={code} value={code}>{label}</option>
          ))}
        </select>
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Wird angelegt …" : "Unternehmen anlegen"}</button>
    </form>
  );
}
