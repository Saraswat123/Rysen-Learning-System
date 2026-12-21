export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { DailyReportAnswerKind, Role } from "@/app/generated/prisma/client";

function isAdmin(role: Role) {
  return role === Role.ADMIN || role === Role.SUPER_ADMIN;
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id } = await params;
  const body = (await req.json()) as {
    label?: string;
    kind?: DailyReportAnswerKind;
    options?: string[];
    subjectId?: string | null;
    isActive?: boolean;
    order?: number;
  };
  const data: Record<string, unknown> = {};
  if (body.label !== undefined) data.label = body.label.trim();
  if (body.kind !== undefined) data.kind = body.kind;
  if (body.options !== undefined)
    data.options = body.options.filter((o) => o.trim());
  if (body.subjectId !== undefined) data.subjectId = body.subjectId || null;
  if (body.isActive !== undefined) data.isActive = body.isActive;
  if (body.order !== undefined) data.order = body.order;

  const question = await db.dailyReportQuestion.update({ where: { id }, data });
  return NextResponse.json(question);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id } = await params;
  await db.dailyReportQuestion.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
