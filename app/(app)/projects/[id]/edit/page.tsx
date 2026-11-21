import { redirect } from "next/navigation";
import { ProjectForm, type ProjectFormValues } from "@/components/projects/project-form";
import { updateProjectAction } from "../../actions";
import { loadProject } from "../load";

export const metadata = { title: "Projekt bearbeiten" };

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project: p } = await loadProject(id);
  if (!p.access.canEdit) redirect(`/projects/${id}`);

  const initial: ProjectFormValues = {
    title: p.title,
    projectType: p.projectType,
    genres: p.genres,
    description: p.description ?? "",
    phase: p.phaseKey ?? "",
    countries: p.countries,
    locations: p.locations.map((l) => ({
      countryCode: l.countryCode,
      region: l.region ?? "",
      city: l.city ?? "",
      description: l.description ?? "",
    })),
    plannedStart: p.plannedStart ?? "",
    plannedEnd: p.plannedEnd ?? "",
    budgetBand: p.budgetBand,
    distributionChannels: p.distributionChannels,
  };

  return (
    <div className="card mx-auto max-w-3xl">
      <ProjectForm action={updateProjectAction} initial={initial} projectId={id} withFinancials={false} submitLabel="Änderungen speichern" />
    </div>
  );
}
