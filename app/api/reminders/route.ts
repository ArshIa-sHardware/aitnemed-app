/**
 * GET  /api/reminders  – list all active reminders for the authenticated user
 * POST /api/reminders  – create a new reminder
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CreateReminderSchema } from "@/lib/zod-schemas";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reminders = await prisma.reminder.findMany({
    where: { userId: session.user.id },
    orderBy: { dueDate: "asc" },
  });

  return NextResponse.json({ reminders }, { status: 200 });
}

export async function POST(req: NextRequest) {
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

  const parsed = CreateReminderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0].message },
      { status: 400 }
    );
  }

  const data = parsed.data;

  const reminder = await prisma.reminder.create({
    data: {
      userId: session.user.id,
      title: data.title,
      description: data.description,
      category: data.category,
      dueDate: new Date(data.dueDate),
      timeOfDay: data.timeOfDay,
      recurring: data.recurring,
    },
  });

  return NextResponse.json({ reminder }, { status: 201 });
}
