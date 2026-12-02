ALTER TYPE "PromptDraftStatus" ADD VALUE 'CANCELLED';

CREATE TABLE "prompt_draft_jobs" (
    "id" UUID NOT NULL,
    "storyId" UUID NOT NULL,
    "status" "GenerationJobStatus" NOT NULL DEFAULT 'QUEUED',
    "modelName" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "prompt_draft_jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "prompt_draft_jobs_storyId_fkey" FOREIGN KEY ("storyId")
        REFERENCES "user_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "user_stories" ADD COLUMN "draftJobId" UUID;

-- A legacy queue entry is keyed by the story id. Reuse it for the backfilled run.
INSERT INTO "prompt_draft_jobs" ("id", "storyId", "status", "createdAt")
SELECT "id", "id", "draftStatus"::TEXT::"GenerationJobStatus", "updatedAt"
FROM "user_stories"
WHERE "draftStatus"::TEXT IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

UPDATE "user_stories" SET "draftJobId" = "id"
WHERE "draftStatus"::TEXT IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

CREATE INDEX "prompt_draft_jobs_storyId_createdAt_idx" ON "prompt_draft_jobs"("storyId", "createdAt");
CREATE UNIQUE INDEX "user_stories_draftJobId_key" ON "user_stories"("draftJobId");
ALTER TABLE "user_stories" ADD CONSTRAINT "user_stories_draftJobId_fkey"
    FOREIGN KEY ("draftJobId") REFERENCES "prompt_draft_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
