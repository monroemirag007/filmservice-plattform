import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { getProject } from "@/domain/projects/service";

/** Projekt einmal pro Request laden (Layout und Seiten teilen sich das Ergebnis). */
export const loadProject = cache(async (id: string) => {
  const { user } = await getAppContext();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const project = await withRequestContext({ userId: user.id }, (tx) => getProject(tx, { userId: user.id }, id));
  if (!project) notFound();
  return { user, project };
});
