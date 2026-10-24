"use client";

import { useEffect, useMemo, useState } from "react";
import type { JobStatus, TtsCatalogVoice, VoiceClone, VoiceProvider } from "@/lib/69labs";
import {
  EDGETTS_MODELS,
  ELEVENLABS_MODELS,
  MINIMAX_MODELS,
  inferVoiceMode,
  isVoiceCloneId,
} from "@/lib/69labs";

const PLACEHOLDER_SCRIPT = "DELETE THIS TEXT, THIS IS WHERE YOU PLACE THE SCRIPT";

const TERMINAL: JobStatus[] = ["COMPLETED", "FAILED", "CANCELLED", "CENSORED"];

const VOICE_ID_HINTS: Record<VoiceProvider, string> = {
  elevenlabs: "e.g. 21m00Tcm4TlvDq8ikWAM",
  edgetts: "e.g. en-US-EmmaMultilingualNeural",
  minimax: "e.g. English_CalmWoman",
};

function normalizeVoiceId(value: string): string {
  return value.trim();
}

function statusLabel(status: JobStatus): string {
  const labels: Record<JobStatus, string> = {
    PENDING: "Queued",
    PROCESSING: "Generating…",
    FINALIZING: "Finalizing…",
    COMPLETED: "Done",
    FAILED: "Failed",
    CANCELLED: "Cancelled",
    CENSORED: "Content blocked",
  };
  return labels[status];
}

export default function Home() {
  const [text, setText] = useState("");
  const [provider, setProvider] = useState<VoiceProvider>("elevenlabs");
  const [voiceId, setVoiceId] = useState("");
  const [modelId, setModelId] = useState(ELEVENLABS_MODELS[0].id);
  const [speed, setSpeed] = useState(1);

  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogVoices, setCatalogVoices] = useState<TtsCatalogVoice[]>([]);
  const [voiceSearch, setVoiceSearch] = useState("");
  const [loadingVoices, setLoadingVoices] = useState(false);

  const [showClones, setShowClones] = useState(false);
  const [voiceClones, setVoiceClones] = useState<VoiceClone[]>([]);
  const [loadingClones, setLoadingClones] = useState(false);

  const voiceMode = inferVoiceMode(voiceId);
  const usingVoiceClone = voiceMode === "clone" || isVoiceCloneId(voiceId);
  const resolvedProvider: VoiceProvider =
    voiceMode === "clone" || voiceMode == null ? provider : voiceMode;

  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [userMessage, setUserMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const models = useMemo(() => {
    if (usingVoiceClone || resolvedProvider === "minimax") return MINIMAX_MODELS;
    if (resolvedProvider === "edgetts") return EDGETTS_MODELS;
    return ELEVENLABS_MODELS;
  }, [resolvedProvider, usingVoiceClone]);

  useEffect(() => {
    if (voiceMode && voiceMode !== "clone" && voiceMode !== provider) {
      setProvider(voiceMode);
    }
  }, [voiceMode, provider]);

  useEffect(() => {
    if (usingVoiceClone || resolvedProvider === "minimax") {
      setModelId((current) =>
        MINIMAX_MODELS.some((m) => m.id === current) ? current : MINIMAX_MODELS[0].id
      );
    } else if (resolvedProvider === "edgetts") {
      setModelId("edge-tts");
    } else {
      setModelId((current) =>
        ELEVENLABS_MODELS.some((m) => m.id === current) ? current : ELEVENLABS_MODELS[0].id
      );
    }
  }, [resolvedProvider, usingVoiceClone]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("voiceId");
    if (fromUrl) setVoiceId(normalizeVoiceId(fromUrl));

    const saved = localStorage.getItem("voiceId");
    if (!fromUrl && saved) setVoiceId(normalizeVoiceId(saved));
  }, []);

  useEffect(() => {
    if (voiceId.trim()) {
      localStorage.setItem("voiceId", voiceId.trim());
    }
  }, [voiceId]);

  async function loadVoiceClones() {
    setLoadingClones(true);
    setError(null);
    try {
      const res = await fetch("/api/voice-clones");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load voice clones");
      setVoiceClones(data.voiceClones ?? []);
      setShowClones(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingClones(false);
    }
  }

  async function loadCatalogVoices(search?: string) {
    setLoadingVoices(true);
    setError(null);
    try {
      const q = new URLSearchParams({ page_size: "50" });
      if (search) q.set("search", search);
      const res = await fetch(`/api/voices?${q}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load voices");
      setCatalogVoices(data.voices);
      setShowCatalog(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingVoices(false);
    }
  }

  useEffect(() => {
    if (!jobId) return;

    let cancelled = false;

    async function poll(id: string) {
      try {
        const res = await fetch(`/api/tts/status/${id}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || "Status check failed");

        setStatus(data.status);
        setQueuePosition(data.queuePosition ?? null);
        setUserMessage(data.userMessage ?? null);

        if (data.status === "COMPLETED") {
          setAudioUrl(`/api/tts/download/${id}`);
          setGenerating(false);
        } else if (TERMINAL.includes(data.status)) {
          setGenerating(false);
        }
      } catch (e) {
        if (cancelled) return;
        setError((e as Error).message);
        setGenerating(false);
      }
    }

    void poll(jobId);
    const timer = setInterval(() => void poll(jobId), 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId]);

  async function handleGenerate() {
    const trimmedVoiceId = normalizeVoiceId(voiceId);
    if (!trimmedVoiceId) {
      setError("Voice ID is required.");
      return;
    }

    const script = text.trim();
    if (!script || script === PLACEHOLDER_SCRIPT) {
      setError("Replace the script with the text you want spoken.");
      return;
    }

    const mode = inferVoiceMode(trimmedVoiceId);
    const isClone = mode === "clone";
    const sendProvider: VoiceProvider =
      mode === "clone" || mode == null ? provider : mode;

    setError(null);
    setAudioUrl(null);
    setJobId(null);
    setStatus(null);
    setUserMessage(null);
    setGenerating(true);

    const cloneModel = MINIMAX_MODELS.some((m) => m.id === modelId)
      ? modelId
      : MINIMAX_MODELS[0].id;
    const sendModel =
      sendProvider === "edgetts"
        ? "edge-tts"
        : sendProvider === "minimax" || isClone
          ? MINIMAX_MODELS.some((m) => m.id === modelId)
            ? modelId
            : MINIMAX_MODELS[0].id
          : ELEVENLABS_MODELS.some((m) => m.id === modelId)
            ? modelId
            : ELEVENLABS_MODELS[0].id;

    try {
      const res = await fetch(
        isClone ? "/api/voice-clones/generate" : "/api/tts/generate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isClone
              ? {
                  voiceCloneId: trimmedVoiceId,
                  text: script,
                  model: cloneModel,
                  speed,
                }
              : {
                  text: script,
                  voiceId: trimmedVoiceId,
                  voiceProvider: sendProvider,
                  modelId: sendModel,
                  ...(sendProvider === "elevenlabs" || sendProvider === "edgetts"
                    ? { voiceSettings: { speed } }
                    : sendProvider === "minimax"
                      ? { minimaxSettings: { speed } }
                      : {}),
                }
          ),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");

      setJobId(data.id);
      setStatus(data.status ?? "PENDING");
      setQueuePosition(data.queuePosition ?? null);
    } catch (e) {
      setError((e as Error).message);
      setGenerating(false);
    }
  }

  return (
    <main className="page">
      <header className="hero">
        <h1>jeffs generation</h1>
      </header>

      <div className="card">
        <div className="field">
          <label htmlFor="voiceId">Voice ID</label>
          <input
            id="voiceId"
            type="text"
            value={voiceId}
            onChange={(e) => setVoiceId(normalizeVoiceId(e.target.value))}
            placeholder={VOICE_ID_HINTS[resolvedProvider]}
            spellCheck={false}
            autoComplete="off"
          />
          <div className="field-hint">
            to find voice id, check useful links in the discord server it should be the id under the
            link. Minimax clones look like a UUID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx) — those
            use the clone API automatically.
          </div>
          {usingVoiceClone && (
            <div className="clone-detected">Voice clone ID detected — using cloned voice generation.</div>
          )}
        </div>

        <div className="catalog-section">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => (showClones ? setShowClones(false) : loadVoiceClones())}
            disabled={loadingClones}
          >
            {loadingClones ? "Loading…" : showClones ? "Hide my clones" : "Load my voice clones"}
          </button>

          {showClones && (
            <div className="catalog-panel">
              <div className="catalog-list">
                {voiceClones.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`catalog-item${voiceId === v.id ? " selected" : ""}`}
                    onClick={() => {
                      setVoiceId(v.id);
                      setShowClones(false);
                    }}
                    disabled={v.status !== "ready"}
                  >
                    <span className="catalog-item-name">
                      {v.name}
                      {v.status !== "ready" ? " (not ready)" : ""}
                    </span>
                    <code className="catalog-item-id">{v.id}</code>
                  </button>
                ))}
                {voiceClones.length === 0 && !loadingClones && (
                  <p className="catalog-empty">No voice clones on this API key yet.</p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="provider">Voice provider</label>
            <select
              id="provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as VoiceProvider)}
            >
              <option value="elevenlabs">ElevenLabs</option>
              <option value="edgetts">Edge TTS (discounted)</option>
              <option value="minimax">Minimax catalog</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="model">Model</label>
            <select id="model" value={modelId} onChange={(e) => setModelId(e.target.value)}>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {provider === "minimax" && (
          <div className="catalog-section">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => (showCatalog ? setShowCatalog(false) : loadCatalogVoices())}
              disabled={loadingVoices}
            >
              {loadingVoices ? "Loading…" : showCatalog ? "Hide catalog" : "Browse minimax catalog"}
            </button>

            {showCatalog && (
              <div className="catalog-panel">
                <input
                  type="search"
                  placeholder="Search voices…"
                  value={voiceSearch}
                  onChange={(e) => setVoiceSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && loadCatalogVoices(voiceSearch)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadCatalogVoices(voiceSearch)}
                  disabled={loadingVoices}
                >
                  Search
                </button>
                <div className="catalog-list">
                  {catalogVoices.map((v) => (
                    <button
                      key={v.voice_id}
                      type="button"
                      className={`catalog-item${voiceId === v.voice_id ? " selected" : ""}`}
                      onClick={() => {
                        setVoiceId(v.voice_id);
                        setShowCatalog(false);
                      }}
                    >
                      <span className="catalog-item-name">{v.name}</span>
                      <code className="catalog-item-id">{v.voice_id}</code>
                    </button>
                  ))}
                  {catalogVoices.length === 0 && !loadingVoices && (
                    <p className="catalog-empty">No voices found.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor="text">Script</label>
          <textarea
            id="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500000}
            placeholder={PLACEHOLDER_SCRIPT}
          />
          <div className="char-count">{text.length.toLocaleString()} / 500,000 chars</div>
        </div>

        <div className="field">
          <label htmlFor="speed">Speed ({speed.toFixed(2)}×)</label>
          <input
            id="speed"
            type="range"
            min={resolvedProvider === "minimax" || usingVoiceClone ? 0.5 : 0.7}
            max={resolvedProvider === "minimax" || usingVoiceClone ? 2 : 1.2}
            step={0.05}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          />
        </div>

        <button
          className="btn btn-primary"
          onClick={handleGenerate}
          disabled={generating || !text.trim() || !voiceId.trim()}
        >
          {generating ? "Generating…" : "Generate voiceover"}
        </button>

        {error && <div className="status error">{error}</div>}

        {jobId && status && (
          <div className="status">
            <div>
              Job <code>{jobId}</code> —{" "}
              <span className="status-badge">{statusLabel(status)}</span>
            </div>
            {queuePosition != null && status === "PENDING" && (
              <div style={{ marginTop: "0.5rem", color: "var(--muted)" }}>
                Queue position: {queuePosition}
              </div>
            )}
            {userMessage && (
              <div style={{ marginTop: "0.5rem", color: "var(--danger)" }}>{userMessage}</div>
            )}
          </div>
        )}

        {audioUrl && (
          <div className="audio-panel">
            <audio controls src={audioUrl} />
            <a className="btn btn-secondary" href={audioUrl} download={`voiceover-${jobId}.mp3`}>
              Download MP3
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
