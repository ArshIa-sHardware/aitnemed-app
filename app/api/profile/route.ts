/**
 * GET  /api/profile  – fetch the authenticated user's patient profile
 * PUT  /api/profile  – create or update the authenticated user's patient profile
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PatientProfileSchema } from "@/lib/zod-schemas";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await prisma.patientProfile.findUnique({
    where: { userId: session.user.id },
  });

  if (!profile) {
    return NextResponse.json({ profile: null }, { status: 200 });
  }

  return NextResponse.json({
    profile: {
      ...profile,
      secondaryLanguages: JSON.parse(profile.secondaryLanguages),
      diagnosis: JSON.parse(profile.diagnosis),
      knownTriggers: JSON.parse(profile.knownTriggers),
      comfortTopics: JSON.parse(profile.comfortTopics),
      lifeStory: JSON.parse(profile.lifeStory),
      medications: JSON.parse(profile.medications ?? "[]"),
      emergencyContact: JSON.parse(profile.emergencyContact ?? "{}"),
      medicalHistory: profile.medicalHistory ?? "",
      behavioralNotes: profile.behavioralNotes ?? "",
      voiceLanguage: profile.voiceLanguage ?? null,
    },
  });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = PatientProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0].message },
      { status: 400 }
    );
  }

  const data = parsed.data;

  const sharedFields = {
    patientName: data.patientName,
    preferredName: data.preferredName,
    age: data.age,
    primaryLanguage: data.primaryLanguage,
    secondaryLanguages: JSON.stringify(data.secondaryLanguages),
    staffVoiceId: data.staffVoiceId,
    diagnosis: JSON.stringify(data.diagnosis),
    knownTriggers: JSON.stringify(data.knownTriggers),
    comfortTopics: JSON.stringify(data.comfortTopics),
    lifeStory: JSON.stringify(data.lifeStory),
    medications: JSON.stringify(data.medications),
    emergencyContact: JSON.stringify(data.emergencyContact),
    medicalHistory: data.medicalHistory,
    behavioralNotes: data.behavioralNotes,
  };

  const profile = await prisma.patientProfile.upsert({
    where: { userId: session.user.id },
    update: sharedFields,
    create: { userId: session.user.id, ...sharedFields },
  });

  return NextResponse.json({ profile }, { status: 200 });
}
