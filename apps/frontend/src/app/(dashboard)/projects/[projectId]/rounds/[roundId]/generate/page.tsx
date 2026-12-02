import { redirect } from "next/navigation";

/**
 * Builds are followed in the round's chat now, design by design. Old links
 * (activity, bookmarks, `?job=`) land there.
 */
export default async function GeneratePage({
  params,
}: {
  params: Promise<{ projectId: string; roundId: string }>;
}) {
  const { projectId, roundId } = await params;
  redirect(`/projects/${projectId}/rounds/${roundId}/refine`);
}
