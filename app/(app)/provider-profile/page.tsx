import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { getProviderForCompany, listCategories } from "@/domain/providers/service";
import { saveOwnProfileAction } from "@/actions/providers";
import { EMPTY_PROFILE, ProviderProfileForm } from "@/components/providers/profile-form";
import { toFormValues } from "@/components/providers/to-form-values";
import { VerificationBadge } from "@/components/providers/badges";

export const metadata = { title: "Anbieterprofil" };

export default async function ProviderProfilePage() {
  const { user, activeCompany } = await getAppContext();
  if (activeCompany?.kind !== "provider") redirect("/dashboard");
  const { profile, cats } = await withRequestContext({ userId: user.id }, async (tx) => ({
    profile: await getProviderForCompany(tx, activeCompany.id),
    cats: await listCategories(tx),
  }));
  const canEdit = ["owner", "admin"].includes(activeCompany.role);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl">Anbieterprofil</h1>
        {profile ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <VerificationBadge status={profile.verificationStatus} />
            {profile.active ? "Sichtbar für Filmproduktionen." : "Noch nicht sichtbar – wir prüfen dein Profil und melden uns."}
          </div>
        ) : (
          <p className="max-w-2xl text-sm text-muted">
            Lege dein Profil an. Nach einer kurzen Prüfung durch Cinematic Sense wird es für Filmproduktionen sichtbar. Geprüft werden Unternehmensidentität, fachliche Qualifikation, Branchenrelevanz, rechtliche Seriosität und professionelle Zusammenarbeit.
          </p>
        )}
      </header>
      {canEdit ? (
        <div className="card">
          <ProviderProfileForm
            action={saveOwnProfileAction}
            initial={profile ? toFormValues(profile) : { ...EMPTY_PROFILE, displayName: activeCompany.name }}
            categories={cats.map((c) => ({ id: c.id, name: c.name, children: c.children }))}
            submitLabel={profile ? "Änderungen speichern" : "Profil zur Prüfung einreichen"}
          />
        </div>
      ) : (
        <p className="card text-sm text-muted">Nur Inhaber und Administratoren deiner Firma können das Profil bearbeiten.</p>
      )}
    </div>
  );
}
