"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function TwoFactorPage() {
  const [error, setError] = useState<string | null>(null);
  const [useBackup, setUseBackup] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const code = String(new FormData(e.currentTarget).get("code")).trim();
    const trustDevice = Boolean(new FormData(e.currentTarget).get("trust"));
    const { error } = useBackup
      ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice })
      : await authClient.twoFactor.verifyTotp({ code, trustDevice });
    setPending(false);
    if (error) {
      setError(error.status === 429 ? "Zu viele Versuche. Bitte warte eine Minute." : "Der Code ist ungültig.");
      return;
    }
    window.location.href = "/dashboard";
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h1 className="text-xl font-semibold">Zwei-Faktor-Bestätigung</h1>
      <p className="text-sm text-muted">
        {useBackup ? "Gib einen deiner Backup-Codes ein." : "Gib den 6-stelligen Code aus deiner Authenticator-App ein."}
      </p>
      {error && <p className="error">{error}</p>}
      <input
        className="input text-center text-lg tracking-[0.4em]"
        name="code"
        autoComplete="one-time-code"
        inputMode={useBackup ? "text" : "numeric"}
        autoFocus
        required
      />
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" name="trust" /> Diesem Gerät 30 Tage vertrauen
      </label>
      <button className="btn-primary w-full" disabled={pending}>Bestätigen</button>
      <button type="button" className="w-full text-sm text-muted hover:text-text" onClick={() => setUseBackup(!useBackup)}>
        {useBackup ? "Authenticator-Code verwenden" : "Backup-Code verwenden"}
      </button>
    </form>
  );
}
