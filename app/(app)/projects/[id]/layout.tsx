import Link from "next/link";
import { PROJECT_STATUS, PROJECT_TYPES, labelOf } from "@/domain/projects/catalog";
import { ProjectTabs } from "@/components/projects/project-tabs";
import { loadProject } from "./load";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await loadProject(id);
  return { title: project.title };
}

export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await loadProject(id);
  const tabs = [
    { href: `/projects/${id}`, label: "Übersicht" },
    { href: `/projects/${id}/needs`, label: "Anforderungen" },
    { href: `/projects/${id}/inquiries`, label: "Vermittlungen" },
    { href: `/projects/${id}/team`, label: "Team" },
    ...(project.access.canViewFinancials ? [{ href: `/projects/${id}/financials`, label: "Finanzen" }] : []),
    ...(project.access.canEdit ? [{ href: `/projects/${id}/edit`, label: "Bearbeiten" }] : []),
  ];
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <Link href="/projects" className="text-sm text-muted hover:text-text">← Meine Projekte</Link>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-2xl">{project.title}</h1>
          <span className="text-sm text-muted">
            {labelOf(PROJECT_TYPES, project.projectType)} · {labelOf(PROJECT_STATUS, project.status)}
          </span>
        </div>
      </header>
      <ProjectTabs tabs={tabs} />
      {children}
    </div>
  );
}
