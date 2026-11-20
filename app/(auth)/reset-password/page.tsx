"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { authClient } from "@/lib/auth-client";

function ResetForm() {
  const token = useSearchParams().get("token");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const newPassword = String(form.get("password"));
    if (newPassword !== String(form.get("password2"))) return setError("Die Passwörter stimmen nicht überein.");
    const { error } = await authClient.resetPassword({ newPassword, token: token ?? "" });
    if (error) return setError("Der Link ist ungültig oder abgelaufen, oder das Passwort ist zu kurz (mind. 12 Zeichen).");
    window.location.href = "/login";
  }

  if (!token) return <p className="error">Der Link ist unvollständig.</p>;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h1 className="text-xl font-semibold">Neues Passwort</h1>
      {error && <p className="error">{error}</p>}
      <input className="input" name="password" type="password" autoComplete="new-password" minLength={12} placeholder="Neues Passwort" required />
      <input className="input" name="password2" type="password" autoComplete="new-password" minLength={12} placeholder="Wiederholen" required />
      <button className="btn-primary w-full">Speichern</button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
