import { apiFetch, apiFetchWithCache, CACHE_MINUTES } from "./api-client";
import type { ScenarioStep } from "./scenario-steps";

/** Read options for cached GETs. */
export interface ReadOptions {
  /** Skip the cache and fetch again (polling, explicit refresh). */
  fresh?: boolean;
}

export type ProjectPlatform = "DESKTOP" | "MOBILE" | "TABLET";

export type ProjectRole =
  | "DESIGNER"
  | "PROJECT_MANAGER"
  | "PRODUCT_OWNER"
  | "CLIENT"
  | "DEVELOPER";

export interface CreateProjectPayload {
  name: string;
  clientOrProduct: string;
  platforms: ProjectPlatform[];
  description?: string | null;
  targetAudience?: string | null;
}

export interface ProjectDetails {
  id: string;
  workspaceId: string;
  name: string;
  clientOrProduct: string;
  platforms: ProjectPlatform[];
  description?: string | null;
  targetAudience?: string | null;
  status: string;
  /** The viewer's role on this project. */
  role?: ProjectRole;
  createdAt: string;
  updatedAt: string;
}

export type UiLibrary = "SHADCN" | "MUI";

export type IconSetId =
  | "LUCIDE"
  | "MATERIAL_SYMBOLS"
  | "HUGEICONS"
  | "HEROICONS"
  | "TABLER"
  | "PHOSPHOR";

/** A brand colour outside the standard roles. */
export interface ExtraColor {
  name: string;
  hex: string;
  usage: string;
}

export interface DesignIntentPayload {
  statement?: string;
  designSystem: UiLibrary;
  designStandards?: string[];
  designGuidelines?: string;
  primaryColor: string;
  /** Null: the design system's own colour. The same for the roles below. */
  secondaryColor?: string | null;
  accentColor?: string | null;
  neutralColor?: string | null;
  successColor?: string | null;
  warningColor?: string | null;
  errorColor?: string | null;
  infoColor?: string | null;
  extraColors?: ExtraColor[];
  /** Google Fonts families; null: the design system's own font. */
  headingFont?: string | null;
  bodyFont?: string | null;
  iconSet?: IconSetId;
  brandGuidelines?: string;
  toneOfVoice?: string;
}

export interface DesignIntentDetail {
  id?: string;
  projectId?: string;
  statement?: string | null;
  designSystem?: UiLibrary | string;
  designStandards?: string[];
  designGuidelines?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
  neutralColor?: string | null;
  successColor?: string | null;
  warningColor?: string | null;
  errorColor?: string | null;
  infoColor?: string | null;
  extraColors?: ExtraColor[];
  headingFont?: string | null;
  bodyFont?: string | null;
  iconSet?: IconSetId;
  brandGuidelines?: string | null;
  toneOfVoice?: string | null;
  legacyBrief?: unknown;
  version?: number;
  // Aliases for compatibility with other views
  brandColorPrimary?: string | null;
  brandColorSecondary?: string | null;
  brandColorAccent?: string | null;
  brandNotes?: string | null;
  voiceTone?: string | null;
  designPrinciples?: string[];
}

export interface PersonaPayload {
  name: string;
  age?: number;
  shortDescription: string;
  behavioralConsiderations?: string[];
  frustrations?: string[];
  goals?: string[];
  tasks?: string[];
}

export interface PersonaItem {
  id: string;
  projectId: string;
  origin: "MANUAL" | "AI";
  generationJobId?: string | null;
  name: string;
  age?: number | null;
  shortDescription: string;
  behavioralConsiderations?: string[];
  frustrations?: string[];
  goals?: string[];
  tasks?: string[];
  createdAt?: string | Date;
  updatedAt?: string | Date;
  // Aliases for compatibility with other views
  role?: string;
  description?: string;
  painPoints?: string[];
}

export interface ProjectMemberUser {
  id: string;
  name: string | null;
  email: string;
  image?: string | null;
}

export interface ProjectMemberItem {
  id: string;
  role: ProjectRole;
  joinedAt: string;
  user: ProjectMemberUser;
}

export interface UserStoryItem {
  id: string;
  projectId: string;
  title: string;
  description?: string | null;
  acceptanceCriteria?: string | null;
  problemStatement?: string | null;
  draftPrompt?: Record<string, unknown> | null;
  draftStatus?: "IDLE" | "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  draftError?: string | null;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
  // Client parsed / display helpers
  storyKey?: string;
  role?: string;
  want?: string;
  benefit?: string;
  successMetric?: string;
  /** Personas the story targets (its Scope), stored as story-persona links. */
  personaIds?: string[];
  screenScope?: string[];
  devices?: string[];
  /** The feature's Gherkin acceptance scenarios, in order. */
  scenarios?: ScenarioItem[];
  /** Where the story's design cycle stands; null before its prompt is approved. */
  designCycle?: StoryDesignCycle | null;
}

/** What the UI calls a Feature. The API and database keep the name user story. */
export type FeatureItem = UserStoryItem;

/** One Gherkin acceptance scenario of a feature. */
export interface ScenarioItem {
  id: string;
  storyId: string;
  name: string;
  position: number;
  steps: ScenarioStep[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ScenarioPayload {
  name: string;
  steps: ScenarioStep[];
}

export interface StoryDesignCycle {
  roundId: string;
  roundNumber: number;
  roundStatus: string;
  /** Designs in the round (archived excluded). */
  variantCount: number;
  /** Designs approved for testing. */
  approvedCount: number;
  /** A generation in progress, if any. */
  activeJob: { id: string; status: string; refinement: boolean } | null;
}

export interface CreateUserStoryPayload {
  title: string;
  description?: string | null;
  acceptanceCriteria?: string | null;
  problemStatement?: string | null;
  status?: "DRAFT" | "READY" | "IN_PROGRESS" | "DONE" | "ARCHIVED";
  /** Personas the story targets; replaces the current list on update. */
  personaIds?: string[];
}

export interface DesignRoundItem {
  id: string;
  projectId: string;
  roundNumber?: number;
  title?: string | null;
  parentRoundId?: string | null;
  status?: string;
  createdAt: string;
}

export interface CreateDesignRoundPayload {
  title?: string | null;
  parentRoundId?: string | null;
  /** The user story this round designs. */
  storyId?: string | null;
}

export interface GenerationJobItem {
  id: string;
  roundId: string;
  status: string;
  createdAt: string;
}

export interface StartGenerationJobPayload {
  prompt: string;
  variantCount?: number;
  storyIds?: string[];
  personaIds?: string[];
  synthesizePersona?: boolean;
  baseVariantId?: string;
  idempotencyKey?: string;
}

/** Project API calls (create: `createProject` in services/project.service) */
export async function getProject(
  projectId: string,
  options: ReadOptions = {}
): Promise<ProjectDetails> {
  return apiFetchWithCache<ProjectDetails>(`/projects/${projectId}`, {
    cacheMinutes: CACHE_MINUTES.shared,
    forceRefresh: options.fresh,
  });
}

export async function getProjectById(
  projectId: string,
  options?: ReadOptions
): Promise<ProjectDetails> {
  return getProject(projectId, options);
}

export async function updateProject(
  projectId: string,
  payload: Partial<CreateProjectPayload>
): Promise<ProjectDetails> {
  return apiFetch<ProjectDetails>(`/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

/** Design intent API calls */
export async function getDesignIntent(
  projectId: string
): Promise<DesignIntentDetail> {
  return apiFetchWithCache<DesignIntentDetail>(`/projects/${projectId}/design-intent`, {
    cacheMinutes: CACHE_MINUTES.stable,
  });
}

export async function putDesignIntent(
  projectId: string,
  payload: DesignIntentPayload
): Promise<DesignIntentDetail> {
  return apiFetch<DesignIntentDetail>(`/projects/${projectId}/design-intent`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Persona API calls */
export async function listPersonas(
  projectId: string,
  origin?: "MANUAL" | "AI"
): Promise<PersonaItem[]> {
  const query = origin ? `?origin=${origin}` : "";
  const res = await apiFetchWithCache<PersonaItem[] | { data: PersonaItem[] }>(
    `/projects/${projectId}/personas${query}`,
    { cacheMinutes: CACHE_MINUTES.stable }
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function createPersona(
  projectId: string,
  payload: PersonaPayload
): Promise<PersonaItem> {
  return apiFetch<PersonaItem>(`/projects/${projectId}/personas`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deletePersona(
  projectId: string,
  personaId: string
): Promise<void> {
  return apiFetch<void>(`/projects/${projectId}/personas/${personaId}`, {
    method: "DELETE",
  });
}

/** Members API calls */
export async function listProjectMembers(
  projectId: string
): Promise<ProjectMemberItem[]> {
  const res = await apiFetchWithCache<ProjectMemberItem[] | { data: ProjectMemberItem[] }>(
    `/projects/${projectId}/members`,
    { cacheMinutes: CACHE_MINUTES.shared }
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function addProjectMember(
  projectId: string,
  email: string,
  role: ProjectRole
): Promise<ProjectMemberItem> {
  return apiFetch<ProjectMemberItem>(`/projects/${projectId}/members`, {
    method: "POST",
    body: JSON.stringify({ email, role }),
  });
}

export async function updateProjectMemberRole(
  projectId: string,
  memberId: string,
  role: ProjectRole
): Promise<ProjectMemberItem> {
  return apiFetch<ProjectMemberItem>(
    `/projects/${projectId}/members/${memberId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }
  );
}

export async function removeProjectMember(
  projectId: string,
  memberId: string
): Promise<void> {
  return apiFetch<void>(`/projects/${projectId}/members/${memberId}`, {
    method: "DELETE",
  });
}

/** User Stories API calls */
export async function listUserStories(
  projectId: string,
  options: ReadOptions = {}
): Promise<UserStoryItem[]> {
  // Short-lived: a running generation changes each story's design cycle.
  const res = await apiFetchWithCache<UserStoryItem[] | { data: UserStoryItem[] }>(
    `/projects/${projectId}/user-stories`,
    { cacheMinutes: CACHE_MINUTES.live, forceRefresh: options.fresh }
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function getUserStoryById(
  projectId: string,
  storyId: string
): Promise<UserStoryItem> {
  return apiFetchWithCache<UserStoryItem>(`/projects/${projectId}/user-stories/${storyId}`, {
    cacheMinutes: CACHE_MINUTES.live,
  });
}

export async function createUserStory(
  projectId: string,
  payload: CreateUserStoryPayload
): Promise<UserStoryItem> {
  return apiFetch<UserStoryItem>(`/projects/${projectId}/user-stories`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/**
 * Deletes a user story (soft delete on the server: hidden from the project,
 * its running generations stop; kept for a future recycle bin).
 */
export async function deleteUserStory(projectId: string, storyId: string): Promise<void> {
  return apiFetch<void>(`/projects/${projectId}/user-stories/${storyId}`, {
    method: "DELETE",
  });
}

export async function updateUserStory(
  projectId: string,
  storyId: string,
  payload: Partial<CreateUserStoryPayload> & {
    draftPrompt?: Record<string, unknown> | null;
  }
): Promise<UserStoryItem> {
  return apiFetch<UserStoryItem>(`/projects/${projectId}/user-stories/${storyId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

/** Features and their scenarios */
export function getFeature(projectId: string, featureId: string): Promise<FeatureItem> {
  return getUserStoryById(projectId, featureId);
}

const scenariosPath = (projectId: string, featureId: string) =>
  `/projects/${projectId}/user-stories/${featureId}/scenarios`;

export async function createScenario(
  projectId: string,
  featureId: string,
  payload: ScenarioPayload
): Promise<ScenarioItem> {
  return apiFetch<ScenarioItem>(scenariosPath(projectId, featureId), {
    method: "POST",
    body: payload,
  });
}

export async function updateScenario(
  projectId: string,
  featureId: string,
  scenarioId: string,
  payload: Partial<ScenarioPayload>
): Promise<ScenarioItem> {
  return apiFetch<ScenarioItem>(`${scenariosPath(projectId, featureId)}/${scenarioId}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function deleteScenario(
  projectId: string,
  featureId: string,
  scenarioId: string
): Promise<void> {
  return apiFetch<void>(`${scenariosPath(projectId, featureId)}/${scenarioId}`, {
    method: "DELETE",
  });
}

export async function reorderScenarios(
  projectId: string,
  featureId: string,
  ids: string[]
): Promise<ScenarioItem[]> {
  return apiFetch<ScenarioItem[]>(`${scenariosPath(projectId, featureId)}/order`, {
    method: "PUT",
    body: { ids },
  });
}

/** Design Rounds & Generation API calls */
export async function createDesignRound(
  projectId: string,
  payload: CreateDesignRoundPayload
): Promise<DesignRoundItem> {
  return apiFetch<DesignRoundItem>(`/projects/${projectId}/rounds`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function startGenerationJob(
  projectId: string,
  roundId: string,
  payload: StartGenerationJobPayload
): Promise<GenerationJobItem> {
  return apiFetch<GenerationJobItem>(
    `/projects/${projectId}/rounds/${roundId}/generation-jobs`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

/** Stops a story's queued or running AI prompt draft (409 once it finished). */
export async function cancelDraftPrompt(
  projectId: string,
  storyId: string
): Promise<{ status: "CANCELLED"; error: string }> {
  return apiFetch(
    `/projects/${projectId}/rounds/draft-prompt/cancel?storyId=${encodeURIComponent(storyId)}`,
    { method: "POST" }
  );
}

/** Test Sessions, Reports, Audit Logs API calls */
export interface TestSessionItem {
  id: string;
  projectId: string;
  roundId: string;
  name?: string | null;
  status: string;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  projectId: string;
  roundId?: string | null;
  audience: string;
  summary?: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  projectId: string;
  action: string;
  entityType: string;
  entityId: string;
  actorId: string | null;
  changes?: {
    body?: Record<string, unknown>;
    [key: string]: unknown;
  } | null;
  createdAt: string;
}

export async function listTestSessions(
  projectId: string
): Promise<TestSessionItem[]> {
  const res = await apiFetch<TestSessionItem[] | { data: TestSessionItem[] }>(
    `/projects/${projectId}/test-sessions`
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function listReports(projectId: string): Promise<ReportItem[]> {
  const res = await apiFetch<ReportItem[] | { data: ReportItem[] }>(
    `/projects/${projectId}/reports`
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function listAuditLogs(
  projectId: string,
  signal?: AbortSignal
): Promise<AuditLogItem[]> {
  const res = await apiFetch<AuditLogItem[] | { data: AuditLogItem[] }>(
    `/projects/${projectId}/audit-logs`,
    { signal }
  );
  return Array.isArray(res) ? res : res.data || [];
}
