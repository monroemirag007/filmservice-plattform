import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listInquiries } from "@/domain/matching/service";
import { InquiryList } from "@/components/matching/inquiry-list";

export const metadata = { title: "Vermittlungen" };

export default async function InquiriesPage() {
  const { user, activeCompany } = await getAppContext();
  const company = activeCompany!;
  const isProvider = company.kind === "provider";
  const rows = await withRequestContext({ userId: user.id }, (tx) =>
    listInquiries(tx, isProvider ? { providerCompanyId: company.id } : { companyId: company.id }),
  );
  const open = rows.filter((r) => !["closed", "declined"].includes(r.status));
  const done = rows.filter((r) => ["closed", "declined"].includes(r.status));
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm text-muted">{company.name}</p>
        <h1 className="text-2xl">{isProvider ? "Posteingang" : "Vermittlungen"}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          {isProvider
            ? "Anfragen von Filmproduktionen mit genau den Angaben, die sie für dich freigegeben haben."
            : "Alle Anfragen deiner Projekte an Anbieter. Neue Anfragen startest du in einem Projekt unter „Anforderungen“ → „Anbieter finden“."}
        </p>
      </header>
      <section className="space-y-2">
        <h2 className="text-lg">Laufend ({open.length})</h2>
        <InquiryList rows={open} side={isProvider ? "provider" : "project"} empty={isProvider ? "Noch keine Anfragen. Sobald eine Produktion dich anfragt, erscheint sie hier." : "Keine laufenden Vermittlungen."} />
      </section>
      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg">Abgeschlossen ({done.length})</h2>
          <InquiryList rows={done} side={isProvider ? "provider" : "project"} empty="" />
        </section>
      )}
    </div>
  );
}
