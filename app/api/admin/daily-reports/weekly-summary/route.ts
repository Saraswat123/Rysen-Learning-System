export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { Role } from "@/app/generated/prisma/client";
import {
  buildWaMeShareLink,
  buildWeeklySummaryText,
  previousWeekBounds,
} from "@/lib/daily-reports";

function isAdmin(role: Role) {
  return role === Role.ADMIN || role === Role.SUPER_ADMIN;
}

async function compute() {
  const { start, end } = previousWeekBounds(new Date());
  const reports = await db.dailyReport.findMany({
    where: { date: { gte: start, lte: end } },
    include: {
      educator: { select: { name: true } },
      branch: { select: { name: true } },
      subject: { select: { id: true, name: true } },
    },
    orderBy: [{ date: "asc" }],
  });
  const questions = await db.dailyReportQuestion.findMany({
    where: { isActive: true },
    orderBy: { order: "asc" },
  });
  const text = buildWeeklySummaryText(reports as never, questions as never);
  return { text, link: buildWaMeShareLink(text), reportCount: reports.length };
}

// Called by Vercel Cron every Monday — protected by CRON_SECRET, same pattern
// as /api/admin/weekly-digest. WhatsApp Business API cannot post into a group
// chat directly, so this drops a notification for every admin with a
// one-tap wa.me link instead of sending anything automatically.
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { reportCount } = await compute();
  const admins = await db.user.findMany({
    where: { role: { in: [Role.ADMIN, Role.SUPER_ADMIN] }, isActive: true },
    select: { id: true },
  });
  await db.notification.createMany({
    data: admins.map((a) => ({
      userId: a.id,
      title: "Weekly check-in report ready",
      message: `${reportCount} check-in/check-out reports filed last week. Open Daily Check-in to share it to WhatsApp.`,
      type: "DAILY_REPORT_WEEKLY",
    })),
  });
  return NextResponse.json({
    ok: true,
    notifiedAdmins: admins.length,
    reportCount,
  });
}

// Manual trigger from the admin Daily Check-in page — "Share This Week" button.
export async function POST() {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  return NextResponse.json(await compute());
}
