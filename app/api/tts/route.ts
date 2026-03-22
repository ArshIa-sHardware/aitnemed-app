/**
 * /api/tts  –  Text-to-Speech
 *
 * Calls ElevenLabs with the best available voice:
 *   1. Provided voice_id (cloned voice from profile)
 *   2. Language-matched voice from VOICE_BY_LANGUAGE map
 *   3. Rachel (default ElevenLabs voice)
 *
 * If all three fail the client falls back to window.speechSynthesis.
 *
 * POST  { text, voice_id?, language_code? }
 */

import { NextRequest, NextResponse } from "next/server";
import { ElevenLabsClient } from "elevenlabs";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { STTErrorResponse } from "@/lib/types";

const elevenlabs = new ElevenLabsClient({
  apiKey: process.env.ELEVENLABS_API_KEY,
});

const MODEL_ID = "eleven_multilingual_v2";
const VOICE_SETTINGS = {
  stability: 0.45,
  similarity_boost: 0.85,
  style: 0.25,
  use_speaker_boost: true,
};

// Language-matched ElevenLabs voice IDs (from reference implementation)
// ISO 639-1 code → ElevenLabs voice ID
const VOICE_BY_LANG: Record<string, string> = {
  en: "SgG3x729SgH346SJc0ck",  // English
  es: "pqHfZKP75CvOlQylNhV4",  // Spanish
  tl: "onwK4e9ZLuTAKqWW03F9",  // Tagalog / Filipino
  zh: "XB0fDUnXU5powFXDhCwa",  // Mandarin Chinese
  hi: "cgSgspJ2msm6clMCkdW9",  // Hindi
  ar: "cjVigY5qzO86Huf0OWal",  // Arabic
  fr: "N2lVS1w4EtoT3dr4eOWO",  // French
  vi: "X0V9HEDEuaVhVqzVPUKM",  // Vietnamese
  ko: "pFZP5JQG7iQjIQuC4Bku",  // Korean
  pt: "TX3LPaxmHKxFdv7VOQHJ",  // Portuguese
};

const RACHEL_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // guaranteed to exist

async function streamVoice(vid: string, text: string) {
  const audioStream = await elevenlabs.textToSpeech.convertAsStream(vid, {
    text,
    model_id: MODEL_ID,
    voice_settings: VOICE_SETTINGS,
  });

  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of audioStream) {
          controller.enqueue(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk));
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Transfer-Encoding": "chunked",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse | Response> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" } as STTErrorResponse, { status: 401 });
  }

  let body: { text?: string; voice_id?: string; language_code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" } as STTErrorResponse, { status: 400 });
  }

  const text = (body.text ?? "").trim();
  if (!text) {
    return NextResponse.json({ error: "text is required" } as STTErrorResponse, { status: 400 });
  }

  const cleanText = text.replace(/\[.*?\]/g, " ").replace(/\s+/g, " ").trim();
  const langCode = (body.language_code ?? "en").split("-")[0].toLowerCase();

  // Build voice priority list — deduplicated
  const voiceQueue: string[] = [];
  if (body.voice_id) voiceQueue.push(body.voice_id);
  const langVoice = VOICE_BY_LANG[langCode];
  if (langVoice && !voiceQueue.includes(langVoice)) voiceQueue.push(langVoice);
  if (!voiceQueue.includes(RACHEL_VOICE_ID)) voiceQueue.push(RACHEL_VOICE_ID);

  for (const vid of voiceQueue) {
    try {
      return await streamVoice(vid, cleanText);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      console.warn(`[tts] voice ${vid} failed (${status ?? "?"}) — trying next`);
    }
  }

  // All voices failed — return 502 so client falls back to browser speech synthesis
  return NextResponse.json(
    { error: "TTS unavailable" } as STTErrorResponse,
    { status: 502 }
  );
}
