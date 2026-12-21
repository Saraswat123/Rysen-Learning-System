export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import {
  DailyReportAnswerKind,
  DailyReportType,
  Role,
} from "@/app/generated/prisma/client";

function isAdmin(role: Role) {
  return role === Role.ADMIN || role === Role.SUPER_ADMIN;
}

export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const type = req.nextUrl.searchParams.get("type") as DailyReportType | null;
  const activeOnly = req.nextUrl.searchParams.get("activeOnly") === "1";
  const questions = await db.dailyReportQuestion.findMany({
    where: {
      ...(type ? { type } : {}),
      ...(activeOnly ? { isActive: true } : {}),
    },
    orderBy: { order: "asc" },
  });
  return NextResponse.json(questions);
}

export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user || !isAdmin(user.role))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const body = (await req.json()) as {
    type: DailyReportType;
    label: string;
    kind?: DailyReportAnswerKind;
    options?: string[];
  };
  if (!body.type || !body.label?.trim()) {
    return NextResponse.json(
      { error: "type and label required" },
      { status: 400 },
    );
  }

  const maxOrder = await db.dailyReportQuestion.aggregate({
    where: { type: body.type },
    _max: { order: true },
  });
  const question = await db.dailyReportQuestion.create({
    data: {
      type: body.type,
      label: body.label.trim(),
      kind: body.kind ?? DailyReportAnswerKind.YES_NO,
      options:
        body.kind === DailyReportAnswerKind.MCQ
          ? (body.options ?? []).filter((o) => o.trim())
          : [],
      order: (maxOrder._max.order ?? -1) + 1,
    },
  });
  return NextResponse.json(question, { status: 201 });
}
