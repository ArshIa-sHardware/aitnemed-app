import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const audio = form.get("audio") as Blob | null;
  const name  = (form.get("name") as string) || "Loved One Voice";

  if (!audio) return NextResponse.json({ error: "No audio" }, { status: 400 });

  const el = new FormData();
  el.append("name", name);
  el.append("description", "Cloned via AitneMed.AI");
  el.append("files", audio, "voice.webm");

  const res = await fetch("https://api.elevenlabs.io/v1/voices/add", {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "" },
    body: el,
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("[clone-voice]", err);
    return NextResponse.json({ error: "Voice cloning failed" }, { status: 502 });
  }

  const data = await res.json();
  return NextResponse.json({ voiceId: data.voice_id });
}
