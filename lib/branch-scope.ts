import { NextResponse } from "next/server";
import { db } from "./db";
import { Role } from "@/app/generated/prisma/client";

type Staff = { role: Role; branchId: string | null };
type Mode = "read" | "edit";

const isAdmin = (u: Staff) =>
  u.role === Role.ADMIN || u.role === Role.SUPER_ADMIN;

/**
 * Educators read their own campus's records plus all-campus ones (branchId
 * null, admin-authored) and edit only their own campus's. Admins: everything.
 */
export function canAccessBranchRecord(
  user: Staff,
  record: { branchId: string | null },
  mode: Mode,
): boolean {
  if (isAdmin(user)) return true;
  if (user.role !== Role.EDUCATOR) return false;
  if (mode === "read" && record.branchId === null) return true;
  return !!user.branchId && record.branchId === user.branchId;
}

/** Prisma `where` fragment for list routes over branch-scoped records. */
export function educatorBranchListWhere(branchId: string | null) {
  return { OR: [{ branchId: null }, ...(branchId ? [{ branchId }] : [])] };
}

/**
 * Same as canAccessBranchRecord, for a record allocated to a SET of campuses
 * (StudentTest.branches) rather than one. A test with no campuses allocated
 * applies to every campus. Editing a multi-campus or all-campus test (an
 * admin-only option) is restricted to admins; an educator can edit a test
 * only when it's scoped to exactly their own single campus.
 */
export function canAccessMultiBranchRecord(
  user: Staff,
  record: { branches: { id: string }[] },
  mode: Mode,
): boolean {
  if (isAdmin(user)) return true;
  if (user.role !== Role.EDUCATOR) return false;
  if (mode === "read")
    return (
      record.branches.length === 0 ||
      record.branches.some((b) => b.id === user.branchId)
    );
  return (
    record.branches.length === 1 &&
    !!user.branchId &&
    record.branches[0].id === user.branchId
  );
}

/** Prisma `where` fragment for list routes over a record scoped to a set of campuses. */
export function educatorMultiBranchListWhere(branchId: string | null) {
  return {
    OR: [
      { branches: { none: {} } },
      ...(branchId ? [{ branches: { some: { id: branchId } } }] : []),
    ],
  };
}

const notFound = () =>
  NextResponse.json({ error: "Not found" }, { status: 404 });

export async function studentTestDenied(
  user: Staff,
  testId: string,
  mode: Mode,
): Promise<NextResponse | null> {
  if (isAdmin(user)) return null;
  const test = await db.studentTest.findUnique({
    where: { id: testId },
    select: { branches: { select: { id: true } } },
  });
  if (!test) return notFound();
  return canAccessMultiBranchRecord(user, test, mode) ? null : notFound();
}

export async function studentProgramDenied(
  user: Staff,
  programId: string,
  mode: Mode,
): Promise<NextResponse | null> {
  if (isAdmin(user)) return null;
  const program = await db.studentProgram.findUnique({
    where: { id: programId },
    select: { branchId: true },
  });
  if (!program) return notFound();
  return canAccessBranchRecord(user, program, mode) ? null : notFound();
}
