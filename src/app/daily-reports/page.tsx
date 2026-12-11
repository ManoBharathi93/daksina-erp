"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Camera, Plus, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeading } from "@/components/workspace/WorkspaceUI";
import { istToday } from "@/services/dashboard-period";

type Item = { name: string; quantity: number; unit: string; location: string; sourceTaskId?: string; hasCompletionPhoto?: boolean };
type Usage = { name: string; quantity: number; unit: string };
type Report = {
  id: string;
  projectId: string;
  reportDate: string;
  status: string;
  workItems: Item[];
  manpower: { name: string; quantity: number }[];
  equipment: Usage[];
  materials: Usage[];
  dieselLitres: string;
  delays: string;
  safetyNotes: string;
  nextWork: string;
  photos: { stage: string }[];
  projectName: string;
  projectCode: string;
  siteLocation: string;
  author: string;
  canEdit: boolean;
};
type Project = { id: string; name: string; code: string; site: string };
type Form = {
  projectId: string;
  reportDate: string;
  status: "draft" | "submitted";
  workItems: Item[];
  manpower: { name: string; quantity: number }[];
  equipment: Usage[];
  materials: Usage[];
  dieselLitres: number;
  delays: string;
  safetyNotes: string;
  nextWork: string;
};
const blank = (): Form => ({
  projectId: "",
  reportDate: istToday(),
  status: "draft",
  workItems: [{ name: "", quantity: 0, unit: "MT", location: "" }],
  manpower: [],
  equipment: [],
  materials: [],
  dieselLitres: 0,
  delays: "",
  safetyNotes: "",
  nextWork: "",
});
const n = (value: string) => Number(value) || 0;

export default function DailyReportsPage() {
  const [reports, setReports] = useState<Report[]>([]),
    [projects, setProjects] = useState<Project[]>([]);
  const [role, setRole] = useState(""),
    [access, setAccess] = useState({ read: false, create: false, update: false }),
    [totalProjectCount, setTotalProjectCount] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [form, setForm] = useState<Form>(blank),
    [editing, setEditing] = useState<string | null>(null),
    [mode, setMode] = useState<"list" | "form">("list"),
    [step, setStep] = useState(0);
  const [photoStages, setPhotoStages] = useState<string[]>([]);
  const [taskMessage, setTaskMessage] = useState('');
  const [correctionReason, setCorrectionReason] = useState("");
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState<string | null>(null);
  async function load() {
    setBusy(true);
    setError("");
    setReports([]);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const response = await fetch("/api/daily-reports?" + qs.toString());
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Could not load reports.");
      setReports(data.reports);
      setProjects(data.availableProjects);
      setRole(data.role);
      setAccess(data.access);
      setTotalProjectCount(data.totalProjectCount ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load reports.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, [from, to]);
  function edit(report: Report) {
    setForm({
      projectId: report.projectId,
      reportDate: report.reportDate,
      status: report.status as "draft" | "submitted",
      workItems: report.workItems,
      manpower: report.manpower,
      equipment: report.equipment,
      materials: report.materials,
      dieselLitres: n(report.dieselLitres),
      delays: report.delays,
      safetyNotes: report.safetyNotes,
      nextWork: report.nextWork,
    });
    setEditing(report.id);
    setCorrectionReason("");
    setPhotoStages(report.photos.map((photo) => photo.stage));
    setMode("form");
    setStep(0);
    setError("");
  }
  function newReport() {
    setForm(blank());
    setEditing(null);
    setCorrectionReason("");
    setPhotoStages([]);
    setMode("form");
    setStep(0);
    setError("");
  }
  function patch<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  async function importCompletedTasks() {
    setTaskMessage('');
    if (!form.projectId || !form.reportDate) { setTaskMessage('Choose a project and date first.'); return; }
    const query = new URLSearchParams({ projectId: form.projectId, date: form.reportDate, status: 'done' });
    const response = await fetch(`/api/project-tasks?${query}`);
    const data = await response.json();
    if (!response.ok) { setTaskMessage(data.error || 'Could not load completed tasks.'); return; }
    const completed = (data.tasks as { id: string; title: string; employeeName: string; hasPhoto: boolean }[]);
    if (!completed.length) { setTaskMessage('No completed tasks are recorded for this project and date.'); return; }
    const existing = form.workItems.filter(item => item.name.trim());
    const importedIds = new Set(existing.map(item => item.sourceTaskId));
    const items = completed.filter(task => !importedIds.has(task.id)).map(task => ({ name: task.title, quantity: 1, unit: 'task', location: task.employeeName.slice(0, 120), sourceTaskId: task.id, hasCompletionPhoto: task.hasPhoto }));
    if (!items.length) { setTaskMessage('All completed tasks for this project and date are already in this report.'); return; }
    if (existing.length + items.length > 30) { setTaskMessage('This report allows 30 work items. Remove some before importing.'); return; }
    patch('workItems', [...existing, ...items]);
    setTaskMessage(`${items.length} completed task${items.length === 1 ? '' : 's'} added. Review the work items before submitting.`);
  }
  function changeList<
    K extends "workItems" | "manpower" | "equipment" | "materials",
  >(key: K, index: number, value: Form[K][number]) {
    setForm((current) => ({
      ...current,
      [key]: current[key].map((entry, i) =>
        i === index ? value : entry,
      ) as Form[K],
    }));
  }
  async function save(status: "draft" | "submitted") {
    setBusy(true);
    setError("");
    try {
      if (!form.projectId) throw new Error("Choose a project.");
      if (editing && form.status === "submitted" && correctionReason.trim().length < 5) throw new Error("Enter a reason for correcting this submitted report.");
      const payload = {
        ...form,
        status,
        reason: correctionReason.trim(),
        workItems: form.workItems.filter(
          (item) => item.name.trim() && item.quantity > 0,
        ),
        manpower: form.manpower.filter(
          (item) => item.name.trim() && item.quantity > 0,
        ),
        equipment: form.equipment.filter(
          (item) => item.name.trim() && item.quantity > 0,
        ),
        materials: form.materials.filter(
          (item) => item.name.trim() && item.quantity > 0,
        ),
      };
      const response = await fetch(
        editing ? `/api/daily-reports/${editing}` : "/api/daily-reports",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save report.");
      setEditing(data.report.id);
      if (status === "submitted") {
        setMode("list");
        await load();
      } else await load();
      return data.report.id as string;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save report.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function upload(stage: string, file: File | null) {
    if (!file) return;
    const id = editing || (await save("draft"));
    if (!id) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.set("stage", stage);
      body.set("photo", file);
      if (form.status === "submitted") body.set("reason", correctionReason.trim());
      const response = await fetch(`/api/daily-reports/${id}/photos`, {
        method: "POST",
        body,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add photo.");
      setPhotoStages(
        data.photos.map((photo: { stage: string }) => photo.stage),
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add photo.");
    } finally {
      setBusy(false);
    }
  }
  const shown = reports.filter((report) =>
    (
      report.projectName +
      " " +
      report.projectCode +
      " " +
      report.siteLocation +
      " " +
      report.author
    )
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeading
          eyebrow="Projects & sites"
          title="Daily progress reports"
          description="Record completed work, people, materials and site conditions. Each project has one report per day."
          actions={
            <>
              {mode === "form" ? (
                <button
                  className="workspace-button"
                  onClick={() => {
                    setMode("list");
                    void load();
                  }}
                >
                  <ArrowLeft size={15} />
                  All reports
                </button>
              ) : (
                <>
                  <button
                    className="workspace-button"
                    onClick={() => void load()}
                    disabled={busy}
                  >
                    <RefreshCw size={15} />
                    Refresh
                  </button>
                  {access.create && <button
                    className="workspace-button primary"
                    onClick={newReport}
                    disabled={projects.length === 0 || busy}
                    title={projects.length === 0 ? "A project must be available before filing a report" : undefined}
                  >
                    <Plus size={15} />
                    File report
                  </button>}
                </>
              )}
            </>
          }
        />
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </div>
        )}
        {mode === "form" && photoStages.length > 0 && (
          <p className="text-xs text-emerald-800">
            {photoStages.length} private site photo
            {photoStages.length === 1 ? "" : "s"} attached to this draft.
          </p>
        )}
        {mode === "list" ? (
          <>
            {access.create && projects.length === 0 && !busy && !error && role && <div role="status" className="workspace-panel border-amber-200 bg-amber-50 p-5 text-sm"><h2 className="font-semibold text-amber-950">No project available for your daily report</h2>{totalProjectCount === 0 ? <p className="mt-2 text-amber-900">No projects have been created in this portal yet. An administrator needs to add a customer and project first. After that, supervisors can file a report for that project.</p> : <p className="mt-2 text-amber-900">Projects exist, but none are assigned to your project manager account. Ask an administrator to check the project manager assignment.</p>}{role === "owner_admin" && <Link href="/projects" className="workspace-button mt-3">Set up a project</Link>}</div>}
            <div className="workspace-panel p-4">
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs font-semibold">
                  From
                  <input
                    type="date"
                    className="mt-1 block rounded-lg border p-2"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label className="text-xs font-semibold">
                  To
                  <input
                    type="date"
                    className="mt-1 block rounded-lg border p-2"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
                <label className="min-w-48 flex-1 text-xs font-semibold">
                  Find a project or author
                  <input
                    className="mt-1 block w-full rounded-lg border p-2"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search reports"
                  />
                </label>
              </div>
            </div>
            <section className="workspace-panel">
              <div className="workspace-panel-heading">
                <div>
                  <h2>Reports</h2>
                  <p>
                    {shown.length} visible report{shown.length === 1 ? "" : "s"}{" "}
                    · {role === "owner_admin" ? "administrators can correct submitted reports with a reason" : "one report per project and date"}
                  </p>
                </div>
              </div>
              <div className="divide-y divide-stone-200">
                {shown.map((report) => (
                  <div key={report.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">
                          {report.projectName}{" "}
                          <span className="text-zinc-500">
                            · {report.projectCode}
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          {report.siteLocation} · {report.reportDate} ·{" "}
                          {report.author}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={
                            "workspace-badge " +
                            (report.status === "submitted" ? "good" : "warn")
                          }
                        >
                          {report.status}
                        </span>
                        {access.update && report.canEdit && (
                          <button
                            className="workspace-button"
                            onClick={() => edit(report)}
                          >
                            {report.status === "draft" ? "Continue draft" : "Edit report"}
                          </button>
                        )}
                        <button
                          className="workspace-button"
                          onClick={() =>
                            setSelected(
                              selected === report.id ? null : report.id,
                            )
                          }
                        >
                          {selected === report.id ? "Hide" : "View"}
                        </button>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-zinc-700">
                      {report.workItems.length
                        ? report.workItems
                            .map(
                              (item) =>
                                `${item.name} ${item.quantity} ${item.unit}`,
                            )
                            .join(" · ")
                        : "No work items recorded yet."}
                    </p>
                    {report.workItems.some(item => item.sourceTaskId && item.hasCompletionPhoto) && <div className="mt-2 flex flex-wrap gap-2">{report.workItems.filter(item => item.sourceTaskId && item.hasCompletionPhoto).map((item, index) => <a key={`${item.sourceTaskId}-${index}`} className="text-xs font-semibold text-red-700 underline" href={`/api/project-tasks/${item.sourceTaskId}/photo`} target="_blank" rel="noreferrer">{item.location || item.name} · completion photo ↗</a>)}</div>}
                    {selected === report.id && (
                      <div className="mt-4 grid gap-4 rounded-xl bg-stone-50 p-4 text-sm md:grid-cols-2">
                        <div>
                          <strong>Manpower</strong>
                          <p>
                            {report.manpower
                              .map((x) => `${x.name}: ${x.quantity}`)
                              .join(" · ") || "Not recorded"}
                          </p>
                          <strong className="mt-3 block">Equipment</strong>
                          <p>
                            {report.equipment
                              .map((x) => `${x.name}: ${x.quantity} ${x.unit}`)
                              .join(" · ") || "Not recorded"}
                          </p>
                          <strong className="mt-3 block">Materials</strong>
                          <p>
                            {report.materials
                              .map((x) => `${x.name}: ${x.quantity} ${x.unit}`)
                              .join(" · ") || "Not recorded"}
                          </p>
                        </div>
                        <div>
                          <p>
                            <strong>Diesel:</strong> {report.dieselLitres} L
                          </p>
                          <p>
                            <strong>Delays:</strong>{" "}
                            {report.delays || "None recorded"}
                          </p>
                          <p>
                            <strong>Safety:</strong>{" "}
                            {report.safetyNotes || "Not recorded"}
                          </p>
                          <p>
                            <strong>Next work:</strong>{" "}
                            {report.nextWork || "Not recorded"}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {report.photos.map((photo) => (
                              <a
                                key={photo.stage}
                                className="workspace-button"
                                href={`/api/daily-reports/${report.id}/photos?stage=${photo.stage}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {photo.stage} photo ↗
                              </a>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {!shown.length && projects.length > 0 && (
                  <p className="workspace-empty">
                    No reports match this view. Choose a project and file the
                    first report.
                  </p>
                )}
              </div>
            </section>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" aria-label="Report steps">
              {[
                "Work completed",
                "People, equipment & material",
                "Delays, safety & photos",
              ].map((name, i) => (
                <button
                  key={name}
                  className={
                    "rounded-lg border px-4 py-3 text-left text-xs font-semibold " +
                    (step === i
                      ? "border-red-600 bg-red-50 text-red-800"
                      : "border-stone-200 bg-white")
                  }
                  onClick={() => setStep(i)}
                >
                  Step {i + 1}
                  <span className="block text-sm">{name}</span>
                </button>
              ))}
            </div>
            <div className="workspace-panel p-5 md:p-7">
              {step === 0 && (
                <div className="space-y-5">
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="text-sm font-semibold">
                      Project / site *
                      <select
                        disabled={!!editing}
                        className="mt-2 block w-full rounded-lg border p-3"
                        value={form.projectId}
                        onChange={(e) => patch("projectId", e.target.value)}
                      >
                        <option value="">Choose a project</option>
                        {projects.map((project) => (
                          <option key={project.id} value={project.id}>
                            {project.code} · {project.name} · {project.site}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Report date *
                      <input
                        disabled={!!editing}
                        type="date"
                        max={istToday()}
                        className="mt-2 block w-full rounded-lg border p-3"
                        value={form.reportDate}
                        onChange={(e) => patch("reportDate", e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Work completed</h2><button type="button" className="workspace-button" onClick={() => void importCompletedTasks()}>Import completed employee tasks</button></div>
                  {taskMessage && <p role="status" className="text-sm text-zinc-700">{taskMessage}</p>}
                  {form.workItems.map((item, i) => (
                    <div
                      key={i}
                      className="grid gap-2 rounded-xl border p-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto]"
                    >
                      <input
                        aria-label="Work item"
                        placeholder="e.g. Structural erection"
                        className="rounded-lg border p-2"
                        value={item.name}
                        onChange={(e) =>
                          changeList("workItems", i, {
                            ...item,
                            name: e.target.value,
                          })
                        }
                      />
                      <input
                        aria-label="Quantity"
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Quantity"
                        className="rounded-lg border p-2"
                        value={item.quantity || ""}
                        onChange={(e) =>
                          changeList("workItems", i, {
                            ...item,
                            quantity: n(e.target.value),
                          })
                        }
                      />
                      <select
                        aria-label="Unit"
                        className="rounded-lg border p-2"
                        value={item.unit}
                        onChange={(e) =>
                          changeList("workItems", i, {
                            ...item,
                            unit: e.target.value,
                          })
                        }
                      >
                        {["MT", "kg", "m", "m²", "points", "nos", "hours"].map(
                          (unit) => (
                            <option key={unit}>{unit}</option>
                          ),
                        )}
                      </select>
                      <input
                        aria-label="Work location"
                        placeholder="Location / area"
                        className="rounded-lg border p-2"
                        value={item.location}
                        onChange={(e) =>
                          changeList("workItems", i, {
                            ...item,
                            location: e.target.value,
                          })
                        }
                      />
                      <button
                        aria-label="Remove item"
                        className="workspace-button"
                        onClick={() =>
                          patch(
                            "workItems",
                            form.workItems.filter((_, j) => j !== i),
                          )
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    className="workspace-button"
                    onClick={() =>
                      patch("workItems", [
                        ...form.workItems,
                        { name: "", quantity: 0, unit: "MT", location: "" },
                      ])
                    }
                  >
                    <Plus size={14} />
                    Add work item
                  </button>
                </div>
              )}
              {step === 1 && (
                <div className="space-y-6">
                  {(["manpower", "equipment", "materials"] as const).map(
                    (key) => (
                      <section key={key}>
                        <h2 className="mb-3 text-sm font-semibold capitalize">
                          {key}
                        </h2>
                        {form[key].map((item, i) => (
                          <div key={i} className="mb-2 flex flex-wrap gap-2">
                            <input
                              aria-label={key + " name"}
                              placeholder={
                                key === "manpower" ? "Trade / role" : "Name"
                              }
                              className="min-w-48 flex-1 rounded-lg border p-2"
                              value={item.name}
                              onChange={(e) =>
                                changeList(key, i, {
                                  ...item,
                                  name: e.target.value,
                                })
                              }
                            />
                            <input
                              aria-label={key + " quantity"}
                              type="number"
                              min="0"
                              step={key === "manpower" ? "1" : "any"}
                              className="w-28 rounded-lg border p-2"
                              placeholder="Quantity"
                              value={item.quantity || ""}
                              onChange={(e) =>
                                changeList(key, i, {
                                  ...item,
                                  quantity: n(e.target.value),
                                })
                              }
                            />
                            {key !== "manpower" && (
                              <input
                                aria-label={key + " unit"}
                                className="w-24 rounded-lg border p-2"
                                placeholder="Unit"
                                value={(item as Usage).unit}
                                onChange={(e) =>
                                  changeList(key, i, {
                                    ...item,
                                    unit: e.target.value,
                                  })
                                }
                              />
                            )}
                            <button
                              aria-label={"Remove " + key + " item"}
                              className="workspace-button"
                              onClick={() =>
                                patch(
                                  key,
                                  form[key].filter(
                                    (_, j) => j !== i,
                                  ) as Form[typeof key],
                                )
                              }
                            >
                              ×
                            </button>
                          </div>
                        ))}
                        <button
                          className="workspace-button"
                          onClick={() =>
                            patch(key, [
                              ...form[key],
                              key === "manpower"
                                ? { name: "", quantity: 0 }
                                : {
                                    name: "",
                                    quantity: 0,
                                    unit: key === "equipment" ? "hours" : "kg",
                                  },
                            ] as Form[typeof key])
                          }
                        >
                          <Plus size={14} />
                          Add{" "}
                          {key === "manpower"
                            ? "trade"
                            : key === "equipment"
                              ? "equipment"
                              : "material"}
                        </button>
                      </section>
                    ),
                  )}
                  <label className="block text-sm font-semibold">
                    Diesel used (litres)
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="mt-2 block w-48 rounded-lg border p-3"
                      value={form.dieselLitres || ""}
                      onChange={(e) => patch("dieselLitres", n(e.target.value))}
                    />
                  </label>
                </div>
              )}
              {step === 2 && (
                <div className="space-y-5">
                  {editing && form.status === "submitted" && <label className="block text-sm font-semibold">Reason for correction *<textarea required minLength={5} maxLength={500} value={correctionReason} onChange={e => setCorrectionReason(e.target.value)} className="mt-2 block min-h-20 w-full rounded-lg border p-3 font-normal" placeholder="Explain what changed for the audit history" /></label>}
                  {(["delays", "safetyNotes", "nextWork"] as const).map(
                    (key) => (
                      <label key={key} className="block text-sm font-semibold">
                        {
                          {
                            delays: "Problems and delays",
                            safetyNotes: "Safety notes",
                            nextWork: "Tomorrow’s planned work",
                          }[key]
                        }
                        <textarea
                          className="mt-2 block min-h-20 w-full rounded-lg border p-3 font-normal"
                          value={form[key]}
                          onChange={(e) => patch(key, e.target.value)}
                        />
                      </label>
                    ),
                  )}
                  <div>
                    <h2 className="text-sm font-semibold">Site photos</h2>
                    <p className="mt-1 text-xs text-zinc-500">
                      Optional private photos, linked to this project and date.
                      {form.status === "submitted" ? "A correction reason is required when replacing a photo." : "Saving a photo creates a draft first."}
                    </p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {["before", "during", "completed"].map((stage) => (
                        <label
                          key={stage}
                          className="cursor-pointer rounded-xl border bg-stone-50 p-4 text-sm font-semibold capitalize"
                        >
                          {stage}
                          <span className="mt-2 flex items-center gap-2 text-xs text-red-700">
                            <Camera size={15} />
                            Choose photo
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(e) =>
                              void upload(stage, e.target.files?.[0] || null)
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <button
                className="workspace-button"
                disabled={step === 0}
                onClick={() => setStep(step - 1)}
              >
                <ArrowLeft size={14} />
                Back
              </button>
              <div className="flex gap-2">
                {form.status !== "submitted" && <button
                  className="workspace-button"
                  disabled={busy}
                  onClick={() => void save("draft")}
                >
                  Save draft
                </button>}
                {step < 2 ? (
                  <button
                    className="workspace-button primary"
                    onClick={() => setStep(step + 1)}
                  >
                    Next
                    <ArrowRight size={14} />
                  </button>
                ) : (
                  <button
                    className="workspace-button primary"
                    disabled={busy}
                    onClick={() => void save("submitted")}
                  >
                    {form.status === "submitted" ? "Save corrections" : "Submit report"}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        {role === "owner_admin" && mode === "list" && (
          <p className="text-xs text-zinc-500">
            Review, add and correct costs across projects in{" "}
            <Link href="/expenses" className="underline">Daily expenses</Link>.
          </p>
        )}
      </div>
    </AppShell>
  );
}
