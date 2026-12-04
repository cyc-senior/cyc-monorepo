"use client";

import * as React from "react";
import { isAxiosError } from "axios";
import {
  cancelDraftPrompt,
  getUserStoryById,
  getDesignIntent,
  listPersonas,
  listUserStories,
  UserStoryItem,
  DesignIntentDetail,
  PersonaItem,
} from "@/lib/project-client";
import { storyCode } from "@/lib/design-cycle";
import { API_URL } from "@/lib/api-client";
import { fetchSse, readSseStream, sseErrorMessage } from "@/lib/sse";
import { estimateTokens } from "@/components/generation/use-job-stream";

/** The structured prompt the drafter returns (every field may be missing). */
export interface DraftedPrompt {
  goal?: string;
  problem?: string;
  mustUse?: string;
  comparisonQuestion?: string;
  variantA?: { name?: string; description?: string };
  variantB?: { name?: string; description?: string };
  personaId?: string;
  thought?: string;
  thoughtChars?: number;
  thoughtDurationSeconds?: number;
}

/** One progress frame of `GET .../rounds/draft-prompt/events`. */
interface DraftPromptEvent {
  status?: string;
  stage?: string;
  thought?: string;
  thoughtChars?: number;
  charsReceived?: number;
  thoughtDurationSeconds?: number;
  prompt?: DraftedPrompt;
}

/** No word from the drafting job for this long: it may be stuck. */
const STALL_MS = 2 * 60_000;

/**
 * Loads a story with the project's design intent and personas, then streams
 * the AI-drafted structured prompt for it. `onPrompt` receives the prompt
 * once drafted; progress, the model's reasoning and errors are returned.
 */
export function useDraftPrompt(
  projectId: string,
  storyId: string | null,
  onPrompt: (prompt: DraftedPrompt) => void
) {
  const [story, setStory] = React.useState<UserStoryItem | null>(null);
  const [intent, setIntent] = React.useState<DesignIntentDetail | null>(null);
  const [personas, setPersonas] = React.useState<PersonaItem[]>([]);
  /** The persona the prompt was drafted for. */
  const [draftedPersonaId, setDraftedPersonaId] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [backendStatus, setBackendStatus] = React.useState<string | null>(
    "Drafting your prompt with AI..."
  );
  const [thoughtText, setThoughtText] = React.useState<string>("");
  const [thoughtTokens, setThoughtTokens] = React.useState<number>(0);
  const [outputTokens, setOutputTokens] = React.useState<number>(0);
  const [thoughtDurationSeconds, setThoughtDurationSeconds] = React.useState<number | null>(null);

  const onPromptRef = React.useRef(onPrompt);
  React.useEffect(() => {
    onPromptRef.current = onPrompt;
  });
  const retryRef = React.useRef<() => void>(() => {});
  /** The designer stopped this draft (not a failure). */
  const [stopped, setStopped] = React.useState(false);
  /** No progress for STALL_MS while drafting. */
  const [stalled, setStalled] = React.useState(false);
  /** Aborts the current stream (set by the effect). */
  const abortRef = React.useRef<AbortController | null>(null);
  const stallTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Restarts the stall countdown; `false` stops it. */
  const watchStall = React.useCallback((active: boolean) => {
    clearTimeout(stallTimer.current);
    setStalled(false);
    if (active) {
      stallTimer.current = setTimeout(() => setStalled(true), STALL_MS);
    }
  }, []);

  React.useEffect(() => {
    let isCancelled = false;
    let abortController = new AbortController();
    abortRef.current = abortController;

    async function loadData(refresh = false) {
      if (!storyId || !projectId) return;

      abortController.abort();
      abortController = new AbortController();
      abortRef.current = abortController;

      setIsLoading(true);
      setError(null);
      setStopped(false);
      watchStall(false);
      setBackendStatus("Drafting your prompt with AI...");
      setThoughtText("");
      setThoughtTokens(0);
      setOutputTokens(0);
      setThoughtDurationSeconds(null);

      try {
        const [storyData, intentData, personaList, allStories] = await Promise.all([
          getUserStoryById(projectId, storyId),
          getDesignIntent(projectId).catch(() => null),
          listPersonas(projectId).catch(() => []),
          listUserStories(projectId).catch(() => []),
        ]);

        if (isCancelled || abortController.signal.aborted) return;

        const computedKey =
          storyData.storyKey ||
          (allStories.length > 0 ? storyCode(allStories, storyData) : undefined);
        setStory(computedKey ? { ...storyData, storyKey: computedKey } : storyData);
        setIntent(intentData);
        setPersonas(personaList);

        // The persona the prompt is written for: the story's own Scope
        // persona first, then a designer-written one, then any.
        const storyPersonaId = storyData.personaIds?.find((id) =>
          personaList.some((p) => p.id === id)
        );
        const defaultPersonaId =
          storyPersonaId ??
          personaList.find((p) => p.origin !== "AI")?.id ??
          personaList[0]?.id ??
          "";

        const savedDraft =
          !refresh &&
          storyData.draftPrompt &&
          typeof storyData.draftPrompt === "object"
            ? (storyData.draftPrompt as DraftedPrompt)
            : null;

        if (savedDraft) {
          const restoredPersonaId = savedDraft.personaId || defaultPersonaId;
          setDraftedPersonaId(restoredPersonaId);
          if (savedDraft.thought) {
            setThoughtText(savedDraft.thought);
          }
          const tokens = estimateTokens(
            savedDraft.thoughtChars ?? savedDraft.thought?.length
          );
          if (tokens > 0) setThoughtTokens(tokens);
          if (typeof savedDraft.thoughtDurationSeconds === "number") {
            setThoughtDurationSeconds(savedDraft.thoughtDurationSeconds);
          }
          onPromptRef.current(savedDraft);
          setIsLoading(false);
          setBackendStatus(null);
          return;
        }

        if (!refresh && storyData.draftStatus === "CANCELLED") {
          setStopped(true);
          setError(storyData.draftError ?? "Prompt drafting was cancelled.");
          setIsLoading(false);
          setBackendStatus(null);
          return;
        }

        if (storyData.draftStatus === "QUEUED" || storyData.draftStatus === "RUNNING") {
          setBackendStatus("Resuming AI prompt draft...");
          try {
            const cachedRaw = sessionStorage.getItem(`draft_trace:${storyId}`);
            if (cachedRaw) {
              const cached = JSON.parse(cachedRaw) as {
                thoughtText?: string;
                thoughtTokens?: number;
                outputTokens?: number;
                backendStatus?: string;
              };
              if (cached.thoughtText) setThoughtText(cached.thoughtText);
              if (cached.thoughtTokens) setThoughtTokens(cached.thoughtTokens);
              if (cached.outputTokens) setOutputTokens(cached.outputTokens);
              if (cached.backendStatus) setBackendStatus(cached.backendStatus);
            }
          } catch {}
        }

        const personaIdToUse = defaultPersonaId;
        setDraftedPersonaId(personaIdToUse);

        // Start SSE stream from backend to draft prompt
        const sseUrl = `${API_URL}/projects/${projectId}/rounds/draft-prompt/events?storyId=${storyId}${
          personaIdToUse ? `&personaId=${personaIdToUse}` : ""
        }${refresh ? "&refresh=true" : ""}`;

        try {
          const res = await fetchSse(sseUrl, abortController.signal);

          if (!res.ok || !res.body) {
            const errText = await res.text().catch(() => "");
            let errorMsg = `Backend stream failed (${res.status} ${res.statusText})`;
            try {
              const parsedErr = JSON.parse(errText);
              if (parsedErr?.message) errorMsg = parsedErr.message;
            } catch {
              if (errText) errorMsg += `: ${errText}`;
            }
            setError(errorMsg);
            setIsLoading(false);
            setBackendStatus(null);
            return;
          }

          // The backend reports a failure as an `event: error` frame whose
          // data is the plain error message (not JSON): surface it.
          const outcome: { drafted: boolean; error: string | null } = {
            drafted: false,
            error: null,
          };
          watchStall(true);
          await readSseStream(res.body, (event) => {
            if (event.type === "heartbeat") return;
            if (event.type === "error") {
              outcome.error = sseErrorMessage(event.data, "Drafting the prompt failed.");
              return false;
            }
            const parsed = event.data as DraftPromptEvent;
            if (!parsed || typeof parsed !== "object") return;
            watchStall(!parsed.prompt);
            if (parsed.status) setBackendStatus(parsed.status);
            if (parsed.thought) setThoughtText(parsed.thought);
            const tTokens = estimateTokens(
              parsed.thoughtChars ?? parsed.thought?.length
            );
            if (tTokens > 0) setThoughtTokens(tTokens);
            const oTokens = estimateTokens(parsed.charsReceived);
            if (oTokens > 0) setOutputTokens(oTokens);
            if (typeof parsed.thoughtDurationSeconds === "number") {
              setThoughtDurationSeconds(parsed.thoughtDurationSeconds);
            }
            if (!parsed.prompt) {
              try {
                sessionStorage.setItem(
                  `draft_trace:${storyId}`,
                  JSON.stringify({
                    thoughtText: parsed.thought,
                    thoughtTokens: tTokens || undefined,
                    outputTokens: oTokens || undefined,
                    backendStatus: parsed.status,
                  })
                );
              } catch {}
            }

            if (parsed.prompt) {
              try {
                sessionStorage.removeItem(`draft_trace:${storyId}`);
              } catch {}
              const pTokens = estimateTokens(
                parsed.prompt.thoughtChars ?? parsed.prompt.thought?.length
              );
              if (pTokens > 0) setThoughtTokens(pTokens);
              if (typeof parsed.prompt.thoughtDurationSeconds === "number") {
                setThoughtDurationSeconds(parsed.prompt.thoughtDurationSeconds);
              }
              onPromptRef.current(parsed.prompt);
              outcome.drafted = true;
              setIsLoading(false);
              setBackendStatus(null);
            }
          });

          if (!abortController.signal.aborted && !isCancelled) {
            if (outcome.error) {
              setError(outcome.error);
            } else if (!outcome.drafted) {
              setError("Drafting ended before the prompt was ready. Try again.");
            }
          }
        } catch (fetchErr: unknown) {
          if ((fetchErr as Error).name !== "AbortError") {
            const msg = (fetchErr as Error).message || "Failed to connect to prompt drafting service.";
            setError(msg);
          }
        } finally {
          clearTimeout(stallTimer.current);
          if (!isCancelled && !abortController.signal.aborted) {
            setStalled(false);
            setIsLoading(false);
            setBackendStatus(null);
          }
        }
      } catch (err: unknown) {
        if (!isCancelled && !abortController.signal.aborted) {
          const msg = (err as Error).message || "Failed to load project details for prompt drafting.";
          setError(msg);
          setIsLoading(false);
          setBackendStatus(null);
        }
      }
    }

    retryRef.current = () => {
      void loadData(true);
    };

    if (projectId && storyId) {
      void loadData();
    }

    return () => {
      isCancelled = true;
      abortController.abort();
      clearTimeout(stallTimer.current);
    };
  }, [projectId, storyId, watchStall]);

  const retry = React.useCallback(() => retryRef.current(), []);

  /**
   * Stops the draft on the server. Returns an error message to show, or null.
   * A draft that finished meanwhile is not an error: its stream delivers it.
   */
  const stop = React.useCallback(async (): Promise<string | null> => {
    if (!storyId) return null;
    try {
      const result = await cancelDraftPrompt(projectId, storyId);
      abortRef.current?.abort();
      clearTimeout(stallTimer.current);
      try {
        sessionStorage.removeItem(`draft_trace:${storyId}`);
      } catch {}
      setStalled(false);
      setStopped(true);
      setError(result.error);
      setIsLoading(false);
      setBackendStatus(null);
      return null;
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 409) return null;
      return "Couldn't stop drafting. Try again.";
    }
  }, [projectId, storyId]);

  return {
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
    retry,
    stop,
    stopped,
    stalled,
  };
}
