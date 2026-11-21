import { withRequestContext } from "@/infra/db/context";
import { listInquiries } from "@/domain/matching/service";
import { InquiryList } from "@/components/matching/inquiry-list";
import { loadProject } from "../load";

export const metadata = { title: "Vermittlungen" };

export default async function ProjectInquiriesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await loadProject(id);
  const rows = await withRequestContext({ userId: user.id }, (tx) => listInquiries(tx, { projectId: id }));
  return (
    <section className="space-y-3">
      <p className="text-sm text-muted">Anfragen dieses Projekts. Neue Anfragen startest du unter „Anforderungen“ → „Anbieter finden“.</p>
      <InquiryList rows={rows} side="project" empty="Noch keine Anfragen in diesem Projekt." />
    </section>
  );
}
