/**
 * useAudioRecorder
 *
 * A modular React hook that encapsulates the full MediaRecorder lifecycle.
 * It records microphone audio, produces a Blob, and sends it to the /api/stt
 * endpoint (OpenAI Whisper), returning a plain-text transcript.
 *
 * Usage:
 *   const { isRecording, transcript, isTranscribing, error, start, stop } = useAudioRecorder();
 */

"use client";

import { useState, useRef, useCallback } from "react";
import type { RecorderState, STTResponse } from "@/lib/types";

// ─── Constants ────────────────────────────────────────────────────────────────

/** Preferred MIME types, ordered by quality. Falls back to browser default. */
const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

/** Maximum recording duration in milliseconds (safety cap). */
const MAX_RECORDING_MS = 120_000; // 2 minutes

// ─── Helper ───────────────────────────────────────────────────────────────────

function getSupportedMimeType(): string {
  for (const type of PREFERRED_MIME_TYPES) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return ""; // Let the browser decide
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAudioRecorder() {
  // ── State ──────────────────────────────────────────────────────────────────
  const [state, setState] = useState<RecorderState>("idle");
  const [transcript, setTranscript] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // ── Refs (no re-render needed) ─────────────────────────────────────────────
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Derived booleans ───────────────────────────────────────────────────────
  const isRecording = state === "recording";
  const isTranscribing = state === "transcribing";

  // ── Internal: send audio to /api/stt ──────────────────────────────────────
  const transcribeAudio = useCallback(async (audioBlob: Blob) => {
    setState("transcribing");
    setError(null);

    try {
      const formData = new FormData();
      // Whisper accepts webm/ogg/mp4 – keep the original extension for the
      // server to detect the codec.  Fall back to "audio.webm".
      const ext = audioBlob.type.includes("mp4") ? "mp4"
                : audioBlob.type.includes("ogg")  ? "ogg"
                : "webm";
      formData.append("audio", audioBlob, `recording.${ext}`);

      const res = await fetch("/api/stt", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const { error: serverError } = (await res.json()) as { error: string };
        throw new Error(serverError ?? `HTTP ${res.status}`);
      }

      const data = (await res.json()) as STTResponse;
      setTranscript(data.transcript);
      setState("idle");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Transcription failed";
      setError(message);
      setState("error");
    }
  }, []);

  // ── start() ───────────────────────────────────────────────────────────────
  const start = useCallback(async () => {
    if (state !== "idle" && state !== "error") return;

    setError(null);
    setTranscript("");
    audioChunksRef.current = [];

    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16_000, // Whisper is optimised for 16 kHz
        },
      });
      streamRef.current = stream;

      const mimeType = getSupportedMimeType();
      const recorderOptions: MediaRecorderOptions = mimeType
        ? { mimeType }
        : {};

      const recorder = new MediaRecorder(stream, recorderOptions);
      mediaRecorderRef.current = recorder;

      // Collect chunks
      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      // On stop: assemble blob and transcribe
      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        // Release the mic
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        transcribeAudio(audioBlob);
      };

      recorder.onerror = () => {
        setError("MediaRecorder encountered an error.");
        setState("error");
        streamRef.current?.getTracks().forEach((t) => t.stop());
      };

      // Request a new chunk every 250 ms so we always have data on short clips
      recorder.start(250);
      setState("recording");

      // Safety cap: auto-stop after MAX_RECORDING_MS
      safetyTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      }, MAX_RECORDING_MS);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === "NotAllowedError"
            ? "Microphone permission denied."
            : err.message
          : "Could not access microphone.";
      setError(message);
      setState("error");
    }
  }, [state, transcribeAudio]);

  // ── stop() ────────────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop(); // triggers onstop → transcribeAudio
    }
  }, []);

  // ── reset() ───────────────────────────────────────────────────────────────
  const reset = useCallback(() => {
    stop();
    setTranscript("");
    setError(null);
    setState("idle");
  }, [stop]);

  return {
    /** Current recorder state: 'idle' | 'recording' | 'transcribing' | 'error' */
    state,
    /** Convenience booleans */
    isRecording,
    isTranscribing,
    /** The latest transcript returned by Whisper */
    transcript,
    /** Any error message */
    error,
    /** Start recording */
    start,
    /** Stop recording and trigger transcription */
    stop,
    /** Clear transcript and reset to idle */
    reset,
  };
}
