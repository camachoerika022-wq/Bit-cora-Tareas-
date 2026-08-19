import { useState, useEffect, useMemo } from "react";
import { Plus, Trash2, Clock, CheckCircle2, Circle, PlayCircle, Filter, Video, MessageSquare, Mail, FileText, AlertTriangle, Sparkles, Check } from "lucide-react";
import { supabase } from "./supabaseClient";

const PRIORITIES = [
  { id: "alta", label: "Alta", dot: "bg-red-500", chip: "bg-red-50 text-red-700 border-red-200", ring: "ring-red-200" },
  { id: "media", label: "Media", dot: "bg-amber-500", chip: "bg-amber-50 text-amber-700 border-amber-200", ring: "ring-amber-200" },
  { id: "baja", label: "Baja", dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 border-emerald-200", ring: "ring-emerald-200" },
];

const STATUSES = [
  { id: "pendiente", label: "Pendiente", icon: Circle, chip: "bg-slate-100 text-slate-600" },
  { id: "en_progreso", label: "En progreso", icon: PlayCircle, chip: "bg-blue-50 text-blue-700" },
  { id: "completada", label: "Completada", icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-700" },
];

const ORIGINS = [
  { id: "reunion", label: "Reunión", icon: Video },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "correo", label: "Correo", icon: Mail },
  { id: "otro", label: "Otro", icon: FileText },
];

const priorityMeta = (id) => PRIORITIES.find((p) => p.id === id) || PRIORITIES[1];
const statusMeta = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0];
const originMeta = (id) => ORIGINS.find((o) => o.id === id) || ORIGINS[3];
const uid = () => Math.random().toString(36).slice(2, 10);

const emptyForm = { title: "", description: "", priority: "media", origin: "reunion", dueDate: "", assignedBy: "" };

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [filterPriority, setFilterPriority] = useState("todas");
  const [filterStatus, setFilterStatus] = useState("todas");
  const [error, setError] = useState("");

  const [showImport, setShowImport] = useState(false);
  const [transcriptText, setTranscriptText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [candidates, setCandidates] = useState(null);

  // Cargar tareas iniciales + suscribirse a cambios en tiempo real
  useEffect(() => {
    let channel;
    (async () => {
      const { data, error: fetchErr } = await supabase
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });

      if (fetchErr) {
        setLoadError("No se pudieron cargar las tareas. Revisa la conexión con Supabase.");
      } else {
        setTasks(data || []);
      }
      setLoaded(true);

      channel = supabase
        .channel("tasks-realtime")
        .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => {
          refetch();
        })
        .subscribe();
    })();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refetch = async () => {
    const { data } = await supabase.from("tasks").select("*").order("created_at", { ascending: false });
    if (data) setTasks(data);
  };

  const addTask = async () => {
    if (!form.title.trim()) {
      setError("Escribe un título para la tarea.");
      return;
    }
    setError("");
    const { error: insertErr } = await supabase.from("tasks").insert({
      title: form.title.trim(),
      description: form.description.trim(),
      priority: form.priority,
      origin: form.origin,
      due_date: form.dueDate || null,
      assigned_by: form.assignedBy.trim(),
      status: "pendiente",
    });
    if (insertErr) {
      setError("No se pudo guardar la tarea.");
      return;
    }
    setForm(emptyForm);
    setShowForm(false);
    refetch();
  };

  const cycleStatus = async (task) => {
    const order = ["pendiente", "en_progreso", "completada"];
    const idx = order.indexOf(task.status);
    const nextStatus = order[(idx + 1) % order.length];
    await supabase.from("tasks").update({ status: nextStatus }).eq("id", task.id);
    refetch();
  };

  const removeTask = async (id) => {
    await supabase.from("tasks").delete().eq("id", id);
    refetch();
  };

  const extractFromTranscript = async () => {
    if (!transcriptText.trim()) {
      setImportError("Pega el texto de la transcripción primero.");
      return;
    }
    setImportError("");
    setImporting(true);
    setCandidates(null);
    try {
      const res = await fetch("/api/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcriptText }),
      });
      const data = await res.json();
      const parsed = data.tasks || [];

      if (!Array.isArray(parsed) || parsed.length === 0) {
        setImportError("No se detectaron tareas claras en ese texto.");
        setImporting(false);
        return;
      }

      setCandidates(
        parsed.map((t) => ({
          id: uid(),
          title: t.titulo || "",
          description: t.descripcion || "",
          priority: ["alta", "media", "baja"].includes(t.prioridad) ? t.prioridad : "media",
          assignedBy: t.asignado_por || "",
          dueDate: t.fecha_limite || "",
          selected: true,
        }))
      );
    } catch (e) {
      setImportError("No se pudo procesar la transcripción. Intenta de nuevo.");
    } finally {
      setImporting(false);
    }
  };

  const toggleCandidate = (id) => {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)));
  };

  const confirmImport = async () => {
    const chosen = candidates.filter((c) => c.selected && c.title.trim());
    const rows = chosen.map((c) => ({
      title: c.title.trim(),
      description: c.description.trim(),
      priority: c.priority,
      origin: "reunion",
      due_date: c.dueDate || null,
      assigned_by: c.assignedBy.trim(),
      status: "pendiente",
    }));
    if (rows.length > 0) await supabase.from("tasks").insert(rows);
    setCandidates(null);
    setTranscriptText("");
    setShowImport(false);
    refetch();
  };

  const filtered = useMemo(() => {
    return tasks
      .filter((t) => filterPriority === "todas" || t.priority === filterPriority)
      .filter((t) => filterStatus === "todas" || t.status === filterStatus)
      .sort((a, b) => {
        const order = { alta: 0, media: 1, baja: 2 };
        if (order[a.priority] !== order[b.priority]) return order[a.priority] - order[b.priority];
        return new Date(b.created_at) - new Date(a.created_at);
      });
  }, [tasks, filterPriority, filterStatus]);

  const counts = useMemo(() => {
    const pendientes = tasks.filter((t) => t.status !== "completada").length;
    const vencidas = tasks.filter((t) => {
      if (!t.due_date || t.status === "completada") return false;
      return new Date(t.due_date) < new Date(new Date().toDateString());
    }).length;
    const altas = tasks.filter((t) => t.priority === "alta" && t.status !== "completada").length;
    return { pendientes, vencidas, altas };
  }, [tasks]);

  const isOverdue = (t) => t.due_date && t.status !== "completada" && new Date(t.due_date) < new Date(new Date().toDateString());

  if (!loaded) {
    return <div className="max-w-3xl mx-auto p-8 text-slate-400 text-sm">Cargando bitácora…</div>;
  }

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 bg-slate-50 min-h-screen">
      <header className="mb-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl font-semibold text-slate-800 tracking-tight">Bitácora de tareas</h1>
            <p className="text-sm text-slate-500 mt-0.5">Seguimiento compartido de lo que asigna tu jefe</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => { setShowImport((s) => !s); setShowForm(false); }}
              className="flex items-center gap-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-sm font-medium px-3 py-2 rounded-lg transition-colors"
            >
              <Sparkles size={16} /> Importar de reunión
            </button>
            <button
              onClick={() => { setShowForm((s) => !s); setShowImport(false); }}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium px-3.5 py-2 rounded-lg transition-colors"
            >
              <Plus size={16} /> Nueva tarea
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <p className="text-xs text-slate-400">Pendientes</p>
            <p className="text-lg font-semibold text-slate-800">{counts.pendientes}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <p className="text-xs text-slate-400">Prioridad alta</p>
            <p className="text-lg font-semibold text-red-600">{counts.altas}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <p className="text-xs text-slate-400">Vencidas</p>
            <p className="text-lg font-semibold text-amber-600">{counts.vencidas}</p>
          </div>
        </div>
        {loadError && <p className="text-xs text-red-500 mt-2">{loadError}</p>}
      </header>

      {showImport && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6">
          {!candidates ? (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                  <Sparkles size={15} className="text-slate-400" /> Pegar transcripción de la reunión
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Copia el texto del documento que Meet compartió y pégalo aquí.
                </p>
              </div>
              <textarea
                value={transcriptText}
                onChange={(e) => setTranscriptText(e.target.value)}
                placeholder="Pega aquí el texto completo de la transcripción…"
                rows={8}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-300 resize-y"
              />
              {importError && <p className="text-xs text-amber-600">{importError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => { setShowImport(false); setTranscriptText(""); setImportError(""); }}
                  className="text-sm text-slate-500 px-3 py-1.5 rounded-lg hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  onClick={extractFromTranscript}
                  disabled={importing}
                  className="flex items-center gap-1.5 text-sm bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white px-3.5 py-1.5 rounded-lg font-medium"
                >
                  <Sparkles size={14} /> {importing ? "Analizando…" : "Extraer tareas"}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-700">
                {candidates.length} tarea{candidates.length !== 1 ? "s" : ""} detectada{candidates.length !== 1 ? "s" : ""} — revisa y confirma
              </p>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {candidates.map((c) => {
                  const pr = priorityMeta(c.priority);
                  return (
                    <div key={c.id} className={`border rounded-lg p-3 flex items-start gap-2.5 ${c.selected ? "border-slate-200" : "border-slate-100 opacity-50"}`}>
                      <button onClick={() => toggleCandidate(c.id)} className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${c.selected ? "bg-slate-800 border-slate-800" : "border-slate-300"}`}>
                        {c.selected && <Check size={11} className="text-white" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-slate-800">{c.title}</p>
                          <span className={`text-[11px] px-1.5 py-0.5 rounded-full border ${pr.chip}`}>{pr.label}</span>
                        </div>
                        {c.description && <p className="text-xs text-slate-500 mt-0.5">{c.description}</p>}
                        <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
                          {c.assignedBy && <span>De: {c.assignedBy}</span>}
                          {c.dueDate && <span>Límite: {c.dueDate}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => { setCandidates(null); setShowImport(false); setTranscriptText(""); }}
                  className="text-sm text-slate-500 px-3 py-1.5 rounded-lg hover:bg-slate-100"
                >
                  Descartar
                </button>
                <button
                  onClick={confirmImport}
                  className="flex items-center gap-1.5 text-sm bg-slate-800 hover:bg-slate-900 text-white px-3.5 py-1.5 rounded-lg font-medium"
                >
                  <Check size={14} /> Guardar seleccionadas
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Título de la tarea</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ej. Enviar propuesta de presupuesto Q3"
                className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-300"
              />
              {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Detalle (opcional)</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={2}
                className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-300 resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-500">Prioridad</label>
                <div className="flex gap-1.5 mt-1">
                  {PRIORITIES.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setForm({ ...form, priority: p.id })}
                      className={`flex-1 text-xs font-medium py-1.5 rounded-lg border transition-colors ${form.priority === p.id ? p.chip + " ring-1 " + p.ring : "border-slate-200 text-slate-400"}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Fecha límite</label>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-300"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-500">Origen</label>
                <select
                  value={form.origin}
                  onChange={(e) => setForm({ ...form, origin: e.target.value })}
                  className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-300"
                >
                  {ORIGINS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Asignada por</label>
                <input
                  value={form.assignedBy}
                  onChange={(e) => setForm({ ...form, assignedBy: e.target.value })}
                  placeholder="Ej. Carlos (jefe directo)"
                  className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-300"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => { setShowForm(false); setForm(emptyForm); setError(""); }} className="text-sm text-slate-500 px-3 py-1.5 rounded-lg hover:bg-slate-100">
                Cancelar
              </button>
              <button onClick={addTask} className="text-sm bg-slate-800 hover:bg-slate-900 text-white px-3.5 py-1.5 rounded-lg font-medium">
                Guardar tarea
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 mb-3 text-xs">
        <Filter size={14} className="text-slate-400" />
        <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-600">
          <option value="todas">Toda prioridad</option>
          {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-600">
          <option value="todas">Todo estado</option>
          {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <span className="text-slate-400 ml-auto">{filtered.length} tarea{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 && (
          <div className="text-center py-14 text-slate-400 text-sm bg-white border border-dashed border-slate-200 rounded-xl">
            No hay tareas todavía. Agrega la primera con "Nueva tarea".
          </div>
        )}
        {filtered.map((t) => {
          const pr = priorityMeta(t.priority);
          const st = statusMeta(t.status);
          const og = originMeta(t.origin);
          const StatusIcon = st.icon;
          const OriginIcon = og.icon;
          const overdue = isOverdue(t);
          return (
            <div key={t.id} className={`bg-white border rounded-xl p-3.5 ${t.status === "completada" ? "border-slate-100 opacity-60" : "border-slate-200"}`}>
              <div className="flex items-start gap-3">
                <button onClick={() => cycleStatus(t)} className="mt-0.5 shrink-0 text-slate-400 hover:text-slate-700">
                  <StatusIcon size={20} />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`text-sm font-medium text-slate-800 ${t.status === "completada" ? "line-through" : ""}`}>{t.title}</p>
                    <span className={`text-[11px] px-1.5 py-0.5 rounded-full border flex items-center gap-1 ${pr.chip}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${pr.dot}`} /> {pr.label}
                    </span>
                    <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${st.chip}`}>{st.label}</span>
                  </div>
                  {t.description && <p className="text-xs text-slate-500 mt-1">{t.description}</p>}
                  <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1"><OriginIcon size={12} /> {og.label}</span>
                    {t.assigned_by && <span>De: {t.assigned_by}</span>}
                    {t.due_date && (
                      <span className={`flex items-center gap-1 ${overdue ? "text-red-500 font-medium" : ""}`}>
                        {overdue ? <AlertTriangle size={12} /> : <Clock size={12} />}
                        {new Date(t.due_date + "T00:00:00").toLocaleDateString("es-CO", { day: "2-digit", month: "short" })}
                      </span>
                    )}
                  </div>
                </div>
                <button onClick={() => removeTask(t.id)} className="text-slate-300 hover:text-red-500 shrink-0">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
