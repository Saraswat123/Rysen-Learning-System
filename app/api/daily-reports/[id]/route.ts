export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { Role } from "@/app/generated/prisma/client";

function isAdmin(role: Role) {
  return role === Role.ADMIN || role === Role.SUPER_ADMIN;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSession();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const report = await db.dailyReport.findUnique({
    where: { id },
    include: {
      educator: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true } },
    },
  });
  if (!report)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!isAdmin(user.role) && report.educatorId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(report);
}

// Admin-only edit — lets admin correct a filed report (typo'd subject, wrong
// answer) without the educator being able to rewrite their own history.
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id } = await params;
  const body = (await req.json()) as {
    subjectId?: string | null;
    lessons?: { grade: string; text: string }[];
    answers?: Record<string, string | boolean>;
  };
  const data: Record<string, unknown> = {
    editedById: user.id,
    editedAt: new Date(),
  };
  if (body.subjectId !== undefined) data.subjectId = body.subjectId;
  if (body.lessons !== undefined) data.lessons = body.lessons;
  if (body.answers !== undefined) data.answers = body.answers;

  const report = await db.dailyReport.update({ where: { id }, data });
  return NextResponse.json(report);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id } = await params;
  await db.dailyReport.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
