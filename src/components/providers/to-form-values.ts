import type { ProviderDetail } from "@/domain/providers/service";
import type { ProfileValues } from "./profile-form";

export function toFormValues(p: ProviderDetail): ProfileValues {
  return {
    displayName: p.displayName,
    description: p.description ?? "",
    website: p.website ?? "",
    contactEmail: p.contactEmail ?? "",
    contactPhone: p.contactPhone ?? "",
    contactFormUrl: p.contactFormUrl ?? "",
    services: p.services.map((s) => ({ categoryId: s.categoryId, note: s.note ?? "", projectTypes: s.projectTypes })),
    regions: p.regions.map((r) => ({ countryCode: r.countryCode, region: r.region ?? "", remotePossible: r.remotePossible })),
    qualifications: p.qualifications.map((q) => ({ title: q.title, issuer: q.issuer ?? "", validUntil: q.validUntil ?? "", evidenceUrl: q.evidenceUrl ?? "" })),
  };
}
