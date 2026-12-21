"use client";

import { useState, useEffect } from "react";
import {
  CalendarCheck,
  CalendarX,
  Plus,
  Trash2,
  CheckCircle2,
} from "lucide-react";

type ReportType = "MORNING" | "END_OF_DAY";
type AnswerKind = "YES_NO" | "TEXT" | "MCQ";

interface Subject {
  id: string;
  name: string;
  isActive: boolean;
}
interface Question {
  id: string;
  label: string;
  kind: AnswerKind;
  options: string[];
  isActive: boolean;
}
interface Lesson {
  grade: string;
  text: string;
}
interface FiledReport {
  id: string;
  type: ReportType;
  checkedAt: string;
  subject: { name: string } | null;
  lessons: Lesson[];
}

const TODAY_LABEL = new Date().toLocaleDateString("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function emptyLesson(): Lesson {
  return { grade: "", text: "" };
}

function ReportForm({
  type,
  subjects,
  onFiled,
}: {
  type: ReportType;
  subjects: Subject[];
  onFiled: (r: FiledReport) => void;
}) {
  const [subjectId, setSubjectId] = useState("");
  const [lessons, setLessons] = useState<Lesson[]>([emptyLesson()]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);

  // Each subject can have its own question set (admin-scoped per subject),
  // plus whatever applies to every subject — re-fetch whenever the
  // educator changes the subject, not just once on mount.
  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams({ type, activeOnly: "1" });
    if (subjectId) params.set("subjectId", subjectId);
    fetch(`/api/admin/daily-report-questions?${params}`)
      .then((r) => r.json())
      .then((qs) => {
        if (!ignore) setQuestions(qs);
      });
    return () => {
      ignore = true;
    };
  }, [type, subjectId]);

  function updateLesson(i: number, patch: Partial<Lesson>) {
    setLessons((prev) =>
      prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    );
  }

  async function submit() {
    setSaving(true);
    setError("");
    const coords = await new Promise<{ latitude?: number; longitude?: number }>(
      (resolve) => {
        if (!navigator.geolocation) return resolve({});
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            resolve({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            }),
          () => resolve({}),
          { timeout: 4000 },
        );
      },
    );
    try {
      const res = await fetch("/api/daily-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          subjectId: subjectId || undefined,
          lessons: lessons.filter((l) => l.grade.trim() || l.text.trim()),
          answers,
          ...coords,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      onFiled(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to submit");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="text-sm font-semibold text-charcoal/70">
          Subject
        </label>
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2"
        >
          <option value="">Select subject</option>
          {subjects
            .filter((s) => s.isActive)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-charcoal/70">
            Lesson / Activity
          </label>
          <button
            type="button"
            onClick={() => setLessons((prev) => [...prev, emptyLesson()])}
            className="flex items-center gap-1 text-xs font-semibold text-teal"
          >
            <Plus size={14} /> Add grade
          </button>
        </div>
        <div className="mt-2 space-y-2">
          {lessons.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={l.grade}
                onChange={(e) => updateLesson(i, { grade: e.target.value })}
                placeholder="Grade (e.g. 4A)"
                className="w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
              <input
                value={l.text}
                onChange={(e) => updateLesson(i, { text: e.target.value })}
                placeholder="Lesson / activity, chapter, subject"
                className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
              {lessons.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLessons((prev) => prev.filter((_, idx) => idx !== i))
                  }
                >
                  <Trash2 size={16} className="text-charcoal/40" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {questions
          .filter((q) => q.isActive)
          .map((q) => (
            <div key={q.id}>
              <label className="text-sm font-semibold text-charcoal/70">
                {q.label}
              </label>
              {q.kind === "YES_NO" ? (
                <div className="mt-1 flex gap-2">
                  {["Yes", "No"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                      }
                      className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                        answers[q.id] !== opt
                          ? "bg-gray-100 text-charcoal/60"
                          : opt === "No"
                            ? "bg-red-500 text-white"
                            : "bg-teal text-white"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : q.kind === "MCQ" ? (
                <div className="mt-1 flex flex-wrap gap-2">
                  {q.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                      }
                      className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                        answers[q.id] === opt
                          ? "bg-teal text-white"
                          : "bg-gray-100 text-charcoal/60"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  value={answers[q.id] ?? ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                  }
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                />
              )}
            </div>
          ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        onClick={submit}
        disabled={saving}
        className="w-full rounded-xl bg-midnight py-3 font-semibold text-white disabled:opacity-50"
      >
        {saving
          ? "Submitting…"
          : type === "MORNING"
            ? "Submit Check-in"
            : "Submit Check-out"}
      </button>
    </div>
  );
}

function formatElapsed(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function ElapsedSince({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return <>{formatElapsed(now - new Date(since).getTime())}</>;
}

function DayTimeline({ checkedInAt }: { checkedInAt: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 flex items-center gap-3 text-sm">
      <div className="flex-1 text-center">
        <p className="font-semibold text-midnight">
          {fmt(new Date(checkedInAt))}
        </p>
        <p className="text-xs text-charcoal/50">Checked in</p>
      </div>
      <div className="flex-1 text-center text-charcoal/40">
        <p className="font-semibold">
          {formatElapsed(now.getTime() - new Date(checkedInAt).getTime())}
        </p>
        <p className="text-xs">elapsed</p>
      </div>
      <div className="flex-1 text-center">
        <p className="font-semibold text-midnight">{fmt(now)}</p>
        <p className="text-xs text-charcoal/50">Now — checking out</p>
      </div>
    </div>
  );
}

function FiledSummary({ report }: { report: FiledReport }) {
  return (
    <div className="rounded-2xl border border-gold/40 bg-gold/5 p-5">
      <div className="flex items-center gap-2 text-emerald-700">
        <CheckCircle2 size={18} />
        <span className="font-semibold">
          {report.type === "MORNING" ? "Checked in" : "Checked out"} at{" "}
          {new Date(report.checkedAt).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
      {report.type === "MORNING" && (
        <p className="mt-1 text-sm text-teal font-semibold">
          Day running — <ElapsedSince since={report.checkedAt} />
        </p>
      )}
      {report.subject && (
        <p className="mt-2 text-sm text-charcoal/70">
          Subject: {report.subject.name}
        </p>
      )}
      {report.lessons?.length > 0 && (
        <ul className="mt-1 text-sm text-charcoal/70 list-disc pl-5">
          {report.lessons.map((l, i) => (
            <li key={i}>
              {l.grade}: {l.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function DailyReportPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [filed, setFiled] = useState<Record<ReportType, FiledReport | null>>({
    MORNING: null,
    END_OF_DAY: null,
  });
  const [active, setActive] = useState<ReportType | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");

  async function getJson(url: string) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
    return res.json();
  }

  async function load() {
    setLoadError("");
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [s, todays] = await Promise.all([
        getJson("/api/admin/daily-report-subjects"),
        getJson(`/api/daily-reports?from=${today}&to=${today}`),
      ]);
      setSubjects(s);
      const byType: Record<ReportType, FiledReport | null> = {
        MORNING: null,
        END_OF_DAY: null,
      };
      for (const r of todays as FiledReport[]) byType[r.type] = r;
      setFiled(byType);
      setLoaded(true);

      const requested = new URLSearchParams(window.location.search).get("open");
      if (
        (requested === "MORNING" || requested === "END_OF_DAY") &&
        !byType[requested]
      ) {
        setActive(requested);
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load");
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  if (loadError) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-red-600">
          Couldn&apos;t load your daily report: {loadError}
        </p>
        <button
          onClick={load}
          className="rounded-xl bg-midnight px-4 py-2 text-white font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!loaded) return <div className="p-8 text-charcoal/50">Loading…</div>;

  return (
    <div className="max-w-2xl mx-auto p-6 md:p-10 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-midnight">Daily Report</h1>
        <p className="text-charcoal/60">{TODAY_LABEL}</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => setActive(active === "MORNING" ? null : "MORNING")}
          disabled={!!filed.MORNING}
          className={`flex flex-col items-center gap-2 rounded-2xl border p-5 ${
            filed.MORNING
              ? "border-gray-200 bg-gray-50 opacity-60"
              : "border-teal/40 bg-teal/5"
          }`}
        >
          <CalendarCheck size={24} className="text-teal" />
          <span className="font-semibold text-charcoal">Check-in</span>
          <span className="text-xs text-charcoal/50">Morning report</span>
        </button>
        <button
          onClick={() =>
            setActive(active === "END_OF_DAY" ? null : "END_OF_DAY")
          }
          disabled={!!filed.END_OF_DAY}
          className={`flex flex-col items-center gap-2 rounded-2xl border p-5 ${
            filed.END_OF_DAY
              ? "border-gray-200 bg-gray-50 opacity-60"
              : "border-midnight/30 bg-midnight/5"
          }`}
        >
          <CalendarX size={24} className="text-midnight" />
          <span className="font-semibold text-charcoal">Check-out</span>
          <span className="text-xs text-charcoal/50">End-of-day report</span>
        </button>
      </div>

      {filed.MORNING && <FiledSummary report={filed.MORNING} />}
      {active === "MORNING" && !filed.MORNING && (
        <ReportForm
          type="MORNING"
          subjects={subjects}
          onFiled={(r) => {
            setFiled((prev) => ({ ...prev, MORNING: r }));
            setActive(null);
          }}
        />
      )}

      {filed.END_OF_DAY && <FiledSummary report={filed.END_OF_DAY} />}
      {active === "END_OF_DAY" && !filed.END_OF_DAY && filed.MORNING && (
        <DayTimeline checkedInAt={filed.MORNING.checkedAt} />
      )}
      {active === "END_OF_DAY" && !filed.END_OF_DAY && (
        <ReportForm
          type="END_OF_DAY"
          subjects={subjects}
          onFiled={(r) => {
            setFiled((prev) => ({ ...prev, END_OF_DAY: r }));
            setActive(null);
          }}
        />
      )}
    </div>
  );
}
