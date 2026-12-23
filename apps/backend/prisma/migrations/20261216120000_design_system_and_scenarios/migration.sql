-- CreateEnum
CREATE TYPE "IconSet" AS ENUM ('LUCIDE', 'MATERIAL_SYMBOLS', 'HUGEICONS', 'HEROICONS', 'TABLER', 'PHOSPHOR');

-- CreateEnum
CREATE TYPE "StepKeyword" AS ENUM ('GIVEN', 'WHEN', 'THEN', 'AND');

-- AlterTable
ALTER TABLE "design_intents"
  ADD COLUMN "neutralColor" TEXT,
  ADD COLUMN "successColor" TEXT,
  ADD COLUMN "warningColor" TEXT,
  ADD COLUMN "errorColor" TEXT,
  ADD COLUMN "infoColor" TEXT,
  ADD COLUMN "extraColors" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "headingFont" TEXT,
  ADD COLUMN "bodyFont" TEXT,
  ADD COLUMN "iconSet" "IconSet" NOT NULL DEFAULT 'LUCIDE';

-- Existing MUI projects get the icon set that goes with their design system.
UPDATE "design_intents" SET "iconSet" = 'MATERIAL_SYMBOLS' WHERE "designSystem" = 'MUI';

-- CreateTable
CREATE TABLE "scenarios" (
    "id" UUID NOT NULL,
    "storyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "steps" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "scenarios_storyId_position_idx" ON "scenarios"("storyId", "position");

-- AddForeignKey
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "user_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
