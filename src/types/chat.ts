/** Types for the Prompt tab (chat). The main process owns the model; the window only talks through window.studio.chat. */
export interface ChatModelReady { id: string; name: string; source: 'reused' | 'download' | 'local'; file: string; mmproj: string | null; vision: boolean; moe?: boolean; gb: number; note: string; license?: string }
export interface ChatModelRecommended { id: string; name: string; vendor: string; vision: boolean; hardware: { minVramGB: number; recVramGB: number; minRamGB: number } | null; tagline: string; license: { name: string; commercial?: boolean; url?: string; source?: string }; components: Record<string, { kind: string; label: string; gb?: number; optional?: boolean; quants?: { id: string; gb: number }[]; default?: string }>; installed: boolean; state: 'none' | 'partial' | 'installed'; downloading: boolean }
export interface ChatRuntime { state: 'stopped' | 'loading' | 'ready' | 'error'; modelId: string | null; vision: boolean; busy: boolean; error: string; port?: number }
export interface ChatEngineStatus {
  installed: { tag: string; variant: string; variantLabel: string; dir: string; installedAt: string; verified: boolean } | null;
  recommended: { id: string; label: string; note?: string }[]; all?: { id: string; label: string; detail?: string }[]; root?: string; running: unknown; custom: string; hasEngine: boolean; runtime: ChatRuntime; memory: 'one' | 'both';
}
export interface ChatSkill { refs?: { name: string; text: string }[]; id: string; name: string; description: string; models: string[]; families: string[]; sources: string[]; kind: string; verified: string; body: string; origin: 'bundled' | 'user' | 'folder'; dir: string }
export interface ChatSessionSummary { id: string; title: string; folder: string; createdAt: string; updatedAt: string; count: number; preview: string }
export interface PromptCard { title: string; prompt: string; negative: string; target: 'create' | 'edit' | 'thumbnail'; width?: number; height?: number; steps?: number; cfg?: number; notes?: string; /** Restyle: redraw the attached picture with image-to-image at this strength (0.2–0.95). */ restyle?: number }
export interface ChatMessage {
  id: string; role: 'user' | 'assistant'; content: string; createdAt: string; images: string[];
  card?: PromptCard; results?: string[]; error?: string;
  /** Several prompts in one answer (Plan mode): `list` with the number of the first one, and whether the answer was cut off. */
  list?: string[]; listStart?: number; listCut?: boolean;
  /** For an edit card: 'attached' = the picture in the owner's message, otherwise the id of the earlier result that is being changed. */
  editFrom?: string;
}
export interface ChatSession { id: string; title: string; folder: string; createdAt: string; updatedAt: string; modelId: string; imageModelId: string; skills: string[]; messages: ChatMessage[] }
export interface ChatCompleteReq { reqId: string; modelId?: string; messages: unknown[]; json?: boolean | Record<string, unknown>; temperature?: number; maxTokens?: number }
export interface ChatCompleteRes { ok: boolean; text?: string; aborted?: boolean; error?: string; finishReason?: string }

export interface ChatApi {
  engineStatus(): Promise<ChatEngineStatus>; engineInstall(o?: { variant?: string }): Promise<{ ok: boolean; error?: string; variant?: string; tag?: string; paused?: boolean }>;
  engineLinks(): Promise<{ ok: boolean; tag?: string; page: string; error?: string; items: { id: string; label: string; detail?: string; recommended: boolean; file: string; url: string; extra: { file: string; url: string } | null }[] }>;
  enginePause(): Promise<boolean>; engineRemove(): Promise<boolean>; engineLocate(): Promise<{ ok: boolean; file?: string; error?: string; canceled?: boolean }>; engineClearCustom(): Promise<boolean>;
  models(): Promise<{ ready: ChatModelReady[]; recommended: ChatModelRecommended[]; loaded: ChatRuntime; defaultId: string }>;
  modelDownload(id: string): Promise<{ ok: boolean; error?: string; paused?: boolean }>; modelPause(id: string): Promise<boolean>; modelRemove(id: string): Promise<boolean>;
  modelLocate(): Promise<{ ok: boolean; id?: string; error?: string; canceled?: boolean }>; modelRemoveLocal(id: string): Promise<boolean>;
  load(modelId: string): Promise<{ ok: boolean; error?: string; code?: string; runtime?: ChatRuntime }>; unload(): Promise<{ ok: boolean; runtime: ChatRuntime }>; runtime(): Promise<ChatRuntime>;
  /** Expands a short prompt with the chat model chosen as prompt upsampler (t2i, or i2i when pictures are given). */
  upsample(req: { reqId?: string; modelId?: string; prompt: string; images?: string[]; width?: number; height?: number }): Promise<{ ok: boolean; text?: string; mode?: 't2i' | 'i2i'; error?: string; aborted?: boolean }>;
  complete(req: ChatCompleteReq): Promise<ChatCompleteRes & { code?: string }>; cancel(reqId: string): Promise<boolean>; freeVram(): Promise<{ ok: boolean; error?: string }>;
  sessionsList(q?: string): Promise<ChatSessionSummary[]>; sessionsGet(id: string): Promise<ChatSession | null>; sessionsSave(s: ChatSession): Promise<ChatSessionSummary | { ok: false; error: string }>;
  sessionsRemove(id: string): Promise<boolean>; sessionsExport(id: string): Promise<{ ok: boolean; file?: string; error?: string; canceled?: boolean }>;
  sessionsFolder(): Promise<string | null>; sessionsReveal(): Promise<string>;
  skillsList(): Promise<ChatSkill[]>; skillsSave(s: { id?: string; name: string; description?: string; models?: string[]; families?: string[]; body: string }): Promise<{ id?: string; ok?: boolean; error?: string }>;
  skillsRemove(id: string): Promise<boolean>; skillsHide(id: string): Promise<ChatSkill[]>; skillsRestore(): Promise<ChatSkill[]>; skillsAddFolder(): Promise<{ ok: boolean; folder?: string; skills?: ChatSkill[]; canceled?: boolean; error?: string }>;
  skillsImport(items: { name: string; data: string }[]): Promise<SkillImportResult>; skillsImportDialog(): Promise<SkillImportResult & { canceled?: boolean }>;
  skillsRemoveFolder(folder: string): Promise<{ ok: boolean; skills: ChatSkill[] }>; skillsReveal(): Promise<string>;
  onDelta(cb: (p: { reqId: string; text: string }) => void): () => void; onRuntime(cb: (e: ChatRuntime & { type: string; reason?: string }) => void): () => void;
  onEngineProgress(cb: (p: { type?: string; state?: string; percent?: number; message?: string; status?: string; error?: string }) => void): () => void;
  onModelProgress(cb: (p: { modelId: string; percent?: number; status?: string; speedBps?: number }) => void): () => void;
}
export interface SkillImportResult { ok: boolean; imported: { id: string; name: string }[]; skipped: string[]; skills: ChatSkill[]; error?: string }
