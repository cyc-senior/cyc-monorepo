import { redirect } from "next/navigation";

/** The preview is part of the design intent page now. */
export default async function DesignSystemSetupPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  redirect(`/projects/${projectId}/setup/intent`);
}
