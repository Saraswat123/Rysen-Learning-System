export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { Role } from "@/app/generated/prisma/client";

function isAdmin(role: Role) {
  return role === Role.ADMIN || role === Role.SUPER_ADMIN;
}

export async function GET() {
  const user = await getSession();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const subjects = await db.dailyReportSubject.findMany({
    orderBy: { order: "asc" },
  });
  return NextResponse.json(subjects);
}

export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { name } = (await req.json()) as { name: string };
  if (!name?.trim())
    return NextResponse.json({ error: "Name required" }, { status: 400 });

  const maxOrder = await db.dailyReportSubject.aggregate({
    _max: { order: true },
  });
  const subject = await db.dailyReportSubject.create({
    data: { name: name.trim(), order: (maxOrder._max.order ?? -1) + 1 },
  });
  return NextResponse.json(subject, { status: 201 });
}
