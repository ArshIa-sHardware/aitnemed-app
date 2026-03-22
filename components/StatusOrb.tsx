/**
 * StatusOrb
 *
 * The central visual centrepiece of the AitneMed dashboard.
 * Transitions between visual states driven by framer-motion:
 *
 *   idle        → soft lavender glow, still
 *   listening   → Pulsing Green  (isListening)
 *   speaking    → Violet wave    (isSpeaking)
 *   urgent      → Urgency Red    (isUrgent)
 *   processing  → Thinking Violet (isProcessing)
 *   error       → Muted Red
 */

"use client";

import { motion, AnimatePresence } from "framer-motion";
import type { AppState } from "@/hooks/useAIConversation";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StatusOrbProps {
  appState: AppState;
  isUrgent: boolean;
}

// ─── Colour maps ──────────────────────────────────────────────────────────────

const STATE_COLORS: Record<string, { core: string; glow: string; ring: string }> = {
  idle: {
    core: "#ddd6fe",          // violet-200 — soft lavender
    glow: "rgba(167,139,250,0.18)",
    ring: "rgba(167,139,250,0.08)",
  },
  recording: {
    core: "#22c55e",
    glow: "rgba(34,197,94,0.45)",
    ring: "rgba(34,197,94,0.2)",
  },
  transcribing: {
    core: "#a78bfa",          // violet-400
    glow: "rgba(167,139,250,0.45)",
    ring: "rgba(167,139,250,0.18)",
  },
  thinking: {
    core: "#a78bfa",          // violet-400
    glow: "rgba(167,139,250,0.45)",
    ring: "rgba(167,139,250,0.18)",
  },
  speaking: {
    core: "#8b5cf6",          // violet-500
    glow: "rgba(139,92,246,0.5)",
    ring: "rgba(139,92,246,0.22)",
  },
  error: {
    core: "#ef4444",
    glow: "rgba(239,68,68,0.3)",
    ring: "rgba(239,68,68,0.1)",
  },
  urgent: {
    core: "#ef4444",
    glow: "rgba(239,68,68,0.6)",
    ring: "rgba(239,68,68,0.3)",
  },
};

function getStateKey(appState: AppState, isUrgent: boolean): string {
  if (isUrgent && appState !== "idle") return "urgent";
  return appState;
}

// ─── Wave bars (isSpeaking animation) ────────────────────────────────────────

function WaveBars() {
  return (
    <div className="absolute inset-0 flex items-center justify-center gap-1">
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.div
          key={i}
          className="w-1.5 rounded-full bg-violet-200/90"
          animate={{
            scaleY: [0.3, 1, 0.5, 0.9, 0.3],
          }}
          transition={{
            duration: 0.9,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 0.12,
          }}
          style={{ height: 28, originY: "50%" }}
        />
      ))}
    </div>
  );
}

// ─── Orb ─────────────────────────────────────────────────────────────────────

export function StatusOrb({ appState, isUrgent }: StatusOrbProps) {
  const key = getStateKey(appState, isUrgent);
  const colors = STATE_COLORS[key] ?? STATE_COLORS.idle;

  const isRecording = appState === "recording";
  const isSpeaking = appState === "speaking";
  const isProcessing = appState === "transcribing" || appState === "thinking";

  return (
    <div className="relative flex items-center justify-center" style={{ width: 200, height: 200 }}>
      {/* Outer ring */}
      <motion.div
        className="absolute rounded-full"
        style={{ width: 200, height: 200, backgroundColor: colors.ring }}
        animate={
          isRecording
            ? { scale: [1, 1.18, 1], opacity: [0.6, 1, 0.6] }
            : isUrgent
            ? { scale: [1, 1.22, 1], opacity: [0.7, 1, 0.7] }
            : { scale: 1, opacity: 0.5 }
        }
        transition={{ duration: isRecording ? 1.2 : 0.7, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Middle glow ring */}
      <motion.div
        className="absolute rounded-full"
        style={{ width: 156, height: 156, backgroundColor: colors.glow }}
        animate={
          isRecording
            ? { scale: [1, 1.1, 1], opacity: [0.7, 1, 0.7] }
            : isUrgent
            ? { scale: [1, 1.15, 1], opacity: [0.8, 1, 0.8] }
            : isSpeaking
            ? { scale: [0.95, 1.05, 0.95] }
            : { scale: 1 }
        }
        transition={{ duration: isUrgent ? 0.55 : 1.0, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Core orb */}
      <motion.div
        className="relative flex items-center justify-center rounded-full overflow-hidden"
        style={{
          width: 112,
          height: 112,
          backgroundColor: colors.core,
          boxShadow: `0 0 40px 12px ${colors.glow}`,
        }}
        animate={{ backgroundColor: colors.core }}
        transition={{ duration: 0.5 }}
      >
        {/* Spinning gradient for processing */}
        <AnimatePresence>
          {isProcessing && (
            <motion.div
              key="spinner"
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  "conic-gradient(from 0deg, transparent 0%, rgba(167,139,250,0.7) 50%, transparent 100%)",
              }}
              animate={{ rotate: 360 }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
              exit={{ opacity: 0 }}
            />
          )}
        </AnimatePresence>

        {/* Wave bars for speaking */}
        <AnimatePresence>{isSpeaking && <WaveBars />}</AnimatePresence>
      </motion.div>
    </div>
  );
}

// ─── State label ──────────────────────────────────────────────────────────────

const STATE_LABELS: Record<string, string> = {
  idle: "Ready",
  recording: "Listening…",
  transcribing: "Transcribing…",
  thinking: "Thinking…",
  speaking: "Speaking…",
  error: "Error",
  urgent: "⚠ High Stress Detected",
};

export function StateLabel({ appState, isUrgent }: StatusOrbProps) {
  const key = getStateKey(appState, isUrgent);
  const label = STATE_LABELS[key] ?? "Ready";
  const colors = STATE_COLORS[key] ?? STATE_COLORS.idle;

  return (
    <motion.p
      key={key}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="text-sm font-semibold tracking-widest uppercase"
      style={{ color: colors.core }}
    >
      {label}
    </motion.p>
  );
}
