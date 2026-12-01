export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { educatorMultiBranchListWhere } from "@/lib/branch-scope";
import { getStudentSession } from "@/lib/student-auth";
import { Role } from "@/app/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const forStudent = searchParams.get("student") === "true";

    if (forStudent) {
      const student = await getStudentSession();
      if (!student)
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      const now = new Date();
      // Show published tests allocated to no campus (all) OR to the student's
      // campus, and only within the schedule window (null bound = unbounded).
      const tests = await db.studentTest.findMany({
        where: {
          isPublished: true,
          ...educatorMultiBranchListWhere(student.branchId),
          AND: [
            { OR: [{ startAt: null }, { startAt: { lte: now } }] },
            { OR: [{ endAt: null }, { endAt: { gte: now } }] },
          ],
        },
        include: { _count: { select: { questions: true } } },
        orderBy: { order: "asc" },
      });
      const attempts = await db.studentAttempt.findMany({
        where: { studentId: student.id },
        orderBy: { completedAt: "desc" },
      });
      const attemptMap = new Map<string, (typeof attempts)[0]>();
      for (const a of attempts) {
        if (!attemptMap.has(a.testId)) attemptMap.set(a.testId, a);
      }
      return NextResponse.json(
        tests.map((t) => ({ ...t, attempt: attemptMap.get(t.id) ?? null })),
      );
    }

    const user = await getSession();
    if (
      !user ||
      (user.role !== Role.SUPER_ADMIN &&
        user.role !== Role.ADMIN &&
        user.role !== Role.EDUCATOR)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Educators see: their own campus's tests + every all-campus/multi-campus test
    const where =
      user.role === Role.EDUCATOR
        ? educatorMultiBranchListWhere(user.branchId)
        : {};

    const tests = await db.studentTest.findMany({
      where,
      include: {
        _count: { select: { questions: true, attempts: true } },
        branches: { select: { id: true, name: true, location: true } },
      },
      orderBy: { order: "asc" },
    });
    return NextResponse.json(tests);
  } catch (err) {
    console.error("[student-tests]", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSession();
    if (
      !user ||
      (user.role !== Role.SUPER_ADMIN &&
        user.role !== Role.ADMIN &&
        user.role !== Role.EDUCATOR)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }
    if (user.role === Role.EDUCATOR && !user.branchId) {
      return NextResponse.json(
        {
          error:
            "Your account has no campus assigned. Ask an admin to set one.",
        },
        { status: 400 },
      );
    }
    const body = await req.json();

    // Educators: always their own single campus. Admins: body.branchIds — an
    // array of campus ids, one or many; empty/omitted means every campus.
    const branchIds: string[] =
      user.role === Role.EDUCATOR
        ? [user.branchId as string]
        : Array.isArray(body.branchIds)
          ? body.branchIds.filter(
              (v: unknown): v is string => typeof v === "string",
            )
          : body.branchId
            ? [body.branchId]
            : [];

    const maxOrder = await db.studentTest.aggregate({ _max: { order: true } });
    const test = await db.studentTest.create({
      data: {
        title: body.title,
        description: body.description ?? null,
        subject: body.subject ?? "",
        targetClass: body.targetClass ?? "",
        timeLimitMinutes: body.timeLimitMinutes ?? 30,
        passScore: body.passScore ?? 60,
        isPublished: body.isPublished ?? false,
        order: (maxOrder._max.order ?? 0) + 1,
        createdBy: user.role,
        branchId: branchIds.length === 1 ? branchIds[0] : null,
        branches: { connect: branchIds.map((id) => ({ id })) },
        programId: body.programId ?? null,
        startAt: body.startAt ? new Date(body.startAt) : null,
        endAt: body.endAt ? new Date(body.endAt) : null,
      },
      include: { branches: { select: { id: true, name: true } } },
    });
    return NextResponse.json(test, { status: 201 });
  } catch (err) {
    console.error("[student-tests]", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }
}
