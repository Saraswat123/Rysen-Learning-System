"use client";

import { useState, useEffect, useCallback } from "react";
import {
  CalendarCheck,
  Plus,
  Trash2,
  Pencil,
  Save,
  X,
  Share2,
  MapPin,
} from "lucide-react";

type ReportType = "MORNING" | "END_OF_DAY";
type AnswerKind = "YES_NO" | "TEXT" | "MCQ";

interface Subject {
  id: string;
  name: string;
  isActive: boolean;
  order: number;
}
interface Question {
  id: string;
  type: ReportType;
  label: string;
  kind: AnswerKind;
  options: string[];
  subjectId: string | null;
  isActive: boolean;
  order: number;
}
interface Lesson {
  grade: string;
  text: string;
}
interface ReportRow {
  id: string;
  type: ReportType;
  date: string;
  checkedAt: string;
  latitude: number | null;
  longitude: number | null;
  educator: { id: string; name: string };
  branch: { id: string; name: string } | null;
  subject: { id: string; name: string } | null;
  lessons: Lesson[];
  answers: Record<string, string>;
  editedAt: string | null;
}

type Tab = "reports" | "subjects" | "questions";

function SubjectsTab({
  subjects,
  questions,
  reload,
}: {
  subjects: Subject[];
  questions: Question[];
  reload: () => void;
}) {
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  async function add() {
    if (!name.trim()) return;
    setAdding(true);
    setError("");
    try {
      const res = await fetch("/api/admin/daily-report-subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setName("");
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add subject");
    } finally {
      setAdding(false);
    }
  }

  async function toggleActive(s: Subject) {
    await fetch(`/api/admin/daily-report-subjects/${s.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !s.isActive }),
    });
    reload();
  }

  async function remove(id: string) {
    if (
      !confirm(
        "Delete this subject? Its own check-in/check-out questions will be deleted too.",
      )
    )
      return;
    await fetch(`/api/admin/daily-report-subjects/${id}`, { method: "DELETE" });
    reload();
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Computer, STEM"
          className="flex-1 rounded-xl border border-gray-200 px-3 py-2"
        />
        <button
          onClick={add}
          disabled={adding}
          className="rounded-xl bg-midnight px-4 py-2 text-white font-semibold flex items-center gap-1 disabled:opacity-50"
        >
          <Plus size={16} /> Add
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100">
        {subjects.map((s) => (
          <div key={s.id}>
            <button
              type="button"
              onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
              className="w-full flex items-center justify-between px-4 py-3 text-left"
            >
              <span
                className={s.isActive ? "" : "text-charcoal/40 line-through"}
              >
                {s.name}
                <span className="ml-2 text-xs text-charcoal/40">
                  {questions.filter((q) => q.subjectId === s.id).length}{" "}
                  question
                  {questions.filter((q) => q.subjectId === s.id).length === 1
                    ? ""
                    : "s"}{" "}
                  — tap to {expandedId === s.id ? "close" : "manage"}
                </span>
              </span>
              <div className="flex items-center gap-3">
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleActive(s);
                  }}
                  className="text-xs font-semibold text-teal"
                >
                  {s.isActive ? "Deactivate" : "Activate"}
                </span>
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(s.id);
                  }}
                >
                  <Trash2 size={16} className="text-charcoal/40" />
                </span>
              </div>
            </button>
            {expandedId === s.id && (
              <div className="px-4 pb-4 bg-gray-50/60">
                <SubjectQuestionsPanel
                  subjectId={s.id}
                  questions={questions.filter((q) => q.subjectId === s.id)}
                  reload={reload}
                />
              </div>
            )}
          </div>
        ))}
        {subjects.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-charcoal/40">
            No subjects yet.
          </p>
        )}
      </div>
    </div>
  );
}

function SubjectQuestionsPanel({
  subjectId,
  questions,
  reload,
}: {
  subjectId: string;
  questions: Question[];
  reload: () => void;
}) {
  const [type, setType] = useState<ReportType>("MORNING");
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<AnswerKind>("YES_NO");
  const [optionsText, setOptionsText] = useState("");
  const [error, setError] = useState("");

  async function add() {
    if (!label.trim()) return;
    if (kind === "MCQ" && !optionsText.trim()) return;
    setError("");
    try {
      const res = await fetch("/api/admin/daily-report-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          label,
          kind,
          subjectId,
          options: optionsText
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setLabel("");
      setOptionsText("");
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add question");
    }
  }

  async function toggleActive(q: Question) {
    await fetch(`/api/admin/daily-report-questions/${q.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !q.isActive }),
    });
    reload();
  }

  async function remove(id: string) {
    if (!confirm("Delete this question?")) return;
    await fetch(`/api/admin/daily-report-questions/${id}`, {
      method: "DELETE",
    });
    reload();
  }

  return (
    <div className="space-y-4 pt-1" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap gap-2 items-center">
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ReportType)}
          className="rounded-xl border border-gray-200 px-3 py-2 bg-white"
        >
          <option value="MORNING">Check-in</option>
          <option value="END_OF_DAY">Check-out</option>
        </select>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Question label"
          className="flex-1 min-w-[180px] rounded-xl border border-gray-200 px-3 py-2 bg-white"
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as AnswerKind)}
          className="rounded-xl border border-gray-200 px-3 py-2 bg-white"
        >
          <option value="YES_NO">Yes / No</option>
          <option value="TEXT">Free text / Remark</option>
          <option value="MCQ">MCQ</option>
        </select>
        {kind === "MCQ" && (
          <input
            value={optionsText}
            onChange={(e) => setOptionsText(e.target.value)}
            placeholder="Options, comma separated"
            className="flex-1 min-w-[220px] rounded-xl border border-gray-200 px-3 py-2 bg-white"
          />
        )}
        <button
          onClick={add}
          className="rounded-xl bg-midnight px-4 py-2 text-white font-semibold flex items-center gap-1"
        >
          <Plus size={16} /> Add
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {(["MORNING", "END_OF_DAY"] as ReportType[]).map((t) => (
        <div key={t}>
          <p className="text-xs font-semibold text-charcoal/40 uppercase tracking-wide mb-1">
            {t === "MORNING" ? "Check-in" : "Check-out"}
          </p>
          <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-white">
            {questions
              .filter((q) => q.type === t)
              .map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between px-4 py-3"
                >
                  <div>
                    <span
                      className={
                        q.isActive ? "" : "text-charcoal/40 line-through"
                      }
                    >
                      {q.label}
                    </span>
                    <span className="ml-2 text-xs text-charcoal/40">
                      {q.kind === "YES_NO"
                        ? "Yes/No"
                        : q.kind === "MCQ"
                          ? `MCQ: ${q.options.join(", ")}`
                          : "Text"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleActive(q)}
                      className="text-xs font-semibold text-teal"
                    >
                      {q.isActive ? "Deactivate" : "Activate"}
                    </button>
                    <button onClick={() => remove(q.id)}>
                      <Trash2 size={16} className="text-charcoal/40" />
                    </button>
                  </div>
                </div>
              ))}
            {questions.filter((q) => q.type === t).length === 0 && (
              <p className="px-4 py-4 text-center text-xs text-charcoal/30">
                No questions here yet.
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function QuestionsTab({
  questions,
  reload,
}: {
  questions: Question[];
  reload: () => void;
}) {
  const [type, setType] = useState<ReportType>("MORNING");
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<AnswerKind>("YES_NO");
  const [optionsText, setOptionsText] = useState("");
  const [error, setError] = useState("");

  async function add() {
    if (!label.trim()) return;
    if (kind === "MCQ" && !optionsText.trim()) return;
    setError("");
    try {
      const res = await fetch("/api/admin/daily-report-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          label,
          kind,
          subjectId: null,
          options: optionsText
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setLabel("");
      setOptionsText("");
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add question");
    }
  }

  async function toggleActive(q: Question) {
    await fetch(`/api/admin/daily-report-questions/${q.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !q.isActive }),
    });
    reload();
  }

  async function remove(id: string) {
    if (!confirm("Delete this question?")) return;
    await fetch(`/api/admin/daily-report-questions/${id}`, {
      method: "DELETE",
    });
    reload();
  }

  const globalQuestions = questions.filter((q) => !q.subjectId);

  return (
    <div className="space-y-6">
      <p className="text-sm text-charcoal/50">
        Questions added here apply to every subject. To add a question for just
        one subject (e.g. only STEM), open that subject in the Subjects tab.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ReportType)}
          className="rounded-xl border border-gray-200 px-3 py-2"
        >
          <option value="MORNING">Morning report</option>
          <option value="END_OF_DAY">End-of-day report</option>
        </select>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Question label"
          className="flex-1 min-w-[200px] rounded-xl border border-gray-200 px-3 py-2"
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as AnswerKind)}
          className="rounded-xl border border-gray-200 px-3 py-2"
        >
          <option value="YES_NO">Yes / No</option>
          <option value="TEXT">Free text / Remark</option>
          <option value="MCQ">MCQ</option>
        </select>
        {kind === "MCQ" && (
          <input
            value={optionsText}
            onChange={(e) => setOptionsText(e.target.value)}
            placeholder="Options, comma separated (e.g. Excellent, Good, Needs work)"
            className="flex-1 min-w-[260px] rounded-xl border border-gray-200 px-3 py-2"
          />
        )}
        <button
          onClick={add}
          className="rounded-xl bg-midnight px-4 py-2 text-white font-semibold flex items-center gap-1"
        >
          <Plus size={16} /> Add
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {(["MORNING", "END_OF_DAY"] as ReportType[]).map((t) => (
        <div key={t}>
          <h3 className="font-semibold text-charcoal/70 mb-2">
            {t === "MORNING" ? "Morning report" : "End-of-day report"}
          </h3>
          <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100">
            {globalQuestions
              .filter((q) => q.type === t)
              .map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between px-4 py-3"
                >
                  <div>
                    <span
                      className={
                        q.isActive ? "" : "text-charcoal/40 line-through"
                      }
                    >
                      {q.label}
                    </span>
                    <span className="ml-2 text-xs text-charcoal/40">
                      {q.kind === "YES_NO"
                        ? "Yes/No"
                        : q.kind === "MCQ"
                          ? `MCQ: ${q.options.join(", ")}`
                          : "Text"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleActive(q)}
                      className="text-xs font-semibold text-teal"
                    >
                      {q.isActive ? "Deactivate" : "Activate"}
                    </button>
                    <button onClick={() => remove(q.id)}>
                      <Trash2 size={16} className="text-charcoal/40" />
                    </button>
                  </div>
                </div>
              ))}
            {globalQuestions.filter((q) => q.type === t).length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-charcoal/40">
                No questions yet.
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function EditReportModal({
  report,
  subjects,
  onClose,
  onSaved,
}: {
  report: ReportRow;
  subjects: Subject[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [subjectId, setSubjectId] = useState(report.subject?.id ?? "");
  const [lessons, setLessons] = useState<Lesson[]>(
    report.lessons.length ? report.lessons : [{ grade: "", text: "" }],
  );
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    await fetch(`/api/daily-reports/${report.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectId: subjectId || null, lessons }),
    });
    setSaving(false);
    onSaved();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-lg space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-lg">
            Edit {report.type === "MORNING" ? "check-in" : "check-out"} —{" "}
            {report.educator.name}
          </h3>
          <button onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="w-full rounded-xl border border-gray-200 px-3 py-2"
        >
          <option value="">No subject</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="space-y-2">
          {lessons.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={l.grade}
                onChange={(e) =>
                  setLessons((p) =>
                    p.map((x, idx) =>
                      idx === i ? { ...x, grade: e.target.value } : x,
                    ),
                  )
                }
                placeholder="Grade"
                className="w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
              <input
                value={l.text}
                onChange={(e) =>
                  setLessons((p) =>
                    p.map((x, idx) =>
                      idx === i ? { ...x, text: e.target.value } : x,
                    ),
                  )
                }
                placeholder="Lesson / activity"
                className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
          ))}
          <button
            onClick={() => setLessons((p) => [...p, { grade: "", text: "" }])}
            className="text-xs font-semibold text-teal flex items-center gap-1"
          >
            <Plus size={14} /> Add grade
          </button>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="w-full rounded-xl bg-midnight py-2.5 text-white font-semibold flex items-center justify-center gap-2"
        >
          <Save size={16} /> {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

export default function AdminDailyCheckinPage() {
  const [tab, setTab] = useState<Tab>("reports");
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [editing, setEditing] = useState<ReportRow | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareLink, setShareLink] = useState("");

  const reload = useCallback(async () => {
    const [r, s, q] = await Promise.all([
      fetch("/api/daily-reports").then((res) => res.json()),
      fetch("/api/admin/daily-report-subjects").then((res) => res.json()),
      fetch("/api/admin/daily-report-questions").then((res) => res.json()),
    ]);
    setReports(r);
    setSubjects(s);
    setQuestions(q);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  async function shareThisWeek() {
    setSharing(true);
    const res = await fetch("/api/admin/daily-reports/weekly-summary", {
      method: "POST",
    });
    const data = await res.json();
    setShareLink(data.link);
    setSharing(false);
    window.open(data.link, "_blank");
  }

  return (
    <div className="p-6 md:p-10 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-midnight flex items-center gap-2">
            <CalendarCheck size={24} /> Daily Check-in
          </h1>
          <p className="text-charcoal/60">
            Educator check-in / check-out reports, replacing WhatsApp reporting.
          </p>
        </div>
        <button
          onClick={shareThisWeek}
          disabled={sharing}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-white font-semibold flex items-center gap-2"
        >
          <Share2 size={16} /> {sharing ? "Preparing…" : "Share This Week"}
        </button>
      </div>
      {shareLink && (
        <p className="text-xs text-charcoal/50">
          If WhatsApp didn&apos;t open:{" "}
          <a href={shareLink} target="_blank" className="text-teal underline">
            tap here
          </a>
          , pick the group, send.
        </p>
      )}

      <div className="flex gap-2 border-b border-gray-200">
        {(["reports", "subjects", "questions"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 font-semibold capitalize ${tab === t ? "border-b-2 border-midnight text-midnight" : "text-charcoal/50"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "subjects" && (
        <SubjectsTab
          subjects={subjects}
          questions={questions}
          reload={reload}
        />
      )}
      {tab === "questions" && (
        <QuestionsTab questions={questions} reload={reload} />
      )}
      {tab === "reports" && (
        <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-charcoal/50">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Educator</th>
                <th className="px-4 py-3">Campus</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id} className="border-t border-gray-50">
                  <td className="px-4 py-3">
                    {new Date(r.date).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                    })}
                  </td>
                  <td className="px-4 py-3">{r.educator.name}</td>
                  <td className="px-4 py-3">{r.branch?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    {r.type === "MORNING" ? "Check-in" : "Check-out"}
                  </td>
                  <td className="px-4 py-3 flex items-center gap-1">
                    {new Date(r.checkedAt).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {r.latitude != null && (
                      <MapPin size={12} className="text-charcoal/30" />
                    )}
                  </td>
                  <td className="px-4 py-3">{r.subject?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => setEditing(r)}>
                      <Pencil size={14} className="text-charcoal/40" />
                    </button>
                  </td>
                </tr>
              ))}
              {reports.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-charcoal/40"
                  >
                    No reports filed yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <EditReportModal
          report={editing}
          subjects={subjects}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
