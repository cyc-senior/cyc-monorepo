"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/contexts/workspace-context";
import { createProject } from "@/services/project.service";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { FormAlert, FormField, fieldControlProps } from "@/components/ui/form-field";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  Tick02Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";

/** Fields (their control ids), in page order. */
const FIELD_ORDER = ["project-name", "client-or-product", "project-description"] as const;

type ProjectField = (typeof FIELD_ORDER)[number];

/** API property → the field that shows its error. */
const SERVER_FIELDS: Record<string, ProjectField> = {
  name: "project-name",
  clientOrProduct: "client-or-product",
  description: "project-description",
};

export default function CreateProjectPage() {
  const router = useRouter();
  const { currentWorkspace, isLoading } = useWorkspace();

  const [name, setName] = useState("");
  const [clientOrProduct, setClientOrProduct] = useState("");
  const [description, setDescription] = useState("");

  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<ProjectField>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // Refs for calculating max-height of description textarea to align with "What AI will use" card
  const leftCardRef = useRef<HTMLDivElement>(null);
  const rightCardRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [maxTextareaHeight, setMaxTextareaHeight] = useState<number>(108);

  useEffect(() => {
    function updateMaxHeight() {
      if (!rightCardRef.current || !leftCardRef.current || !textareaRef.current) return;
      if (window.innerWidth >= 1024) {
        const rightHeight = rightCardRef.current.offsetHeight;
        const leftCardHeight = leftCardRef.current.offsetHeight;
        const currentTextareaHeight = textareaRef.current.offsetHeight;
        const otherContentHeight = leftCardHeight - currentTextareaHeight;
        const calculatedMax = rightHeight - otherContentHeight;
        if (calculatedMax > 64) {
          setMaxTextareaHeight(calculatedMax);
        }
      } else {
        setMaxTextareaHeight(320);
      }
    }

    updateMaxHeight();
    const rafId = requestAnimationFrame(updateMaxHeight);
    window.addEventListener("resize", updateMaxHeight);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateMaxHeight);
    };
  }, [errors]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    const trimmedClient = clientOrProduct.trim();

    const newErrors: FieldErrors<ProjectField> = {};
    if (!trimmedName) {
      newErrors["project-name"] = "Please enter a project name.";
    }
    if (!trimmedClient) {
      newErrors["client-or-product"] = "Please enter a client or product name.";
    }

    setErrors(newErrors);
    setSubmitError("");
    if (Object.keys(newErrors).length > 0) {
      focusFirstError([...FIELD_ORDER]);
      return;
    }

    if (!currentWorkspace?.id) {
      setSubmitError("No active workspace selected.");
      return;
    }
    setIsSubmitting(true);

    try {
      const created = await createProject(currentWorkspace.id, {
        name: trimmedName,
        clientOrProduct: trimmedClient,
        description: description.trim() || undefined,
        platforms: ["DESKTOP", "MOBILE"],
      });

      // Proceed to Step 2: Design intent
      router.push(`/projects/${created.id}/setup/intent`);
    } catch (err: unknown) {
      console.error("Failed to create project:", err);
      const server = serverFieldErrors(err, SERVER_FIELDS, {
        fallback: "Couldn't create the project.",
        labels: { name: "Project name", clientOrProduct: "Client or product" },
      });
      setErrors(server.fieldErrors);
      setSubmitError(server.formError ?? "");
      focusFirstError([...FIELD_ORDER]);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <HugeIcon icon={Loading03Icon} size={32} className="animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 w-full bg-background min-h-[calc(100vh-4rem)]">

      {/* Main Content Area (Figma Node 491:5322 - 11 · Create project (Hi-fi)) */}
      <main className="flex-1 w-full">
        <div className="w-full p-10 flex flex-col gap-8">
          {/* 1. Step Progress Bar (3 segments of 96px, 4px height) */}
          <div className="flex gap-1 items-start" aria-label="Step 1 of 3">
            <div className="bg-primary h-1 w-24 rounded-xs shrink-0" />
            <div className="bg-border h-1 w-24 rounded-xs shrink-0" />
            <div className="bg-border h-1 w-24 rounded-xs shrink-0" />
          </div>

          {/* 2. Page Head */}
          <div className="flex flex-col gap-2 items-start w-full">
            <p className="font-semibold text-xs tracking-[0.96px] uppercase text-muted-foreground">
              STEP 1 OF 3 - PROJECT
            </p>
            <h1 className="font-heading font-medium text-[36px] leading-[40px] tracking-[-0.72px] text-foreground">
              New project
            </h1>
            <p className="font-sans text-base leading-6 text-muted-foreground font-normal">
              Start with the basics. You can change them later.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-8 w-full">
            <FormAlert message={submitError} />

            {/* 3. Columns: Left Column (Form) + Right Column (AI input checklist) */}
            <div className="flex flex-col lg:flex-row gap-8 items-start w-full">
              {/* Left Column: Form Fields (w-[848px] / flex-1) */}
              <div className="flex-1 w-full max-w-[848px]">
                <div
                  ref={leftCardRef}
                  className="bg-card border border-border rounded-[14px] p-6 shadow-sm flex flex-col gap-4 w-full"
                >
                  <h2 className="font-heading font-medium text-[20px] leading-7 text-foreground">
                    Project details
                  </h2>

                  {/* Field 1: Project name */}
                  <FormField
                    id="project-name"
                    label="Project name"
                    required
                    error={errors["project-name"]}
                    className="space-y-2 w-full"
                    labelClassName="leading-5 text-foreground cursor-pointer"
                  >
                    <Input
                      {...fieldControlProps("project-name", errors["project-name"])}
                      aria-required
                      type="text"
                      placeholder="KMUTT Library room booking"
                      value={name}
                      autoFocus
                      onChange={(e) => {
                        setName(e.target.value);
                        clearFieldError("project-name");
                      }}
                      className="border-border bg-background text-foreground"
                    />
                  </FormField>

                  {/* Field 2: Client or product */}
                  <FormField
                    id="client-or-product"
                    label="Client or product"
                    required
                    error={errors["client-or-product"]}
                    className="space-y-2 w-full"
                    labelClassName="leading-5 text-foreground cursor-pointer"
                  >
                    <Input
                      {...fieldControlProps("client-or-product", errors["client-or-product"])}
                      aria-required
                      type="text"
                      placeholder="KMUTT Library"
                      value={clientOrProduct}
                      onChange={(e) => {
                        setClientOrProduct(e.target.value);
                        clearFieldError("client-or-product");
                      }}
                      className="border-border bg-background text-foreground"
                    />
                  </FormField>

                  {/* Field 3: Description */}
                  <FormField
                    id="project-description"
                    label="Description"
                    error={errors["project-description"]}
                    className="space-y-2 w-full"
                    labelClassName="leading-5 text-foreground cursor-pointer"
                  >
                    <Textarea
                      ref={textareaRef}
                      {...fieldControlProps("project-description", errors["project-description"])}
                      placeholder="Help students book a group study room on the library website without checking every room."
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        clearFieldError("project-description");
                      }}
                      style={{ maxHeight: `${maxTextareaHeight}px` }}
                      className="h-16 min-h-[64px] w-full rounded-[10px] border-border bg-background px-2.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring transition-colors resize-none"
                    />
                  </FormField>
                </div>
              </div>

              {/* Right Column: AI Checklist Card (w-[400px]) */}
              <div className="w-full lg:w-[400px] shrink-0">
                <div
                  ref={rightCardRef}
                  className="bg-card border border-border rounded-[14px] p-6 shadow-sm flex flex-col gap-4 w-full"
                >
                  <h2 className="font-heading font-medium text-[20px] leading-7 text-foreground">
                    What AI will use
                  </h2>

                  <div className="flex flex-col w-full">
                    {/* Item 1: Project description (Ticked) */}
                    <div className="flex items-center gap-2.5 py-2 w-full">
                      <div className="size-5 shrink-0 flex items-center justify-center text-[#497d00]">
                        <HugeIcon icon={Tick02Icon} size={18} className="text-[#497d00]" />
                      </div>
                      <span className="text-sm font-medium text-foreground">
                        Project description
                      </span>
                    </div>

                    {/* Item 2: Personas */}
                    <div className="flex items-center gap-2.5 py-2 w-full">
                      <div className="size-5 shrink-0 flex items-center justify-center">
                        <div className="size-3.5 rounded-full border border-muted-foreground/60" />
                      </div>
                      <span className="text-sm font-medium text-muted-foreground">
                        Personas
                      </span>
                    </div>

                    {/* Item 3: Design system */}
                    <div className="flex items-center gap-2.5 py-2 w-full">
                      <div className="size-5 shrink-0 flex items-center justify-center">
                        <div className="size-3.5 rounded-full border border-muted-foreground/60" />
                      </div>
                      <span className="text-sm font-medium text-muted-foreground">
                        Design system
                      </span>
                    </div>

                    {/* Item 4: Accessibility standard */}
                    <div className="flex items-center gap-2.5 py-2 w-full">
                      <div className="size-5 shrink-0 flex items-center justify-center">
                        <div className="size-3.5 rounded-full border border-muted-foreground/60" />
                      </div>
                      <span className="text-sm font-medium text-muted-foreground">
                        Accessibility standard
                      </span>
                    </div>

                    {/* Item 5: Brand colours */}
                    <div className="flex items-center gap-2.5 py-2 w-full">
                      <div className="size-5 shrink-0 flex items-center justify-center">
                        <div className="size-3.5 rounded-full border border-muted-foreground/60" />
                      </div>
                      <span className="text-sm font-medium text-muted-foreground">
                        Brand colours
                      </span>
                    </div>

                    {/* Item 6: CI guideline */}
                    <div className="flex items-center gap-2.5 py-2 w-full">
                      <div className="size-5 shrink-0 flex items-center justify-center">
                        <div className="size-3.5 rounded-full border border-muted-foreground/60" />
                      </div>
                      <span className="text-sm font-medium text-muted-foreground">
                        CI guideline
                      </span>
                    </div>

                    {/* Item 7: Tone of voice */}
                    <div className="flex items-center gap-2.5 py-2 w-full">
                      <div className="size-5 shrink-0 flex items-center justify-center">
                        <div className="size-3.5 rounded-full border border-muted-foreground/60" />
                      </div>
                      <span className="text-sm font-medium text-muted-foreground">
                        Tone of voice
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-muted-foreground leading-5">
                    You add the rest in the next step.
                  </p>
                </div>
              </div>
            </div>

            {/* 4. Footer Actions */}
            <div className="flex items-center justify-between w-full pt-2">
              <button
                type="button"
                onClick={() => router.back()}
                className="h-8 px-2.5 rounded-[10px] text-sm font-medium text-foreground hover:bg-muted bg-transparent transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="h-8 px-3 rounded-[10px] text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-none cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <HugeIcon icon={Loading03Icon} size={14} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  "Next: design intent"
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
