export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { Role } from "@/app/generated/prisma/client";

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
    name?: string;
    isActive?: boolean;
    order?: number;
  };
  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = body.name.trim();
  if (body.isActive !== undefined) data.isActive = body.isActive;
  if (body.order !== undefined) data.order = body.order;

  const subject = await db.dailyReportSubject.update({ where: { id }, data });
  return NextResponse.json(subject);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id } = await params;
  await db.dailyReportSubject.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
