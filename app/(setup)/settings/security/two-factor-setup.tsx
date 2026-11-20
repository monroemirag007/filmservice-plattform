"use client";
import { useState } from "react";
import QRCode from "react-qr-code";
import { authClient } from "@/lib/auth-client";

type Step = { kind: "idle" } | { kind: "scan"; totpURI: string; backupCodes: string[] } | { kind: "done"; backupCodes: string[] };

const REQUIRED_NOTICE = "Als Inhaber eines Unternehmens musst du die Zwei-Faktor-Anmeldung einrichten, bevor du fortfahren kannst.";

/** Der Pflicht-Hinweis erscheint nur, solange 2FA noch nicht aktiv ist. */
export function TwoFactorSetup({ enabled, required = false }: { enabled: boolean; required?: boolean }) {
  const showRequired = required && !enabled;
  return (
    <>
      <TwoFactorSteps enabled={enabled} requiredNotice={showRequired ? REQUIRED_NOTICE : null} />
    </>
  );
}

function TwoFactorSteps({ enabled, requiredNotice }: { enabled: boolean; requiredNotice: string | null }) {
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const password = String(new FormData(e.currentTarget).get("password"));
    const { data, error } = await authClient.twoFactor.enable({ password });
    setPending(false);
    if (error || !data) return setError("Das Passwort ist falsch.");
    if (data.method !== "totp") return setError("Unerwartete Antwort des Servers. Bitte erneut versuchen.");
    setStep({ kind: "scan", totpURI: data.totpURI, backupCodes: data.backupCodes });
  }

  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step.kind !== "scan") return;
    setPending(true);
    setError(null);
    const code = String(new FormData(e.currentTarget).get("code")).trim();
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    setPending(false);
    if (error) return setError("Der Code ist ungültig. Prüfe die Uhrzeit deines Geräts.");
    setStep({ kind: "done", backupCodes: step.backupCodes });
  }

  async function disable(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password"));
    const { error } = await authClient.twoFactor.disable({ password });
    if (error) return setError("Das Passwort ist falsch.");
    window.location.reload();
  }

  if (step.kind === "done") {
    return (
      <div className="space-y-4">
        <p className="notice">Zwei-Faktor-Anmeldung ist aktiv.</p>
        <div>
          <h2 className="text-sm font-semibold">Backup-Codes</h2>
          <p className="mb-2 text-xs text-muted">Sicher aufbewahren. Jeder Code funktioniert einmal, falls du dein Gerät verlierst.</p>
          <pre className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-3 font-mono text-sm">
            {step.backupCodes.map((c) => <span key={c}>{c}</span>)}
          </pre>
        </div>
        <a href="/dashboard" className="btn-primary w-full">Weiter</a>
      </div>
    );
  }

  if (step.kind === "scan") {
    const secret = new URL(step.totpURI).searchParams.get("secret");
    return (
      <form onSubmit={verify} className="space-y-4">
        {requiredNotice && <p className="notice">{requiredNotice}</p>}
        {error && <p className="error">{error}</p>}
        <p className="text-sm text-muted">Scanne den QR-Code mit deiner Authenticator-App und gib den angezeigten Code ein.</p>
        <div className="mx-auto w-fit rounded-lg bg-white p-3">
          <QRCode value={step.totpURI} size={176} />
        </div>
        {secret && <p className="text-center font-mono text-xs break-all text-muted">{secret}</p>}
        <input className="input text-center text-lg tracking-[0.4em]" name="code" inputMode="numeric" autoComplete="one-time-code" required />
        <button className="btn-primary w-full" disabled={pending}>Aktivieren</button>
      </form>
    );
  }

  if (enabled) {
    return (
      <form onSubmit={disable} className="space-y-3">
        <p className="notice">Zwei-Faktor-Anmeldung ist aktiv.</p>
        {error && <p className="error">{error}</p>}
        <input className="input" name="password" type="password" placeholder="Passwort zur Bestätigung" required />
        <button className="btn-danger w-full">Deaktivieren</button>
      </form>
    );
  }

  return (
    <form onSubmit={start} className="space-y-3">
      {requiredNotice && <p className="notice">{requiredNotice}</p>}
      {error && <p className="error">{error}</p>}
      <label className="label" htmlFor="password">Passwort bestätigen</label>
      <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
      <button className="btn-primary w-full" disabled={pending}>Einrichtung starten</button>
    </form>
  );
}
