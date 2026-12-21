import { DailyReportType } from "@/app/generated/prisma/client";

const IST = "Asia/Kolkata";

/** "Today" in school-local time, as a UTC midnight Date — matches the `@db.Date` column. */
export function todayIST(): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Date(`${parts}T00:00:00.000Z`);
}

/** Monday..Sunday (inclusive) of the week containing `d`, both as UTC-midnight Dates. */
export function weekBounds(d: Date): { start: Date; end: Date } {
  const dow = d.getUTCDay(); // 0 = Sunday
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const start = new Date(d);
  start.setUTCDate(start.getUTCDate() + mondayOffset);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return { start, end };
}

/** The most recently completed Mon..Sun week before `now`'s current week. */
export function previousWeekBounds(now: Date): { start: Date; end: Date } {
  const { start: thisMonday } = weekBounds(now);
  const start = new Date(thisMonday);
  start.setUTCDate(start.getUTCDate() - 7);
  const end = new Date(thisMonday);
  end.setUTCDate(end.getUTCDate() - 1);
  return { start, end };
}

const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-IN", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
  });

type Lesson = { grade: string; text: string };

type ReportForSummary = {
  type: DailyReportType;
  date: Date;
  checkedAt: Date;
  lessons: unknown;
  answers: unknown;
  educator: { name: string };
  branch: { name: string } | null;
  subject: { id: string; name: string } | null;
};

type QuestionForSummary = {
  id: string;
  label: string;
  kind: string;
  subjectId: string | null;
};

function formatAnswer(kind: string, value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (kind === "YES_NO")
    return value === true || value === "true" || value === "Yes" ? "Yes" : "No";
  return String(value);
}

/** Plain-text weekly report, grouped by campus then educator, for the one-tap WhatsApp share. */
export function buildWeeklySummaryText(
  reports: ReportForSummary[],
  questions: QuestionForSummary[],
): string {
  const { start, end } = previousWeekBounds(new Date());
  const byQuestion = (type: DailyReportType, subjectId: string | null) =>
    questions.filter(
      (q) =>
        (q as unknown as { type: string }).type === type &&
        (q.subjectId === null || q.subjectId === subjectId),
    );

  const byBranch = new Map<string, ReportForSummary[]>();
  for (const r of reports) {
    const key = r.branch?.name ?? "Unassigned";
    if (!byBranch.has(key)) byBranch.set(key, []);
    byBranch.get(key)!.push(r);
  }

  const lines: string[] = [];
  lines.push(`*RYSEN Weekly Check-in Report*`);
  lines.push(`${fmtDay(start)} – ${fmtDay(end)}`);
  lines.push("");

  for (const [branchName, branchReports] of [...byBranch.entries()].sort()) {
    lines.push(`*${branchName}*`);
    const byEducator = new Map<string, ReportForSummary[]>();
    for (const r of branchReports) {
      if (!byEducator.has(r.educator.name)) byEducator.set(r.educator.name, []);
      byEducator.get(r.educator.name)!.push(r);
    }
    for (const [educatorName, eduReports] of [...byEducator.entries()].sort()) {
      lines.push(`  _${educatorName}_`);
      const byDate = new Map<string, ReportForSummary[]>();
      for (const r of eduReports) {
        const key = r.date.toISOString().slice(0, 10);
        if (!byDate.has(key)) byDate.set(key, []);
        byDate.get(key)!.push(r);
      }
      for (const [dateKey, dayReports] of [...byDate.entries()].sort()) {
        lines.push(`    ${fmtDay(new Date(dateKey))}:`);
        for (const r of dayReports.sort((a, b) =>
          a.type.localeCompare(b.type),
        )) {
          const label = r.type === "MORNING" ? "Check-in" : "Check-out";
          const subject = r.subject?.name ? ` (${r.subject.name})` : "";
          lines.push(`      ${label}${subject}`);
          const lessons = Array.isArray(r.lessons)
            ? (r.lessons as Lesson[])
            : [];
          for (const l of lessons) {
            if (l.text) lines.push(`        ${l.grade}: ${l.text}`);
          }
          const answers = (r.answers ?? {}) as Record<string, unknown>;
          for (const q of byQuestion(r.type, r.subject?.id ?? null)) {
            lines.push(
              `        ${q.label}: ${formatAnswer(q.kind, answers[q.id])}`,
            );
          }
        }
      }
    }
    lines.push("");
  }

  if (reports.length === 0)
    lines.push("No check-ins or check-outs were filed this week.");

  return lines.join("\n");
}

export function buildWaMeShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
