import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { canManageMembers } from "@/domain/access/policies";
import { ProjectForm } from "@/components/projects/project-form";
import { createProjectAction } from "../actions";

export const metadata = { title: "Neues Projekt" };

export default async function NewProjectPage() {
  const { activeCompany } = await getAppContext();
  if (!canManageMembers(activeCompany!.role)) redirect("/projects");
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href="/projects" className="text-sm text-muted hover:text-text">← Meine Projekte</Link>
        <h1 className="mt-2 text-2xl">Neues Filmprojekt</h1>
        <p className="mt-1 text-sm text-muted">Drei kurze Schritte. Du kannst alles später ändern.</p>
      </header>
      <div className="card">
        <ProjectForm action={createProjectAction} withFinancials submitLabel="Projekt anlegen" />
      </div>
    </div>
  );
}
