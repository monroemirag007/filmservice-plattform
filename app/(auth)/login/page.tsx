"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { AuthTabs } from "@/components/auth-tabs";

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/dashboard";
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const { data, error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    setPending(false);
    if (error) {
      setError(
        error.status === 403
          ? "Bitte bestätige zuerst deine E-Mail-Adresse. Wir haben dir einen neuen Link geschickt."
          : error.status === 429
            ? "Zu viele Versuche. Bitte warte eine Minute."
            : "E-Mail-Adresse oder Passwort ist falsch.",
      );
      return;
    }
    // Bei aktivierter 2FA leitet der Client selbst auf /login/two-factor weiter
    if (data && !("twoFactorRedirect" in data && data.twoFactorRedirect)) window.location.href = next;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <AuthTabs active="login" next={params.get("next")} />
      <h1 className="sr-only">Anmelden</h1>
      {error && <p className="error">{error}</p>}
      <div>
        <label className="label" htmlFor="email">E-Mail</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Passwort</label>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Anmelden …" : "Anmelden"}</button>
      <div className="text-center text-sm text-muted">
        <Link href="/forgot-password" className="hover:text-text">Passwort vergessen?</Link>
      </div>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
