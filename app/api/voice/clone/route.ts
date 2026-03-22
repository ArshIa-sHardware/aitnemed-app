/**
 * POST /api/voice/clone
 *
 * Accepts a multipart/form-data upload with:
 *   - audio: File   (1–3 min of clean speech from the loved one)
 *   - name:  string (display name for the cloned voice)
 *
 * Calls the ElevenLabs Instant Voice Cloning API, saves the returned
 * voice_id to the authenticated user's PatientProfile, and returns it.
 *
 * Environment variables required:
 *   ELEVENLABS_API_KEY
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

const ELEVENLABS_API = "https://api.elevenlabs.io/v1/voices/add";
const MAX_BYTES = 50 * 1024 * 1024; // 50 MB

export async function POST(req: NextRequest) {
  // 1. Auth check
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 2. Parse multipart
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Expected multipart/form-data" },
      { status: 415 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Could not parse form data" }, { status: 400 });
  }

  const audioFile = formData.get("audio");
  const voiceName = formData.get("name");
  const voiceLanguage = formData.get("language"); // optional: language the sample was recorded in

  if (!audioFile || !(audioFile instanceof File)) {
    return NextResponse.json({ error: "Missing audio file" }, { status: 400 });
  }
  if (!voiceName || typeof voiceName !== "string" || !voiceName.trim()) {
    return NextResponse.json({ error: "Missing voice name" }, { status: 400 });
  }
  if (audioFile.size > MAX_BYTES) {
    return NextResponse.json({ error: "Audio file too large (max 50 MB)" }, { status: 413 });
  }

  // 3. Forward to ElevenLabs Instant Voice Cloning
  const elevenlabsForm = new FormData();
  elevenlabsForm.append("name", voiceName.trim());
  elevenlabsForm.append("description", `Cloned voice for AitneMed.AI – ${voiceName.trim()}`);
  elevenlabsForm.append("files", audioFile, audioFile.name);

  let voice_id: string;
  try {
    const res = await fetch(ELEVENLABS_API, {
      method: "POST",
      headers: {
        "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "",
      },
      body: elevenlabsForm,
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[voice/clone] ElevenLabs error:", err);
      return NextResponse.json(
        { error: `Voice cloning failed: ${res.statusText}` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { voice_id: string };
    voice_id = data.voice_id;
  } catch (err) {
    console.error("[voice/clone] Fetch error:", err);
    return NextResponse.json({ error: "Voice cloning service unavailable" }, { status: 502 });
  }

  // 4. Save voice_id to the user's PatientProfile
  try {
    const lang = typeof voiceLanguage === "string" && voiceLanguage.trim()
      ? voiceLanguage.trim()
      : null;

    await prisma.patientProfile.upsert({
      where: { userId: session.user.id },
      update: {
        lovedOneVoiceId: voice_id,
        ...(lang && { voiceLanguage: lang }),
      },
      create: {
        userId: session.user.id,
        patientName: "Patient",
        preferredName: "Patient",
        age: 0,
        lovedOneVoiceId: voice_id,
        ...(lang && { voiceLanguage: lang }),
      },
    });
  } catch (err) {
    console.error("[voice/clone] DB error:", err);
    // Return the voice_id anyway so the user can manually note it
    return NextResponse.json(
      { voice_id, warning: "Voice cloned but could not save to profile — note the ID" },
      { status: 200 }
    );
  }

  return NextResponse.json({ voice_id, voiceLanguage: voiceLanguage ?? null }, { status: 200 });
}
