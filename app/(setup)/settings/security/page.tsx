import Link from "next/link";
import { requireUser } from "@/lib/session";
import { TwoFactorSetup } from "./two-factor-setup";

export const metadata = { title: "Sicherheit" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ required?: string }> }) {
  const user = await requireUser();
  const { required } = await searchParams;
  return (
    <div className="card space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Zwei-Faktor-Anmeldung</h1>
        <p className="mt-1 text-sm text-muted">
          Schützt dein Konto zusätzlich mit einem Code aus einer Authenticator-App (z. B. Aegis, 1Password, Google
          Authenticator).
        </p>
      </div>
      <TwoFactorSetup enabled={Boolean(user.twoFactorEnabled)} required={Boolean(required)} />
      {user.twoFactorEnabled && (
        <Link href="/dashboard" className="btn-ghost w-full">Zum Dashboard</Link>
      )}
    </div>
  );
}
