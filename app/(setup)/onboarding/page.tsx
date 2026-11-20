import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Unternehmen anlegen" };

export default function OnboardingPage() {
  return (
    <div className="card space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Unternehmen anlegen</h1>
        <p className="mt-1 text-sm text-muted">
          Projekte, Teams und Daten gehören immer einem Unternehmen. Du wirst dessen Inhaber. Wenn du eingeladen wurdest,
          öffne stattdessen den Link aus der Einladungs-E-Mail.
        </p>
      </div>
      <OnboardingForm />
    </div>
  );
}
