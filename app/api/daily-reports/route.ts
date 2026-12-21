export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { DailyReportType, Role } from "@/app/generated/prisma/client";
import { todayIST } from "@/lib/daily-reports";

function isAdmin(role: Role) {
  return role === Role.ADMIN || role === Role.SUPER_ADMIN;
}

// Educator: own reports (optionally filtered by date range). Admin: everyone's,
// optionally filtered by educatorId/branchId/date range — the "everyday work,
// educator wise" list.
export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  const dateFilter =
    from || to
      ? {
          date: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to) } : {}),
          },
        }
      : {};

  const where = isAdmin(user.role)
    ? {
        ...dateFilter,
        ...(sp.get("educatorId") ? { educatorId: sp.get("educatorId")! } : {}),
        ...(sp.get("branchId") ? { branchId: sp.get("branchId")! } : {}),
      }
    : { ...dateFilter, educatorId: user.id };

  const reports = await db.dailyReport.findMany({
    where,
    include: {
      educator: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true } },
    },
    orderBy: [{ date: "desc" }, { type: "asc" }],
  });
  return NextResponse.json(reports);
}

// Educator check-in (MORNING) or check-out (END_OF_DAY) for today. Date and
// campus are never client-supplied — date is always the server's today, and
// campus is always the educator's own branchId — so a past day can't be
// backfilled and a report can't be filed under another campus.
export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user || user.role !== Role.EDUCATOR) {
    return NextResponse.json(
      { error: "Only educators file check-in/check-out reports" },
      { status: 403 },
    );
  }

  const body = (await req.json()) as {
    type: DailyReportType;
    subjectId?: string;
    lessons?: { grade: string; text: string }[];
    answers?: Record<string, string | boolean>;
    latitude?: number;
    longitude?: number;
  };
  if (
    body.type !== DailyReportType.MORNING &&
    body.type !== DailyReportType.END_OF_DAY
  ) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const date = todayIST();
  const existing = await db.dailyReport.findUnique({
    where: {
      educatorId_date_type: { educatorId: user.id, date, type: body.type },
    },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Already filed for today" },
      { status: 409 },
    );
  }

  const report = await db.dailyReport.create({
    data: {
      type: body.type,
      date,
      educatorId: user.id,
      branchId: user.branchId,
      subjectId: body.subjectId || null,
      lessons: body.lessons ?? [],
      answers: body.answers ?? {},
      latitude: body.latitude,
      longitude: body.longitude,
    },
  });
  return NextResponse.json(report, { status: 201 });
}
