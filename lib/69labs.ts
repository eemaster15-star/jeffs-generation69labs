const BASE_URL = "https://69labs.vip/api/v1";

export type VoiceProvider = "elevenlabs" | "edgetts" | "minimax";

export type TtsGenerateRequest = {
  text: string;
  voiceId: string;
  voiceName?: string;
  voiceProvider?: VoiceProvider;
  modelId?: string;
  voiceSettings?: {
    stability?: number;
    similarityBoost?: number;
    speed?: number;
    style?: number;
    useSpeakerBoost?: boolean;
  };
  minimaxSettings?: {
    speed?: number;
    pitch?: number;
    volume?: number;
    languageBoost?: string;
  };
};

export type JobStatus =
  | "PENDING"
  | "PROCESSING"
  | "FINALIZING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED"
  | "CENSORED";

export type JobCreatedResponse = {
  id: string;
  status?: JobStatus;
  queuePosition?: number | null;
};

export type TtsJobStatusResponse = {
  id: string;
  status: JobStatus;
  createdAt: string;
  userMessage?: string | null;
  blockedChunks?: Array<{ index: number; text: string }> | null;
  chunksTotal?: number;
  chunksCompleted?: number;
  queuePosition?: number | null;
};

export type TtsCatalogVoice = {
  voice_id: string;
  name: string;
  voice_name: string;
  description?: string | null;
  sample_audio: string;
  tag_list: string[];
  is_clone: boolean;
};

export type TtsCatalogVoicesResponse = {
  voices: TtsCatalogVoice[];
  has_more: boolean;
  total_count: number;
};

export type VoiceClone = {
  id: string;
  name: string;
  language: string | null;
  gender: string | null;
  previewUrl: string | null;
  isGlobal: boolean;
  status: "ready" | "not_ready";
  createdAt: string;
};

export type VoiceCloneListResponse = {
  voiceClones: VoiceClone[];
};

export type VoiceCloneTtsRequest = {
  voiceCloneId: string;
  text: string;
  model?: string;
  speed?: number;
  pitch?: number;
  volume?: number;
  language_boost?: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EDGETTS_ID_RE = /^[a-z]{2}-[A-Z]{2}-.+(Neural|MultilingualNeural)$/;
const ELEVENLABS_ID_RE = /^[a-zA-Z0-9]{16,28}$/;

/** Minimax / 69labs voice clones use UUID ids and require /voice-clones/generate */
export function isVoiceCloneId(id: string): boolean {
  return UUID_RE.test(id.trim());
}

/**
 * Guess the TTS mode from the voice ID so a leftover provider dropdown
 * does not send an ElevenLabs id to Minimax (those jobs often sit in PENDING).
 */
export function inferVoiceMode(
  id: string
): "clone" | VoiceProvider | null {
  const value = id.trim();
  if (!value) return null;
  if (UUID_RE.test(value)) return "clone";
  if (EDGETTS_ID_RE.test(value)) return "edgetts";
  if (ELEVENLABS_ID_RE.test(value) && !value.includes("_")) return "elevenlabs";
  if (value.includes("_") || value.includes(" ")) return "minimax";
  return null;
}

export type ApiError = {
  error: string;
  code: string;
  details?: Record<string, unknown>;
};

function getApiKey(): string {
  const key = process.env.LABS69_API_KEY;
  if (!key) {
    throw new Error("LABS69_API_KEY is not set. Copy .env.example to .env.local and add your key.");
  }
  return key;
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    return (await res.json()) as ApiError;
  } catch {
    return { error: res.statusText || "Request failed", code: "UNKNOWN" };
  }
}

export async function labs69Fetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const err = await parseError(res);
    throw Object.assign(new Error(err.error), { status: res.status, code: err.code, details: err.details });
  }

  return res.json() as Promise<T>;
}

export async function createTtsJob(body: TtsGenerateRequest): Promise<JobCreatedResponse> {
  return labs69Fetch<JobCreatedResponse>("/tts/generate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function createVoiceCloneTtsJob(
  body: VoiceCloneTtsRequest
): Promise<JobCreatedResponse> {
  return labs69Fetch<JobCreatedResponse>("/voice-clones/generate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function listVoiceClones(): Promise<VoiceCloneListResponse> {
  return labs69Fetch<VoiceCloneListResponse>("/voice-clones");
}

export async function getTtsStatus(jobId: string): Promise<TtsJobStatusResponse> {
  return labs69Fetch<TtsJobStatusResponse>(`/tts/status/${jobId}`);
}

export async function listMinimaxVoices(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  language?: string;
  gender?: string;
}): Promise<TtsCatalogVoicesResponse> {
  const q = new URLSearchParams();
  if (params?.page != null) q.set("page", String(params.page));
  if (params?.page_size != null) q.set("page_size", String(params.page_size));
  if (params?.search) q.set("search", params.search);
  if (params?.language) q.set("language", params.language);
  if (params?.gender) q.set("gender", params.gender);
  const qs = q.toString();
  return labs69Fetch<TtsCatalogVoicesResponse>(`/tts/minimax/voices${qs ? `?${qs}` : ""}`);
}

export async function downloadTtsAudio(jobId: string): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const res = await fetch(`${BASE_URL}/tts/download/${jobId}`, {
    headers: { Authorization: `Bearer ${getApiKey()}` },
    redirect: "follow",
    cache: "no-store",
  });

  if (!res.ok) {
    const err = await parseError(res);
    throw Object.assign(new Error(err.error), { status: res.status, code: err.code });
  }

  const buffer = await res.arrayBuffer();
  return {
    buffer,
    contentType: res.headers.get("content-type") || "audio/mpeg",
  };
}

export const ELEVENLABS_MODELS = [
  { id: "eleven_v4", name: "ElevenLabs v4" },
  { id: "eleven_v3", name: "ElevenLabs v3" },
  { id: "eleven_multilingual_v2", name: "Multilingual v2" },
  { id: "eleven_flash_v2_5", name: "Flash v2.5" },
  { id: "eleven_turbo_v2_5", name: "Turbo v2.5" },
];

export const EDGETTS_MODELS = [{ id: "edge-tts", name: "Edge TTS" }];

export const MINIMAX_MODELS = [
  { id: "speech-02-hd", name: "Speech 02 HD" },
  { id: "speech-02-turbo", name: "Speech 02 Turbo" },
  { id: "speech-2.8-hd", name: "Speech 2.8 HD" },
];
