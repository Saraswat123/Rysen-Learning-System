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
  // subjectId given (educator filling a form for that subject): return
  // questions that apply to every subject (subjectId null) PLUS ones scoped
  // to this subject. No subjectId (admin managing the question bank): return
  // everything, so admin can see and edit each subject's own set.
  const subjectId = req.nextUrl.searchParams.get("subjectId");
  const questions = await db.dailyReportQuestion.findMany({
    where: {
      ...(type ? { type } : {}),
      ...(activeOnly ? { isActive: true } : {}),
      ...(subjectId ? { OR: [{ subjectId: null }, { subjectId }] } : {}),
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
    subjectId?: string | null;
  };
  if (!body.type || !body.label?.trim()) {
    return NextResponse.json(
      { error: "type and label required" },
      { status: 400 },
    );
  }

  const subjectId = body.subjectId || null;
  const maxOrder = await db.dailyReportQuestion.aggregate({
    where: { type: body.type, subjectId },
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
      subjectId,
      order: (maxOrder._max.order ?? -1) + 1,
    },
  });
  return NextResponse.json(question, { status: 201 });
}
