import Link from "next/link";
import { getSession } from "@/lib/session";
import { AcceptInvitation } from "./accept";
import { Brand } from "@/components/brand";

export const metadata = { title: "Einladung" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await getSession();
  const next = encodeURIComponent(`/invite/${token}`);

  return (
    <main className="bg-night flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-md space-y-4">
        <Brand />
        <h1 className="text-xl font-semibold">Einladung annehmen</h1>
        <p className="text-sm text-muted">
          Du wurdest in ein Unternehmen eingeladen. Die Einladung gilt nur für die E-Mail-Adresse, an die sie geschickt wurde.
        </p>
        {session ? (
          <>
            <p className="text-sm">Angemeldet als <span className="text-accent">{session.user.email}</span></p>
            <AcceptInvitation token={token} />
          </>
        ) : (
          <div className="flex gap-3">
            <Link href={`/login?next=${next}`} className="btn-primary flex-1">Anmelden</Link>
            <Link href={`/register?next=${next}`} className="btn-ghost flex-1">Konto erstellen</Link>
          </div>
        )}
      </div>
    </main>
  );
}
