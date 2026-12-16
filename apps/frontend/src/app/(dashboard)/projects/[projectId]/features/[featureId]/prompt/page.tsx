"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { FieldError, FormAlert, fieldControlProps } from "@/components/ui/form-field";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  Tick02Icon,
  Alert02Icon,
  ArrowLeft01Icon,
  SparklesIcon,
  Loading03Icon,
  AiBrain01Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import {
  Trace,
  TraceLine,
  TraceIcon,
  TraceTitle,
  TraceDescription,
  TraceCollapsible,
  TraceCollapsibleTrigger,
  TraceCollapsibleContent,
} from "@/components/ui/trace";
import { cn } from "@/lib/utils";
import {
  updateUserStory,
  createDesignRound,
  startGenerationJob,
} from "@/lib/project-client";
import { useDraftPrompt } from "@/components/generation/use-draft-prompt";
import { useStoryBreadcrumbs } from "@/components/layout/use-story-breadcrumbs";
import { GherkinSteps } from "@/components/projects/features/ScenarioCard";
import { scenariosForPrompt } from "@/lib/scenario-steps";

/** The prompt's fields (their control ids), in page order. */
const FIELD_ORDER = [
  "prompt-goal",
  "prompt-problem",
  "prompt-must-use",
  "prompt-question",
  "prompt-a-name",
  "prompt-a-desc",
  "prompt-b-name",
  "prompt-b-desc",
] as const;

type PromptField = (typeof FIELD_ORDER)[number];

const MISSING_MESSAGES: Record<PromptField, string> = {
  "prompt-goal": "Add a goal.",
  "prompt-problem": "Describe the problem.",
  "prompt-must-use": "List what the designs must use.",
  "prompt-question": "Add the question testers compare.",
  "prompt-a-name": "Name Design A.",
  "prompt-a-desc": "Describe Design A.",
  "prompt-b-name": "Name Design B.",
  "prompt-b-desc": "Describe Design B.",
};

function ReviewStructuredPromptContent() {
  const params = useParams();
  const router = useRouter();

  const projectId = params.projectId as string;
  const storyId = params.featureId as string;
  useStoryBreadcrumbs(projectId, storyId, "Review prompt");


  // Editable prompt fields - strictly populated by backend AI response
  const [goalText, setGoalText] = React.useState("");
  const [isEditingGoal, setIsEditingGoal] = React.useState(false);

  const [problemText, setProblemText] = React.useState("");
  const [isEditingProblem, setIsEditingProblem] = React.useState(false);
  const [isSavingProblem, setIsSavingProblem] = React.useState(false);

  const [mustUseText, setMustUseText] = React.useState("");
  const [isEditingMustUse, setIsEditingMustUse] = React.useState(false);

  const [comparisonQuestion, setComparisonQuestion] = React.useState("");
  const [designAName, setDesignAName] = React.useState("");
  const [designADesc, setDesignADesc] = React.useState("");
  const [designBName, setDesignBName] = React.useState("");
  const [designBDesc, setDesignBDesc] = React.useState("");
  const [isEditingDiff, setIsEditingDiff] = React.useState(false);

  const [isGenerating, setIsGenerating] = React.useState(false);
  /** A failed save or generation (drafting failures come from the hook). */
  const [formError, setFormError] = React.useState<string | null>(null);
  const { errors, setErrors, setFieldError, clearFieldError, focusFirstError } =
    useFieldErrors<PromptField>();
  /** The round made by an earlier "Approve & generate" whose job did not start. */
  const createdRoundIdRef = React.useRef<string | null>(null);

  const {
    story,
    intent,
    personas,
    draftedPersonaId,
    error,
    setError,
    isLoading,
    backendStatus,
    thoughtText,
    thoughtTokens,
    outputTokens,
    thoughtDurationSeconds,
    retry: handleRetry,
    stop: stopDraft,
    stopped,
    stalled,
  } = useDraftPrompt(projectId, storyId, (p) => {
    if (p.goal) setGoalText(p.goal);
    if (p.problem) setProblemText(p.problem);
    if (p.mustUse) setMustUseText(p.mustUse);
    if (p.comparisonQuestion) setComparisonQuestion(p.comparisonQuestion);
    if (p.variantA?.name) setDesignAName(p.variantA.name);
    if (p.variantA?.description) setDesignADesc(p.variantA.description);
    if (p.variantB?.name) setDesignBName(p.variantB.name);
    if (p.variantB?.description) setDesignBDesc(p.variantB.description);
  });
  // Reasoning stays open while it streams and folds away once drafting ends.
  const [thoughtOpen, setThoughtOpen] = React.useState(true);
  const [prevLoading, setPrevLoading] = React.useState(isLoading);
  if (prevLoading !== isLoading) {
    setPrevLoading(isLoading);
    setThoughtOpen(isLoading);
  }

  // Designer-written personas come before AI-drafted ones when none is picked.
  const personasByPriority = React.useMemo(
    () =>
      [...personas].sort(
        (a, b) => Number(a.origin === "AI") - Number(b.origin === "AI")
      ),
    [personas]
  );

  // The persona the designer picked, else the one the prompt was drafted for.
  const [personaChoice, setSelectedPersonaId] = React.useState<string | null>(null);
  const selectedPersonaId = personaChoice ?? draftedPersonaId;

  // Choices: designer-written personas. An AI-drafted persona shows only
  // when it is already chosen (e.g. a saved draft) or the story targets it.
  const personaOptions = React.useMemo(
    () =>
      personas.filter(
        (p) =>
          p.origin !== "AI" ||
          p.id === selectedPersonaId ||
          Boolean(story?.personaIds?.includes(p.id))
      ),
    [personas, selectedPersonaId, story?.personaIds]
  );

  // The goal only shapes this prompt. It is not written back to the story:
  // the story's acceptance criteria are the designer's, not the AI's goal.
  const handleToggleGoal = () => setIsEditingGoal((editing) => !editing);

  const handleSaveProblem = async () => {
    if (!isEditingProblem) {
      setIsEditingProblem(true);
      return;
    }
    if (!problemText.trim()) {
      setFieldError("prompt-problem", MISSING_MESSAGES["prompt-problem"]);
      focusFirstError(["prompt-problem"]);
      return;
    }
    if (!storyId) {
      setIsEditingProblem(false);
      return;
    }
    setIsSavingProblem(true);
    setFormError(null);
    try {
      await updateUserStory(projectId, storyId, { problemStatement: problemText });
      setIsEditingProblem(false);
    } catch (e) {
      console.error("Failed to persist problem", e);
      // Stay in edit mode so the text can be fixed or saved again.
      const server = serverFieldErrors<PromptField>(
        e,
        { problemStatement: "prompt-problem" },
        { fallback: "Couldn't save the problem." }
      );
      setErrors((prev) => ({ ...prev, ...server.fieldErrors }));
      setFormError(server.formError);
      focusFirstError(["prompt-problem"]);
    } finally {
      setIsSavingProblem(false);
    }
  };

  const handleRetryDraft = () => {
    setErrors({});
    setFormError(null);
    handleRetry();
  };

  const [confirmStop, setConfirmStop] = React.useState(false);
  const [isStopping, setIsStopping] = React.useState(false);
  const handleStopDraft = async () => {
    setIsStopping(true);
    const failure = await stopDraft();
    setIsStopping(false);
    setConfirmStop(false);
    setFormError(failure);
  };

  const handleApproveAndGenerate = async () => {
    if (!storyId) return;

    // Generating from a blank prompt wastes a round and an LLM job.
    const values: Record<PromptField, string> = {
      "prompt-goal": goalText,
      "prompt-problem": problemText,
      "prompt-must-use": mustUseText,
      "prompt-question": comparisonQuestion,
      "prompt-a-name": designAName,
      "prompt-a-desc": designADesc,
      "prompt-b-name": designBName,
      "prompt-b-desc": designBDesc,
    };
    const missing: FieldErrors<PromptField> = {};
    for (const field of FIELD_ORDER) {
      if (!values[field].trim()) missing[field] = MISSING_MESSAGES[field];
    }
    setErrors(missing);
    setFormError(null);
    if (Object.keys(missing).length > 0) {
      // Open the cards with a gap, so each message sits under its input.
      if (missing["prompt-goal"]) setIsEditingGoal(true);
      if (missing["prompt-problem"]) setIsEditingProblem(true);
      if (missing["prompt-must-use"]) setIsEditingMustUse(true);
      const diffFields: PromptField[] = [
        "prompt-question",
        "prompt-a-name",
        "prompt-a-desc",
        "prompt-b-name",
        "prompt-b-desc",
      ];
      if (diffFields.some((field) => missing[field])) setIsEditingDiff(true);
      focusFirstError([...FIELD_ORDER]);
      return;
    }

    setError(null);
    setIsGenerating(true);

    try {
      // Persist any manual prompt edits to the UserStory before starting generation
      // so cancelling or navigating back restores the exact reviewed prompt.
      await updateUserStory(projectId, storyId, {
        draftPrompt: {
          goal: goalText,
          problem: problemText,
          mustUse: mustUseText,
          comparisonQuestion,
          variantA: { name: designAName, description: designADesc },
          variantB: { name: designBName, description: designBDesc },
          ...(selectedPersonaId ? { personaId: selectedPersonaId } : {}),
          ...(thoughtTokens > 0 ? { thoughtChars: thoughtTokens * 4 } : {}),
          ...(thoughtDurationSeconds !== null ? { thoughtDurationSeconds } : {}),
        },
      }).catch(() => {});

      const roundTitle = story?.title
        ? `Design Round: ${story.title.length > 50 ? story.title.slice(0, 47) + "..." : story.title}`
        : "Design Round";
      // If starting the job failed after the round was made, a retry reuses
      // that round instead of leaving an empty one behind.
      const roundId =
        createdRoundIdRef.current ??
        (await createDesignRound(projectId, {
          title: roundTitle,
          storyId,
        })).id;
      createdRoundIdRef.current = roundId;

      const selectedPersona = personas.find((p) => p.id === selectedPersonaId);
      const personaSummary = selectedPersona
        ? `${selectedPersona.name}${selectedPersona.age ? `, ${selectedPersona.age}` : ""}. ${selectedPersona.shortDescription || ""}`
        : "Target end user.";

      const brief = `Goal: ${goalText}. User: ${personaSummary}. Problem: ${problemText}. Constraints: ${mustUseText}. Variant A: ${designAName} (${designADesc}). Variant B: ${designBName} (${designBDesc}). Evaluation: ${comparisonQuestion}.`;
      await startGenerationJob(projectId, roundId, {
        // The API takes 4,000 characters; long scenarios are named only (the server reads their steps).
        prompt: brief + scenariosForPrompt(story?.scenarios ?? [], 4000 - brief.length),
        storyIds: [storyId],
        personaIds: selectedPersonaId ? [selectedPersonaId] : personasByPriority.slice(0, 5).map((p) => p.id),
        synthesizePersona: Boolean(!selectedPersonaId && personas.length === 0),
      });

      // The build is followed in the round's chat, design by design.
      router.push(`/projects/${projectId}/rounds/${roundId}/refine`);
    } catch (err: unknown) {
      const fallback = "Couldn't start the generation.";
      const server = serverFieldErrors(err, ["prompt"], { fallback });
      // "prompt" is built from every field, so its message belongs up top.
      setFormError(
        server.fieldErrors.prompt
          ? `${fallback} ${server.fieldErrors.prompt}`
          : server.formError
      );
    } finally {
      setIsGenerating(false);
    }
  };

  if (!storyId) {
    return (
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-10 py-12 text-center">
        <p className="text-muted-foreground">No feature specified.</p>
        <Button asChild className="mt-4">
          <Link href={`/projects/${projectId}/features/new`}>Create feature</Link>
        </Button>
      </div>
    );
  }

  const selectedPersonaObj = personas.find((p) => p.id === selectedPersonaId);
  const fallbackPersona = personasByPriority[0];
  const personaDisplay = selectedPersonaObj
    ? `${selectedPersonaObj.name}${selectedPersonaObj.age ? `, ${selectedPersonaObj.age}` : ""}`
    : fallbackPersona
    ? `${fallbackPersona.name}${fallbackPersona.age ? `, ${fallbackPersona.age}` : ""}`
    : "Primary persona";

  return (
    <div className="w-full p-10 flex flex-col gap-6">
      {/* Page Header */}
      <div className="space-y-2">
        <h1 className="text-3xl sm:text-4xl font-heading font-medium tracking-tight text-foreground">
          Review the structured prompt
        </h1>
        <p className="text-base text-muted-foreground leading-relaxed">
          AI drafted this from your feature, its scenarios and your design intent. Nothing is generated until you approve it.
        </p>
        <div>
          <span className="inline-block rounded-[10px] bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
            Version 1
          </span>
        </div>
      </div>

      {error && (
        <Alert variant={stopped ? "default" : "destructive"}>
          <HugeIcon icon={Alert02Icon} size={16} />
          <AlertTitle>{stopped ? "Drafting stopped" : "Generation error"}</AlertTitle>
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
            <span className="leading-relaxed">{error}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRetryDraft}
              disabled={isLoading}
              className={cn(
                "h-8 gap-1.5 self-start sm:self-auto cursor-pointer shrink-0",
                !stopped &&
                  "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              )}
            >
              <HugeIcon icon={isLoading ? Loading03Icon : RefreshIcon} size={14} className={cn(isLoading && "animate-spin")} />
              <span>{isLoading ? "Retrying..." : stopped ? "Draft again" : "Try again"}</span>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isLoading && stalled && (
        <Alert>
          <HugeIcon icon={Alert02Icon} size={16} />
          <AlertTitle>No update from the AI for 2 minutes</AlertTitle>
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
            <span className="leading-relaxed">
              It may be waiting for a free AI worker, or it may be stuck. Keep waiting, or stop and draft again.
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmStop(true)}
              className="h-8 self-start sm:self-auto cursor-pointer shrink-0"
            >
              Stop drafting
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <FormAlert message={formError} />

      {/* Two-Column Layout */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Column */}
        <div className="flex-1 space-y-4 w-full">
          {/* Card 1: Goal */}
          <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-heading font-medium text-foreground">
                Goal
              </h2>
              <Button
                variant="ghost"
                size="sm"
                disabled={isLoading}
                onClick={handleToggleGoal}
                className="h-7 px-2 text-xs font-medium text-foreground hover:bg-muted rounded-[8px] cursor-pointer"
              >
                <span>{isEditingGoal ? "Done" : "Edit"}</span>
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-2 pt-1">
                <Skeleton className="h-4 w-full rounded-md" />
                <Skeleton className="h-4 w-3/4 rounded-md" />
              </div>
            ) : isEditingGoal ? (
              <Input
                {...fieldControlProps("prompt-goal", errors["prompt-goal"])}
                aria-label="Goal"
                value={goalText}
                onChange={(e) => {
                  setGoalText(e.target.value);
                  clearFieldError("prompt-goal");
                }}
                className="rounded-[10px] text-sm"
              />
            ) : (
              <p className="text-base text-foreground leading-relaxed">
                {goalText}
              </p>
            )}
            {!isLoading && <FieldError id="prompt-goal" error={errors["prompt-goal"]} />}
          </div>

          {/* Card 2: User & persona */}
          <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-heading font-medium text-foreground">
                User & persona
              </h2>
            </div>

            {isLoading ? (
              <div className="space-y-2 pt-1">
                <Skeleton className="h-9 w-full rounded-[10px]" />
                <Skeleton className="h-4 w-2/3 rounded-md" />
              </div>
            ) : (
              <div className="space-y-3">
                <Select
                  value={selectedPersonaId}
                  onValueChange={(val) => setSelectedPersonaId(val)}
                >
                  <SelectTrigger className="w-full rounded-[10px]">
                    <SelectValue placeholder="Select target persona" />
                  </SelectTrigger>
                  <SelectContent>
                    {personaOptions.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} {p.age ? `(${p.age})` : ""} - {p.shortDescription || "No description"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {selectedPersonaObj && (
                  <div className="rounded-[10px] bg-muted/50 border border-border/60 p-3 space-y-1">
                    <p className="text-sm font-medium text-foreground">
                      {selectedPersonaObj.name}
                      {selectedPersonaObj.age ? `, ${selectedPersonaObj.age}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {selectedPersonaObj.shortDescription || "Target persona for this workflow."}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Card 3: Problem */}
          <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-heading font-medium text-foreground">
                Problem
              </h2>
              <Button
                variant="ghost"
                size="sm"
                disabled={isLoading || isSavingProblem}
                onClick={handleSaveProblem}
                className="h-7 px-2 text-xs font-medium text-foreground hover:bg-muted rounded-[8px] cursor-pointer"
              >
                <span>{isSavingProblem ? "Saving..." : isEditingProblem ? "Done" : "Edit"}</span>
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-2 pt-1">
                <Skeleton className="h-4 w-full rounded-md" />
                <Skeleton className="h-4 w-4/5 rounded-md" />
              </div>
            ) : isEditingProblem ? (
              <Textarea
                {...fieldControlProps("prompt-problem", errors["prompt-problem"])}
                aria-label="Problem"
                rows={2}
                value={problemText}
                onChange={(e) => {
                  setProblemText(e.target.value);
                  clearFieldError("prompt-problem");
                }}
                className="rounded-[10px] text-sm"
              />
            ) : (
              <p className="text-base text-foreground leading-relaxed">
                {problemText}
              </p>
            )}
            {!isLoading && <FieldError id="prompt-problem" error={errors["prompt-problem"]} />}
          </div>

          {/* Card 4: Must use */}
          <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-heading font-medium text-foreground">
                Must use
              </h2>
              <Button
                variant="ghost"
                size="sm"
                disabled={isLoading}
                onClick={() => setIsEditingMustUse((prev) => !prev)}
                className="h-7 px-2 text-xs font-medium text-foreground hover:bg-muted rounded-[8px] cursor-pointer"
              >
                <span>{isEditingMustUse ? "Done" : "Edit"}</span>
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-2 pt-1">
                <Skeleton className="h-4 w-full rounded-md" />
                <Skeleton className="h-4 w-5/6 rounded-md" />
              </div>
            ) : isEditingMustUse ? (
              <Textarea
                {...fieldControlProps("prompt-must-use", errors["prompt-must-use"])}
                aria-label="Must use"
                rows={2}
                value={mustUseText}
                onChange={(e) => {
                  setMustUseText(e.target.value);
                  clearFieldError("prompt-must-use");
                }}
                className="rounded-[10px] text-sm"
              />
            ) : (
              <p className="text-base text-foreground leading-relaxed">
                {mustUseText}
              </p>
            )}
            {!isLoading && <FieldError id="prompt-must-use" error={errors["prompt-must-use"]} />}
          </div>

          {/* Acceptance scenarios, read-only here */}
          {story && (
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-heading font-medium text-foreground">
                  Scenarios
                </h2>
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-7 px-2 text-xs font-medium text-foreground hover:bg-muted rounded-[8px] cursor-pointer"
                >
                  <Link href={`/projects/${projectId}/features/${storyId}`}>Edit scenarios</Link>
                </Button>
              </div>
              {story.scenarios?.length ? (
                <ul className="space-y-3">
                  {story.scenarios.map((scenario) => (
                    <li key={scenario.id} className="rounded-[10px] border border-border p-3 space-y-2">
                      <p className="text-sm font-medium text-foreground">{scenario.name}</p>
                      <GherkinSteps steps={scenario.steps} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  This feature has no scenarios yet. AI designs better when it knows how you will check the result.
                </p>
              )}
            </div>
          )}

          {/* Card 5: How A and B differ */}
          <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-heading font-medium text-foreground">
                How A and B differ
              </h2>
              <Button
                variant="ghost"
                size="sm"
                disabled={isLoading}
                onClick={() => setIsEditingDiff((prev) => !prev)}
                className="h-7 px-2 text-xs font-medium text-foreground hover:bg-muted rounded-[8px] cursor-pointer"
              >
                <span>{isEditingDiff ? "Done" : "Edit"}</span>
              </Button>
            </div>

            {/* Comparison question section */}
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground block">
                Testers compare
              </span>
              {isLoading ? (
                <Skeleton className="h-5 w-3/4 rounded-md" />
              ) : isEditingDiff ? (
                <Input
                  {...fieldControlProps("prompt-question", errors["prompt-question"])}
                  aria-label="Testers compare"
                  value={comparisonQuestion}
                  onChange={(e) => {
                    setComparisonQuestion(e.target.value);
                    clearFieldError("prompt-question");
                  }}
                  className="rounded-[10px] text-sm"
                />
              ) : (
                <h3 className="text-base font-semibold text-foreground">
                  {comparisonQuestion}
                </h3>
              )}
              {!isLoading && <FieldError id="prompt-question" error={errors["prompt-question"]} />}
            </div>

            {/* Side-by-side Variant Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Design A Box */}
              <div className="rounded-[10px] border border-border p-4 space-y-2 bg-card">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#f5a3f0] block" />
                  <span className="text-sm font-medium text-muted-foreground">
                    Design A
                  </span>
                </div>
                {isLoading ? (
                  <div className="space-y-2 pt-1">
                    <Skeleton className="h-4 w-1/2 rounded-md" />
                    <Skeleton className="h-3 w-5/6 rounded-md" />
                  </div>
                ) : isEditingDiff ? (
                  <div className="space-y-2 pt-1">
                    <Input
                      {...fieldControlProps("prompt-a-name", errors["prompt-a-name"])}
                      aria-label="Design A name"
                      value={designAName}
                      onChange={(e) => {
                        setDesignAName(e.target.value);
                        clearFieldError("prompt-a-name");
                      }}
                      placeholder="Variant name"
                      className="text-xs rounded-md h-7"
                    />
                    <FieldError id="prompt-a-name" error={errors["prompt-a-name"]} />
                    <Textarea
                      {...fieldControlProps("prompt-a-desc", errors["prompt-a-desc"])}
                      aria-label="Design A description"
                      rows={2}
                      value={designADesc}
                      onChange={(e) => {
                        setDesignADesc(e.target.value);
                        clearFieldError("prompt-a-desc");
                      }}
                      placeholder="Description"
                      className="text-xs rounded-md"
                    />
                    <FieldError id="prompt-a-desc" error={errors["prompt-a-desc"]} />
                  </div>
                ) : (
                  <>
                    <h4 className="text-base font-semibold text-foreground">
                      {designAName}
                    </h4>
                    <p className="text-sm text-foreground/90 leading-relaxed">
                      {designADesc}
                    </p>
                    <FieldError id="prompt-a-name" error={errors["prompt-a-name"]} />
                    <FieldError id="prompt-a-desc" error={errors["prompt-a-desc"]} />
                  </>
                )}
              </div>

              {/* Design B Box */}
              <div className="rounded-[10px] border border-border p-4 space-y-2 bg-card">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#4d9bff] block" />
                  <span className="text-sm font-medium text-muted-foreground">
                    Design B
                  </span>
                </div>
                {isLoading ? (
                  <div className="space-y-2 pt-1">
                    <Skeleton className="h-4 w-1/2 rounded-md" />
                    <Skeleton className="h-3 w-5/6 rounded-md" />
                  </div>
                ) : isEditingDiff ? (
                  <div className="space-y-2 pt-1">
                    <Input
                      {...fieldControlProps("prompt-b-name", errors["prompt-b-name"])}
                      aria-label="Design B name"
                      value={designBName}
                      onChange={(e) => {
                        setDesignBName(e.target.value);
                        clearFieldError("prompt-b-name");
                      }}
                      placeholder="Variant name"
                      className="text-xs rounded-md h-7"
                    />
                    <FieldError id="prompt-b-name" error={errors["prompt-b-name"]} />
                    <Textarea
                      {...fieldControlProps("prompt-b-desc", errors["prompt-b-desc"])}
                      aria-label="Design B description"
                      rows={2}
                      value={designBDesc}
                      onChange={(e) => {
                        setDesignBDesc(e.target.value);
                        clearFieldError("prompt-b-desc");
                      }}
                      placeholder="Description"
                      className="text-xs rounded-md"
                    />
                    <FieldError id="prompt-b-desc" error={errors["prompt-b-desc"]} />
                  </div>
                ) : (
                  <>
                    <h4 className="text-base font-semibold text-foreground">
                      {designBName}
                    </h4>
                    <p className="text-sm text-foreground/90 leading-relaxed">
                      {designBDesc}
                    </p>
                    <FieldError id="prompt-b-name" error={errors["prompt-b-name"]} />
                    <FieldError id="prompt-b-desc" error={errors["prompt-b-desc"]} />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="w-full lg:w-[400px] shrink-0 space-y-4 lg:sticky lg:top-6 self-start">
          {/* Live AI trace while drafting (shadcn Trace) */}
          {(backendStatus || thoughtText) && (
            <div className="rounded-[14px] border border-border bg-card p-4 shadow-xs">
              <Trace>
                <TraceCollapsible open={thoughtOpen} onOpenChange={setThoughtOpen}>
                  <TraceCollapsibleTrigger disabled={!thoughtText}>
                    <TraceLine status={isLoading ? "running" : undefined}>
                      <TraceIcon>
                        <HugeIcon
                          icon={isLoading ? Loading03Icon : AiBrain01Icon}
                          size={16}
                          className={cn(isLoading && "animate-spin")}
                        />
                      </TraceIcon>
                      <TraceTitle>
                        {isLoading
                          ? backendStatus ||
                            (outputTokens > 0
                              ? "Drafting your prompt with AI…"
                              : "Reasoning about prompt strategy…")
                          : thoughtDurationSeconds
                            ? `Thought for ${thoughtDurationSeconds} second${thoughtDurationSeconds === 1 ? "" : "s"}`
                            : "AI strategy reasoning"}
                      </TraceTitle>
                      {(isLoading ? outputTokens || thoughtTokens : thoughtTokens) > 0 && (
                        <TraceDescription>
                          {(isLoading ? outputTokens || thoughtTokens : thoughtTokens).toLocaleString()} tokens
                        </TraceDescription>
                      )}
                    </TraceLine>
                  </TraceCollapsibleTrigger>
                  {thoughtText && (
                    <TraceCollapsibleContent>
                      <p className="max-h-56 overflow-y-auto whitespace-pre-wrap text-xs select-text">
                        {thoughtText}
                      </p>
                    </TraceCollapsibleContent>
                  )}
                </TraceCollapsible>
              </Trace>
            </div>
          )}

          {/* Built from Card */}
          <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
            <h3 className="font-heading font-medium text-xl text-foreground">
              Built from
            </h3>

            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <HugeIcon icon={Tick02Icon} size={18} className="text-[#497d00] shrink-0" />
                <span className="text-sm font-medium text-foreground">
                  {story?.storyKey || "F1"} feature
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <HugeIcon icon={Tick02Icon} size={18} className="text-[#497d00] shrink-0" />
                <span className="text-sm font-medium text-foreground">
                  Problem statement
                </span>
              </div>

              {Boolean(story?.scenarios?.length) && (
                <div className="flex items-center gap-2.5">
                  <HugeIcon icon={Tick02Icon} size={18} className="text-[#497d00] shrink-0" />
                  <span className="text-sm font-medium text-foreground">
                    {story?.scenarios?.length} acceptance {story?.scenarios?.length === 1 ? "scenario" : "scenarios"}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <HugeIcon icon={Tick02Icon} size={18} className="text-[#497d00] shrink-0" />
                <span className="text-sm font-medium text-foreground">
                  Design intent: {intent?.designSystem === "MUI" ? "MUI" : "shadcn"}, brand, tone
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <HugeIcon icon={Tick02Icon} size={18} className="text-[#497d00] shrink-0" />
                <span className="text-sm font-medium text-foreground">
                  Persona: {personaDisplay}
                </span>
              </div>
            </div>
          </div>

          {/* Before you generate Card */}
          <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-3">
            <h3 className="font-heading font-medium text-xl text-foreground">
              Before you generate
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Check that “How A and B differ” names one clear difference. Two variants that differ in many ways are hard to compare.
            </p>
          </div>
        </div>
      </div>

      {/* Footer Navigation */}
      <div className="flex items-center justify-between pt-4 border-t border-border">
        <Button
          type="button"
          variant="ghost"
          asChild
          className="rounded-[10px] h-8 px-3 font-medium text-sm text-foreground hover:bg-muted cursor-pointer"
        >
          <Link href={`/projects/${projectId}/features/${storyId}`}>
            <HugeIcon icon={ArrowLeft01Icon} size={16} />
            <span>Back</span>
          </Link>
        </Button>

        {isLoading && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmStop(true)}
            className="ml-auto mr-2 rounded-[10px] h-8 px-3 font-medium text-sm cursor-pointer"
          >
            Stop drafting
          </Button>
        )}

        <Button
          onClick={handleApproveAndGenerate}
          disabled={isGenerating || isLoading}
          className="gap-2 rounded-[10px] h-8 px-4 font-medium text-sm bg-[#9ae600] text-[#35530e] hover:bg-[#8ee000] cursor-pointer shadow-2xs"
        >
          <HugeIcon icon={SparklesIcon} size={16} />
          <span>{isGenerating ? "Generating variants..." : "Approve & generate A and B"}</span>
        </Button>
      </div>

      <Dialog open={confirmStop} onOpenChange={(open) => !isStopping && setConfirmStop(open)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Stop drafting?</DialogTitle>
            <DialogDescription>
              The AI stops writing this prompt and its progress is lost. You can draft it again any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmStop(false)} disabled={isStopping}>
              Keep drafting
            </Button>
            <Button type="button" variant="destructive" onClick={() => void handleStopDraft()} disabled={isStopping}>
              {isStopping ? "Stopping…" : "Stop drafting"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ReviewStructuredPromptPage() {
  return (
    <React.Suspense
      fallback={
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-10 py-12 text-center text-muted-foreground">
          Loading prompt review...
        </div>
      }
    >
      <ReviewStructuredPromptContent />
    </React.Suspense>
  );
}
