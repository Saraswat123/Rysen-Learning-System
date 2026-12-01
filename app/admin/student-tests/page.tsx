"use client";

import { useState, useEffect } from "react";
import {
  Plus,
  ClipboardList,
  Users,
  Clock,
  Eye,
  EyeOff,
  ChevronRight,
  Trash2,
  MapPin,
  Globe,
  CalendarClock,
} from "lucide-react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { testScheduleError, toUtcDateTime } from "@/lib/student-test-schedule";

interface Branch {
  id: string;
  name: string;
  location: string;
}
interface StudentTest {
  id: string;
  title: string;
  description: string | null;
  subject: string;
  targetClass: string;
  timeLimitMinutes: number;
  passScore: number;
  isPublished: boolean;
  order: number;
  branches: { id: string; name: string; location: string }[];
  startAt: string | null;
  endAt: string | null;
  _count: { questions: number; attempts: number };
}

function scheduleStatus(test: {
  startAt: string | null;
  endAt: string | null;
}) {
  if (!test.startAt && !test.endAt) return null;
  const now = Date.now();
  if (test.startAt && now < new Date(test.startAt).getTime())
    return { label: "Scheduled", cls: "bg-blue-100 text-blue-700" };
  if (test.endAt && now > new Date(test.endAt).getTime())
    return { label: "Ended", cls: "bg-gray-200 text-charcoal/60" };
  return { label: "Live now", cls: "bg-forest/10 text-forest" };
}

function fmtWindow(test: { startAt: string | null; endAt: string | null }) {
  const f = (d: string) =>
    new Date(d).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  if (test.startAt && test.endAt)
    return `${f(test.startAt)} → ${f(test.endAt)}`;
  if (test.startAt) return `From ${f(test.startAt)}`;
  if (test.endAt) return `Until ${f(test.endAt)}`;
  return null;
}

export default function StudentTestsPage() {
  const [tests, setTests] = useState<StudentTest[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    subject: "",
    targetClass: "",
    timeLimitMinutes: "30",
    passScore: "60",
    startAt: "",
    endAt: "",
  });
  const [selectedBranchIds, setSelectedBranchIds] = useState<Set<string>>(
    new Set(),
  );

  function toggleBranch(id: string) {
    setSelectedBranchIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [bulkNotice, setBulkNotice] = useState("");
  const [bulkForm, setBulkForm] = useState({
    changeStartAt: false,
    startAt: "",
    changeEndAt: false,
    endAt: "",
    changeTimeLimit: false,
    timeLimitMinutes: "",
  });

  async function load() {
    setLoading(true);
    const [data, b] = await Promise.all([
      fetch("/api/student-tests").then((r) => r.json()),
      fetch("/api/branches").then((r) => r.json()),
    ]);
    setTests(Array.isArray(data) ? data : []);
    setBranches(Array.isArray(b) ? b : []);
    setLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async loader; state is set after await
    load();
  }, []);

  async function createTest(e: React.FormEvent) {
    e.preventDefault();
    const timingError = testScheduleError(form.startAt, form.endAt);
    if (timingError) {
      setError(timingError);
      return;
    }
    setSaving(true);
    setError("");
    const res = await fetch("/api/student-tests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        timeLimitMinutes: parseInt(form.timeLimitMinutes),
        passScore: parseInt(form.passScore),
        branchIds: [...selectedBranchIds],
        startAt: toUtcDateTime(form.startAt),
        endAt: toUtcDateTime(form.endAt),
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error);
      return;
    }
    setShowAdd(false);
    setSelectedBranchIds(new Set());
    setForm({
      title: "",
      description: "",
      subject: "",
      targetClass: "",
      timeLimitMinutes: "30",
      passScore: "60",
      startAt: "",
      endAt: "",
    });
    load();
  }

  async function togglePublish(test: StudentTest) {
    await fetch(`/api/student-tests/${test.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !test.isPublished }),
    });
    load();
  }

  async function deleteTest(id: string) {
    if (
      !confirm(
        "Delete this test? All student attempts for this test will also be deleted.",
      )
    )
      return;
    await fetch(`/api/student-tests/${id}`, { method: "DELETE" });
    load();
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selected) => selected !== id)
        : [...current, id],
    );
  }

  async function applyBulkTiming() {
    setBulkError("");
    if (selectedIds.length === 0 || selectedIds.length > 500) {
      setBulkError("Select between 1 and 500 tests.");
      return;
    }
    if (
      !bulkForm.changeStartAt &&
      !bulkForm.changeEndAt &&
      !bulkForm.changeTimeLimit
    ) {
      setBulkError("Choose at least one time setting to update.");
      return;
    }
    const timingError = testScheduleError(
      bulkForm.changeStartAt ? bulkForm.startAt : "",
      bulkForm.changeEndAt ? bulkForm.endAt : "",
    );
    if (timingError) {
      setBulkError(timingError);
      return;
    }
    const limit = Number(bulkForm.timeLimitMinutes);
    if (
      bulkForm.changeTimeLimit &&
      (!Number.isInteger(limit) || limit < 5 || limit > 180)
    ) {
      setBulkError("Time limit must be between 5 and 180 minutes.");
      return;
    }

    const updates: Record<string, unknown> = { ids: selectedIds };
    if (bulkForm.changeStartAt)
      updates.startAt = toUtcDateTime(bulkForm.startAt);
    if (bulkForm.changeEndAt) updates.endAt = toUtcDateTime(bulkForm.endAt);
    if (bulkForm.changeTimeLimit) updates.timeLimitMinutes = limit;
    setBulkSaving(true);
    try {
      const response = await fetch("/api/student-tests/bulk-timing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Could not update test timing.");
      if (result.updated !== selectedIds.length)
        throw new Error(
          `Updated ${result.updated} of ${selectedIds.length} tests. Reload and check the list.`,
        );
      setBulkNotice(`Updated timing for ${result.updated} tests.`);
      setBulkMode(false);
      setSelectedIds([]);
      setBulkForm({
        changeStartAt: false,
        startAt: "",
        changeEndAt: false,
        endAt: "",
        changeTimeLimit: false,
        timeLimitMinutes: "",
      });
      await load();
    } catch (err) {
      setBulkError(
        err instanceof Error ? err.message : "Could not update test timing.",
      );
    } finally {
      setBulkSaving(false);
    }
  }

  const locationGroups = branches.reduce<Record<string, Branch[]>>((acc, b) => {
    acc[b.location] = [...(acc[b.location] ?? []), b];
    return acc;
  }, {});

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-midnight">Student Tests</h1>
          <p className="text-sm text-charcoal/60 mt-0.5">
            {tests.length} test sets
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setBulkMode((current) => !current);
              setSelectedIds([]);
              setBulkError("");
            }}
            className="flex items-center gap-2"
          >
            <CalendarClock size={15} />{" "}
            {bulkMode ? "Cancel bulk edit" : "Bulk edit timing"}
          </Button>
          <Button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2"
          >
            <Plus size={15} /> Create Test
          </Button>
        </div>
      </div>

      {bulkNotice && (
        <p
          role="status"
          className="text-sm text-forest bg-forest/10 px-4 py-3 rounded-xl mb-4"
        >
          {bulkNotice}
        </p>
      )}

      {bulkMode && (
        <section
          className="bg-white rounded-2xl border border-gray-100 p-5 mb-6"
          aria-label="Bulk edit test timing"
        >
          <h2 className="font-bold text-midnight">Bulk edit timing</h2>
          <p className="text-sm text-charcoal/60 mt-1">
            Select tests below, then choose only the settings you want to
            change. Other settings stay as they are.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-4 text-sm">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds(tests.map((test) => test.id))}
            >
              Select all
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setSelectedIds(
                  tests
                    .filter((test) => test.isPublished)
                    .map((test) => test.id),
                )
              }
            >
              Select published
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds([])}
            >
              Clear selection
            </Button>
            <span className="text-charcoal/60">
              {selectedIds.length} selected
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
                <input
                  type="checkbox"
                  checked={bulkForm.changeStartAt}
                  onChange={(e) =>
                    setBulkForm((form) => ({
                      ...form,
                      changeStartAt: e.target.checked,
                    }))
                  }
                />{" "}
                Change opening time
              </label>
              <input
                type="datetime-local"
                disabled={!bulkForm.changeStartAt}
                value={bulkForm.startAt}
                onChange={(e) =>
                  setBulkForm((form) => ({ ...form, startAt: e.target.value }))
                }
                aria-label="New opening time"
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm text-charcoal disabled:opacity-50"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
                <input
                  type="checkbox"
                  checked={bulkForm.changeEndAt}
                  onChange={(e) =>
                    setBulkForm((form) => ({
                      ...form,
                      changeEndAt: e.target.checked,
                    }))
                  }
                />{" "}
                Change closing time
              </label>
              <input
                type="datetime-local"
                disabled={!bulkForm.changeEndAt}
                value={bulkForm.endAt}
                onChange={(e) =>
                  setBulkForm((form) => ({ ...form, endAt: e.target.value }))
                }
                aria-label="New closing time"
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm text-charcoal disabled:opacity-50"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
                <input
                  type="checkbox"
                  checked={bulkForm.changeTimeLimit}
                  onChange={(e) =>
                    setBulkForm((form) => ({
                      ...form,
                      changeTimeLimit: e.target.checked,
                    }))
                  }
                />{" "}
                Change time limit
              </label>
              <input
                type="number"
                min="5"
                max="180"
                disabled={!bulkForm.changeTimeLimit}
                value={bulkForm.timeLimitMinutes}
                onChange={(e) =>
                  setBulkForm((form) => ({
                    ...form,
                    timeLimitMinutes: e.target.value,
                  }))
                }
                placeholder="Minutes"
                aria-label="New time limit in minutes"
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm text-charcoal disabled:opacity-50"
              />
            </div>
          </div>
          <p className="text-xs text-charcoal/50 mt-3">
            A checked opening or closing time left blank removes that boundary
            for the selected tests. Times use your device&apos;s local timezone.
          </p>
          {bulkError && (
            <p
              role="alert"
              className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg mt-4"
            >
              {bulkError}
            </p>
          )}
          <Button
            onClick={applyBulkTiming}
            loading={bulkSaving}
            disabled={selectedIds.length === 0}
            className="mt-4"
          >
            Apply to {selectedIds.length} tests
          </Button>
        </section>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-midnight mb-4">
              Create Test
            </h2>
            <form onSubmit={createTest} className="flex flex-col gap-3">
              <Input
                label="Test Title"
                value={form.title}
                onChange={(e) =>
                  setForm((f) => ({ ...f, title: e.target.value }))
                }
                required
              />
              <Input
                label="Description"
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Subject"
                  placeholder="e.g. Science"
                  value={form.subject}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, subject: e.target.value }))
                  }
                />
                <Input
                  label="Target Class"
                  placeholder="e.g. 10"
                  value={form.targetClass}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, targetClass: e.target.value }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-semibold text-charcoal">
                    Time Limit (min)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    required
                    value={form.timeLimitMinutes}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        timeLimitMinutes: e.target.value,
                      }))
                    }
                    className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-midnight"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-semibold text-charcoal">
                    Pass Score (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.passScore}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, passScore: e.target.value }))
                    }
                    className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-midnight"
                  />
                </div>
              </div>

              {/* Branch selector — pick none for all campuses, one, or several */}
              <div className="flex flex-col gap-1">
                <label className="text-sm font-semibold text-charcoal">
                  Visibility
                </label>
                <div className="border border-gray-200 rounded-lg max-h-40 overflow-y-auto p-2 flex flex-col gap-2">
                  {Object.entries(locationGroups).map(([loc, bs]) => (
                    <div key={loc}>
                      <p className="text-xs font-semibold text-charcoal/40 uppercase px-1 mb-1">
                        {loc}
                      </p>
                      {bs.map((b) => (
                        <label
                          key={b.id}
                          className="flex items-center gap-2 px-1 py-1 rounded hover:bg-gray-50 cursor-pointer text-sm text-charcoal"
                        >
                          <input
                            type="checkbox"
                            checked={selectedBranchIds.has(b.id)}
                            onChange={() => toggleBranch(b.id)}
                          />
                          {b.name}
                        </label>
                      ))}
                    </div>
                  ))}
                  {branches.length === 0 && (
                    <p className="text-xs text-charcoal/40 px-1 py-1">
                      No campuses yet.
                    </p>
                  )}
                </div>
                <p className="text-xs text-charcoal/40">
                  {selectedBranchIds.size === 0
                    ? "🌐 No campus selected — visible to every campus."
                    : `Visible to ${selectedBranchIds.size} selected campus${selectedBranchIds.size !== 1 ? "es" : ""} only.`}
                </p>
              </div>

              {/* Schedule window */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-semibold text-charcoal">
                    Opens at
                  </label>
                  <input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, startAt: e.target.value }))
                    }
                    className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-midnight"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-semibold text-charcoal">
                    Closes at
                  </label>
                  <input
                    type="datetime-local"
                    value={form.endAt}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, endAt: e.target.value }))
                    }
                    className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-midnight"
                  />
                </div>
              </div>
              <p className="text-xs text-charcoal/40 -mt-2">
                Leave both blank to keep the test live all the time. Students
                can only attempt it inside this window — you and educators can
                still see/edit it anytime.
              </p>

              {error && (
                <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}
              <div className="flex gap-3 mt-2">
                <Button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="flex-1 bg-gray-100 text-charcoal hover:bg-gray-200"
                >
                  Cancel
                </Button>
                <Button type="submit" loading={saving} className="flex-1">
                  Create
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-midnight border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {tests.map((test) => {
            const sched = scheduleStatus(test);
            const scheduleWindow = fmtWindow(test);
            return (
              <div
                key={test.id}
                className="bg-white rounded-2xl border border-gray-100 p-5 flex items-center gap-4"
              >
                {bulkMode && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(test.id)}
                    onChange={() => toggleSelected(test.id)}
                    aria-label={`Select ${test.title}`}
                    className="h-4 w-4 flex-shrink-0"
                  />
                )}
                <div className="w-12 h-12 rounded-xl bg-midnight/5 flex items-center justify-center flex-shrink-0">
                  <ClipboardList size={22} className="text-midnight" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-midnight">{test.title}</h3>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-semibold ${test.isPublished ? "bg-forest/10 text-forest" : "bg-amber-100 text-amber-700"}`}
                    >
                      {test.isPublished ? "Published" : "Draft"}
                    </span>
                    {sched && (
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-semibold ${sched.cls}`}
                      >
                        {sched.label}
                      </span>
                    )}
                    {/* Branch badge */}
                    {test.branches.length === 0 ? (
                      <span className="text-xs bg-forest/5 text-forest px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Globe size={10} /> All Branches
                      </span>
                    ) : test.branches.length === 1 ? (
                      <span className="text-xs bg-midnight/5 text-midnight px-2 py-0.5 rounded-full flex items-center gap-1">
                        <MapPin size={10} /> {test.branches[0].name}
                      </span>
                    ) : (
                      <span
                        className="text-xs bg-midnight/5 text-midnight px-2 py-0.5 rounded-full flex items-center gap-1"
                        title={test.branches.map((b) => b.name).join(", ")}
                      >
                        <MapPin size={10} /> {test.branches.length} campuses
                      </span>
                    )}
                    {test.targetClass && (
                      <span className="text-xs bg-midnight/5 text-midnight px-2 py-0.5 rounded-full">
                        Class {test.targetClass}
                      </span>
                    )}
                    {test.subject && (
                      <span className="text-xs bg-olive/10 text-olive px-2 py-0.5 rounded-full">
                        {test.subject}
                      </span>
                    )}
                  </div>
                  {test.description && (
                    <p className="text-sm text-charcoal/60 mt-0.5 truncate">
                      {test.description}
                    </p>
                  )}
                  <div className="flex items-center gap-4 mt-1.5 text-xs text-charcoal/50">
                    <span className="flex items-center gap-1">
                      <ClipboardList size={11} /> {test._count.questions}{" "}
                      questions
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={11} /> {test.timeLimitMinutes} min
                    </span>
                    <span className="flex items-center gap-1">
                      <Users size={11} /> {test._count.attempts} attempts
                    </span>
                    <span>Pass: {test.passScore}%</span>
                    {scheduleWindow && (
                      <span className="flex items-center gap-1">
                        <CalendarClock size={11} /> {scheduleWindow}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => togglePublish(test)}
                    className="p-2 rounded-lg hover:bg-gray-100 text-charcoal/40 hover:text-charcoal transition-colors"
                    title={test.isPublished ? "Unpublish" : "Publish"}
                  >
                    {test.isPublished ? (
                      <EyeOff size={16} />
                    ) : (
                      <Eye size={16} />
                    )}
                  </button>
                  <button
                    onClick={() => deleteTest(test.id)}
                    className="p-2 rounded-lg hover:bg-red-50 text-charcoal/40 hover:text-red-600 transition-colors"
                    title="Delete test"
                  >
                    <Trash2 size={16} />
                  </button>
                  <Link href={`/admin/student-tests/${test.id}`}>
                    <button className="flex items-center gap-1.5 px-3 py-2 bg-midnight text-white text-xs font-semibold rounded-xl hover:bg-midnight/80 transition-colors">
                      Edit <ChevronRight size={14} />
                    </button>
                  </Link>
                </div>
              </div>
            );
          })}
          {tests.length === 0 && (
            <div className="text-center py-16 text-charcoal/40">
              <ClipboardList size={40} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">No tests created yet.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
