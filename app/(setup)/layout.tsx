import { requireUser } from "@/lib/session";
import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";

/** Bereiche, die angemeldete Benutzer auch ohne Firma bzw. ohne 2FA erreichen müssen. */
export default async function SetupLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-line px-6 py-4">
        <Brand href="/dashboard" tagline={false} />
        <div className="flex items-center gap-4 text-sm text-muted">
          <span>{user.email}</span>
          <SignOutButton className="hover:text-text" />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-12">{children}</main>
    </div>
  );
}
