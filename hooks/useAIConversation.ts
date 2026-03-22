/**
 * useAIConversation
 *
 * Orchestrates the full AitneMed pipeline:
 *   Record → STT (Whisper/Groq) → Chat (LLaMA + Life Story) → TTS → Play
 *
 * TTS fallback chain:
 *   1. /api/tts (ElevenLabs or Google Cloud)
 *   2. Browser window.speechSynthesis (zero-dependency, always works)
 */

"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import type { ChatRequest, ChatResponse } from "@/lib/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export type AppState =
  | "idle"
  | "recording"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "error";

export interface AIConversationState {
  appState: AppState;
  transcript: string;
  response: ChatResponse | null;
  error: string | null;
  isListening: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  isUrgent: boolean;
  start: () => void;
  stop: () => void;
  reset: () => void;
}

// ─── Retry helper ─────────────────────────────────────────────────────────────

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 2
): Promise<Response> {
  let lastError: Error = new Error("Unknown error");
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, options);
      // Only retry on server errors (5xx), not client errors (4xx)
      if (res.ok || (res.status >= 400 && res.status < 500)) return res;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
    if (attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastError;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAIConversation(patientId = "patient-001"): AIConversationState {
  const recorder = useAudioRecorder();
  const [appState, setAppState] = useState<AppState>("idle");
  const [response, setResponse] = useState<ChatResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pipelineRunningRef = useRef(false);

  // ── Watch recorder state ─────────────────────────────────────────────────
  useEffect(() => {
    if (recorder.state === "recording") setAppState("recording");
    if (recorder.state === "transcribing") setAppState("transcribing");
    if (recorder.state === "error") {
      setError(recorder.error ?? "Recording failed");
      setAppState("error");
    }
    if (recorder.state === "idle" && recorder.transcript && !pipelineRunningRef.current) {
      runChatAndTTS(recorder.transcript);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.state, recorder.transcript]);

  // ── Chat + TTS pipeline ──────────────────────────────────────────────────
  const runChatAndTTS = useCallback(
    async (transcript: string) => {
      pipelineRunningRef.current = true;
      setError(null);

      // ── Step 1: Chat ──────────────────────────────────────────────────────
      setAppState("thinking");
      let chatData: ChatResponse;

      try {
        const chatRes = await fetchWithRetry("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript, patientId } as ChatRequest),
        });

        if (!chatRes.ok) {
          const { error: e } = await chatRes.json();
          throw new Error(e ?? `Chat API error ${chatRes.status}`);
        }

        chatData = (await chatRes.json()) as ChatResponse;
        setResponse(chatData);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Chat failed");
        setAppState("error");
        pipelineRunningRef.current = false;
        return;
      }

      // ── Step 2: Save conversation to DB (fire-and-forget) ─────────────────
      fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript,
          patientResponse: chatData.patient_response,
          caregiverSummary: chatData.caregiver_summary,
          stressLevel: chatData.stress_level,
          sundowingDetected: chatData.sundowning_detected,
          matchedMemoryKey: chatData.matched_memory_key,
        }),
      }).catch((err) => console.warn("[conversation] Save failed:", err));

      // ── Step 3: TTS ───────────────────────────────────────────────────────
      setAppState("speaking");

      const speakWithBrowser = () => {
        const utt = new SpeechSynthesisUtterance(chatData.patient_response);
        if (chatData.language_code) utt.lang = chatData.language_code;
        utt.onend = () => {
          setAppState("idle");
          pipelineRunningRef.current = false;
        };
        utt.onerror = () => {
          setAppState("idle");
          pipelineRunningRef.current = false;
        };
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utt);
      };

      try {
        const ttsRes = await fetchWithRetry("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: chatData.patient_response,
            voice_id: chatData.voice_id,
            language_code: chatData.language_code,
            provider: chatData.tts_provider ?? "elevenlabs",
          }),
        });

        if (!ttsRes.ok) {
          console.warn(`[tts] API returned ${ttsRes.status}, falling back to browser speech`);
          speakWithBrowser();
          return;
        }

        const audioBlob = await ttsRes.blob();
        const audioUrl = URL.createObjectURL(audioBlob);

        if (audioRef.current) {
          audioRef.current.pause();
          URL.revokeObjectURL(audioRef.current.src);
        }

        const audio = new Audio(audioUrl);
        audioRef.current = audio;

        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          setAppState("idle");
          pipelineRunningRef.current = false;
        };

        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          console.warn("[tts] Audio playback failed, falling back to browser speech");
          speakWithBrowser();
        };

        await audio.play();
      } catch (err) {
        console.warn("[tts] API failed:", err, "— falling back to browser speech");
        speakWithBrowser();
      }
    },
    [patientId]
  );

  // ── Public actions ────────────────────────────────────────────────────────
  const start = useCallback(() => {
    if (appState !== "idle" && appState !== "error") return;
    setResponse(null);
    setError(null);
    recorder.start();
  }, [appState, recorder]);

  const stop = useCallback(() => recorder.stop(), [recorder]);

  const reset = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    pipelineRunningRef.current = false;
    recorder.reset();
    setResponse(null);
    setError(null);
    setAppState("idle");
  }, [recorder]);

  return {
    appState,
    transcript: recorder.transcript,
    response,
    error,
    isListening: appState === "recording",
    isSpeaking: appState === "speaking",
    isProcessing: appState === "transcribing" || appState === "thinking",
    isUrgent: response?.stress_level === "high",
    start,
    stop,
    reset,
  };
}
