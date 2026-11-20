"use client";
import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    // Antwort bewusst immer gleich, damit nicht erkennbar ist, ob ein Konto existiert
    await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setSent(true);
  }

  if (sent) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">E-Mail unterwegs</h1>
        <p className="text-sm text-muted">Falls ein Konto mit dieser Adresse existiert, erhältst du gleich einen Link.</p>
        <Link href="/login" className="text-sm text-text hover:underline">Zurück zur Anmeldung</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h1 className="text-xl font-semibold">Passwort vergessen</h1>
      <div>
        <label className="label" htmlFor="email">E-Mail</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <button className="btn-primary w-full">Link anfordern</button>
    </form>
  );
}
