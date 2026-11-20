"use client";
import { useSearchParams } from "next/navigation";
import { AuthTabs } from "@/components/auth-tabs";
import { Suspense, useState } from "react";
import { authClient } from "@/lib/auth-client";

function RegisterForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/onboarding";
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    if (password !== String(form.get("password2"))) {
      setError("Die Passwörter stimmen nicht überein.");
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await authClient.signUp.email({
      name: String(form.get("name")),
      email,
      password,
      callbackURL: next,
    });
    setPending(false);
    if (error) {
      setError(
        error.code === "PASSWORD_TOO_SHORT"
          ? "Das Passwort muss mindestens 12 Zeichen haben."
          : error.status === 429
            ? "Zu viele Versuche. Bitte warte eine Minute."
            : "Registrierung nicht möglich. Ist die Adresse schon registriert?",
      );
      return;
    }
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Fast geschafft</h1>
        <p className="text-sm text-muted">
          Wir haben einen Bestätigungslink an <span className="text-text">{sentTo}</span> geschickt. Nach der Bestätigung
          bist du automatisch angemeldet.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <AuthTabs active="register" next={params.get("next")} />
      <h1 className="sr-only">Konto erstellen</h1>
      {error && <p className="error">{error}</p>}
      <div>
        <label className="label" htmlFor="name">Name</label>
        <input className="input" id="name" name="name" autoComplete="name" required maxLength={120} />
      </div>
      <div>
        <label className="label" htmlFor="email">E-Mail</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Passwort (mind. 12 Zeichen)</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      <div>
        <label className="label" htmlFor="password2">Passwort wiederholen</label>
        <input className="input" id="password2" name="password2" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Wird angelegt …" : "Konto erstellen"}</button>
    </form>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
