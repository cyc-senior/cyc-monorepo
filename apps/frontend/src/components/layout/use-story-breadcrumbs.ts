"use client";

import * as React from "react";
import { useBreadcrumbs } from "@/contexts/breadcrumb-context";
import { listUserStories, UserStoryItem } from "@/lib/project-client";
import { useApiDataVersion } from "@/lib/use-api-data-version";
import { designStepLabel, storyCode } from "@/lib/design-cycle";

/**
 * The design-cycle step a page is. "design" is named like the sidebar step:
 * "Generate design" before the first designs exist, then "Refine UI".
 */
export type StoryStage = "story" | "Scenarios" | "Review prompt" | "design";

/**
 * Breadcrumb of a feature's pages: `Project › F1 › Edit` (the feature form), or
 * `Project › F1 › Scenarios | Review prompt | Generate design | Refine UI`.
 * Every level but the last links up; the feature shows its key (as in Figma)
 * with the full title as a tooltip.
 */
export function useStoryBreadcrumbs(
  projectId: string,
  storyId: string | null | undefined,
  stage: StoryStage
) {
  const { project, setBreadcrumbs } = useBreadcrumbs();
  const [stories, setStories] = React.useState<UserStoryItem[]>([]);
  // A renamed story shows its new title without a page refresh.
  const storiesVersion = useApiDataVersion(storyId && `/projects/${projectId}/user-stories`);

  React.useEffect(() => {
    if (!storyId) return;
    let active = true;
    listUserStories(projectId)
      .then((list) => active && setStories(list))
      .catch(() => active && setStories([]));
    return () => {
      active = false;
    };
  }, [projectId, storyId, storiesVersion]);

  React.useEffect(() => {
    const story = stories.find((s) => s.id === storyId);
    if (stage === "story") {
      // A new feature (no id yet) keeps the route's "New feature" trail.
      if (!storyId) return;
      setBreadcrumbs([
        { label: project?.name ?? "Project", href: `/projects/${projectId}` },
        story
          ? {
              label: storyCode(stories, story),
              title: story.title,
              href: `/projects/${projectId}/features/${story.id}`,
            }
          : { label: "Feature" },
        { label: "Edit" },
      ]);
      return;
    }
    setBreadcrumbs([
      { label: project?.name ?? "Project", href: `/projects/${projectId}` },
      ...(story
        ? [
            {
              label: storyCode(stories, story),
              title: story.title,
              href: `/projects/${projectId}/features/${story.id}`,
            },
          ]
        : []),
      {
        label:
          stage === "design"
            ? story
              ? designStepLabel(story)
              : "Generate design"
            : stage,
      },
    ]);
  }, [setBreadcrumbs, project?.name, projectId, stories, storyId, stage]);
}
