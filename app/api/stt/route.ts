/**
 * /api/stt  –  Speech-to-Text Route
 *
 * Primary:  Google Cloud Speech-to-Text v1p1beta1 (better accuracy for dementia
 *           patients with slurred speech, especially non-English languages).
 * Fallback: Groq Whisper (used when GOOGLE_API_KEY is not set).
 *
 * Accepts multipart/form-data POST with a single "audio" file field.
 * Looks up the patient's primary language and passes it as a hint.
 */

import { NextRequest, NextResponse } from "next/server";
import OpenAI, { toFile } from "openai";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { STTResponse, STTErrorResponse } from "@/lib/types";

const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});

// ─── Language code maps ────────────────────────────────────────────────────────

/** Profile language name → Google STT BCP-47 code */
const GOOGLE_LANGUAGE_CODES: Record<string, string> = {
  English:    "en-US",
  Spanish:    "es-ES",
  Mandarin:   "zh-CN",
  Cantonese:  "yue-Hant-HK",
  French:     "fr-FR",
  German:     "de-DE",
  Italian:    "it-IT",
  Japanese:   "ja-JP",
  Korean:     "ko-KR",
  Portuguese: "pt-BR",
  Arabic:     "ar-SA",
  Hindi:      "hi-IN",
  Vietnamese: "vi-VN",
  Tagalog:    "fil-PH",
};

/** Profile language name → Whisper ISO 639-1 code (fallback) */
const WHISPER_LANGUAGE_CODES: Record<string, string> = {
  English:    "en",
  Spanish:    "es",
  Mandarin:   "zh",
  Cantonese:  "zh",
  French:     "fr",
  German:     "de",
  Italian:    "it",
  Japanese:   "ja",
  Korean:     "ko",
  Portuguese: "pt",
  Arabic:     "ar",
  Hindi:      "hi",
  Vietnamese: "vi",
  Tagalog:    "tl",
};

/** MIME type → Google STT encoding string */
const GOOGLE_ENCODING: Record<string, string> = {
  "audio/webm":  "WEBM_OPUS",
  "audio/ogg":   "OGG_OPUS",
  "audio/wav":   "LINEAR16",
  "audio/flac":  "FLAC",
  "audio/mpeg":  "MP3",
  "audio/mp3":   "MP3",
  "audio/mp4":   "MP3", // approximate — Google doesn't support M4A natively
};

const MAX_BYTES = 24 * 1024 * 1024;

export async function POST(req: NextRequest): Promise<NextResponse<STTResponse | STTErrorResponse>> {
  // 1. Auth
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" } as STTErrorResponse, { status: 401 });
  }

  // 2. Look up patient language
  const profile = await prisma.patientProfile.findUnique({
    where: { userId: session.user.id },
    select: { primaryLanguage: true },
  });
  const primaryLanguage = profile?.primaryLanguage ?? "English";
  const googleLangCode  = GOOGLE_LANGUAGE_CODES[primaryLanguage]  ?? "en-US";
  const whisperLangCode = WHISPER_LANGUAGE_CODES[primaryLanguage] ?? undefined;

  // 3. Validate content type
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 415 });
  }

  // 4. Parse form data
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Could not parse form data" }, { status: 400 });
  }

  const audioField = formData.get("audio");
  if (!audioField || !(audioField instanceof File)) {
    return NextResponse.json({ error: 'Missing required field "audio"' }, { status: 400 });
  }
  if (audioField.size > MAX_BYTES) {
    return NextResponse.json({ error: "Audio file too large (max 24 MB)" }, { status: 413 });
  }
  if (audioField.size === 0) {
    return NextResponse.json({ error: "Audio file is empty" }, { status: 400 });
  }

  // 5. Read audio bytes
  let audioBuffer: Buffer;
  try {
    audioBuffer = Buffer.from(await audioField.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "Failed to read audio data" }, { status: 500 });
  }

  const baseMime = audioField.type.split(";")[0].trim();

  // 6a. Google Cloud STT (primary — used when GOOGLE_API_KEY is set)
  if (process.env.GOOGLE_API_KEY) {
    try {
      const encoding = GOOGLE_ENCODING[baseMime] ?? "WEBM_OPUS";
      const audioContent = audioBuffer.toString("base64");

      const body = {
        config: {
          encoding,
          languageCode: googleLangCode,
          enableAutomaticPunctuation: true,
          model: "latest_long",
          useEnhanced: true,
          // Help Google handle accented / slower speech common in dementia patients
          speechContexts: [
            { phrases: ["<help>", "<needs_help>", "<unclear>"], boost: 0 },
          ],
          metadata: {
            interactionType: "VOICE_COMMAND",
            microphoneDistance: "NEARFIELD",
            recordingDeviceType: "SMARTPHONE",
          },
        },
        audio: { content: audioContent },
      };

      const res = await fetch(
        `https://speech.googleapis.com/v1p1beta1/speech:recognize?key=${process.env.GOOGLE_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ alternatives?: Array<{ transcript: string }> }>;
        };
        const transcript =
          data.results
            ?.flatMap((r) => r.alternatives ?? [])
            .map((a) => a.transcript)
            .join(" ")
            .trim() ?? "";

        if (transcript) {
          return NextResponse.json({ transcript }, { status: 200 });
        }
        // Empty transcript — fall through to Whisper
      } else {
        const errText = await res.text();
        console.error("[stt] Google STT error:", res.status, errText);
        // Fall through to Whisper on Google API error
      }
    } catch (err) {
      console.error("[stt] Google STT fetch error:", err);
      // Fall through to Whisper
    }
  }

  // 6b. Groq Whisper fallback
  const mimeToExt: Record<string, string> = {
    "audio/webm": "webm",
    "audio/ogg":  "ogg",
    "audio/mp4":  "mp4",
    "audio/mpeg": "mp3",
    "audio/wav":  "wav",
    "audio/flac": "flac",
  };
  const ext = mimeToExt[baseMime] ?? "webm";

  try {
    const whisperFile = await toFile(audioBuffer, `audio.${ext}`, { type: audioField.type });

    const response = await groq.audio.transcriptions.create({
      file: whisperFile,
      model: "whisper-large-v3-turbo",
      language: whisperLangCode,
      prompt:
        "Transcribe this audio accurately, including incomplete words and slurred speech. " +
        "Do not translate — output in the original spoken language.",
    });

    return NextResponse.json({ transcript: response.text.trim() }, { status: 200 });
  } catch (err) {
    console.error("[stt] Whisper error:", err);
    const message =
      err instanceof OpenAI.APIError
        ? `STT error ${err.status}: ${err.message}`
        : "Transcription service unavailable";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
