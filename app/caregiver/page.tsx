"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, Users, Phone, Pill, Bell, BellRing, Plus, Trash2, CheckSquare, Square,
  ChevronDown, ChevronUp, AlertTriangle, ArrowLeft, Clock, LogOut,
  Activity, Calendar, X,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Medication  { name: string; dosage: string; frequency: string; notes?: string }
interface Emergency   { name: string; relationship: string; phone: string }
interface Profile {
  patientName: string;
  preferredName: string;
  age: number;
  primaryLanguage: string;
  diagnosis: string[];
  lovedOneVoiceId: string | null;
  medications: Medication[];
  emergencyContact: Emergency;
  medicalHistory: string;
  behavioralNotes: string;
}
interface Reminder {
  id: string;
  title: string;
  description: string;
  category: string;
  dueDate: string;
  timeOfDay: string;
  recurring: boolean;
  active: boolean;
}
interface ConversationRecord {
  id: string;
  transcript: string;
  patientResponse: string;
  caregiverSummary: string;
  stressLevel: string;
  sundowingDetected: boolean;
  createdAt: string;
}
interface CareNotification {
  id: string;
  type: string;
  message: string;
  read: boolean;
  createdAt: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STRESS_BADGE: Record<string, { bg: string; text: string; label: string }> = {
  low:    { bg: "bg-emerald-900/40",  text: "text-emerald-300",  label: "Low"  },
  medium: { bg: "bg-amber-900/40",    text: "text-amber-300",    label: "Med"  },
  high:   { bg: "bg-red-900/60",      text: "text-red-300",      label: "HIGH" },
};

const CATEGORY_BADGE: Record<string, { bg: string; text: string }> = {
  medication:  { bg: "bg-violet-900/40",  text: "text-violet-300"  },
  birthday:    { bg: "bg-pink-900/40",    text: "text-pink-300"    },
  appointment: { bg: "bg-purple-900/40",  text: "text-purple-300"  },
  shopping:    { bg: "bg-amber-900/40",   text: "text-amber-300"   },
  general:     { bg: "bg-purple-950/60",  text: "text-purple-300"  },
};

const ALERT_STYLE: Record<string, { bg: string; border: string; text: string; label: string }> = {
  water:      { bg: "bg-blue-900/40",   border: "border-blue-700/50",   text: "text-blue-200",   label: "Wants Water"     },
  medication: { bg: "bg-violet-900/40", border: "border-violet-700/50", text: "text-violet-200", label: "Medication"      },
  bathroom:   { bg: "bg-amber-900/40",  border: "border-amber-700/50",  text: "text-amber-200",  label: "Needs Bathroom"  },
  distress:   { bg: "bg-red-900/50",    border: "border-red-600/60",    text: "text-red-200",    label: "Acute Distress"  },
  urgent:     { bg: "bg-red-950/70",    border: "border-red-500/80",    text: "text-red-100",    label: "URGENT"          },
};

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ─── Shared card style ────────────────────────────────────────────────────────

const card = {
  background: "rgba(88,28,135,0.15)",
  border: "1px solid rgba(139,92,246,0.18)",
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function CaregiverDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [profile,       setProfile]       = useState<Profile | null>(null);
  const [reminders,     setReminders]     = useState<Reminder[]>([]);
  const [history,       setHistory]       = useState<ConversationRecord[]>([]);
  const [notifications, setNotifications] = useState<CareNotification[]>([]);
  const [showAlerts,    setShowAlerts]    = useState(false);
  const [loading,       setLoading]       = useState(true);

  const [showHistory,  setShowHistory]  = useState(false);
  const [showAddForm,  setShowAddForm]  = useState(false);
  const [addError,     setAddError]     = useState<string | null>(null);
  const [addSaving,    setAddSaving]    = useState(false);

  const [newReminder, setNewReminder] = useState({
    title: "",
    description: "",
    category: "general",
    dueDate: "",
    timeOfDay: "",
    recurring: false,
  });

  useEffect(() => {
    if (status === "unauthenticated") router.push("/signin");
  }, [status, router]);

  const loadAll = useCallback(async () => {
    if (status !== "authenticated") return;
    try {
      const [pRes, rRes, cRes, nRes] = await Promise.all([
        fetch("/api/profile"),
        fetch("/api/reminders"),
        fetch("/api/conversations"),
        fetch("/api/notifications"),
      ]);
      const [pData, rData, cData, nData] = await Promise.all([
        pRes.json(), rRes.json(), cRes.json(), nRes.json(),
      ]);
      if (pData.profile) setProfile(pData.profile);
      else router.push("/setup");
      setReminders(rData.reminders ?? []);
      setHistory((cData.conversations ?? []).slice(0, 20));
      setNotifications(nData.notifications ?? []);
    } catch {/* ignore */} finally {
      setLoading(false);
    }
  }, [status, router]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Poll for new notifications every 30 seconds
  useEffect(() => {
    if (status !== "authenticated") return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch("/api/notifications");
        const data = await res.json();
        setNotifications(data.notifications ?? []);
      } catch {/* ignore */}
    }, 30_000);
    return () => clearInterval(interval);
  }, [status]);

  async function handleAddReminder() {
    if (!newReminder.title.trim() || !newReminder.dueDate) {
      setAddError("Title and due date are required.");
      return;
    }
    setAddSaving(true);
    setAddError(null);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newReminder }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error ?? "Failed to create reminder");
      }
      setShowAddForm(false);
      setNewReminder({ title: "", description: "", category: "general", dueDate: "", timeOfDay: "", recurring: false });
      await loadAll();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Failed");
    } finally {
      setAddSaving(false);
    }
  }

  async function dismissNotification(id: string) {
    await fetch(`/api/notifications/${id}`, { method: "DELETE" });
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }

  async function markAllRead() {
    await fetch("/api/notifications", { method: "PATCH" });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  async function toggleReminder(id: string) {
    await fetch(`/api/reminders/${id}`, { method: "PATCH" });
    setReminders((prev) => prev.map((r) => r.id === id ? { ...r, active: !r.active } : r));
  }

  async function deleteReminder(id: string) {
    await fetch(`/api/reminders/${id}`, { method: "DELETE" });
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }

  const highStressCount  = history.filter((c) => c.stressLevel === "high").length;
  const sundowingCount   = history.filter((c) => c.sundowingDetected).length;
  const activeReminders  = reminders.filter((r) => r.active);
  const unreadCount      = notifications.filter((n) => !n.read).length;
  const urgentAlerts     = notifications.filter((n) => !n.read && (n.type === "urgent" || n.type === "distress"));

  if (status === "loading" || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center" style={{ background: "#0d0818" }}>
        <div className="flex items-center gap-3 text-purple-300">
          <Brain size={20} className="animate-pulse text-violet-400" />
          <span className="text-sm">Loading dashboard…</span>
        </div>
      </main>
    );
  }

  if (!profile) return null;

  const inputStyle = {
    background: "rgba(88,28,135,0.3)",
    border: "1px solid rgba(139,92,246,0.25)",
  };

  return (
    <main className="min-h-screen text-white" style={{ background: "#0d0818" }}>
      {/* Top accent line */}
      <div
        className="h-px w-full"
        style={{ background: "linear-gradient(90deg, transparent, rgba(139,92,246,0.4), transparent)" }}
      />

      <div className="mx-auto max-w-3xl px-4 py-8">

        {/* ── Urgent alert flash banner ── */}
        <AnimatePresence>
          {urgentAlerts.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-3 rounded-2xl border border-red-600/60 bg-red-950/60 px-4 py-3"
            >
              <BellRing size={16} className="shrink-0 text-red-400 animate-pulse" />
              <p className="flex-1 text-sm font-semibold text-red-200">{urgentAlerts[0].message}</p>
              <button onClick={() => dismissNotification(urgentAlerts[0].id)} className="text-red-500 hover:text-red-300">
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Header ── */}
        <header className="mb-8 flex items-start justify-between gap-4">
          <div>
            <button
              onClick={() => router.push("/")}
              className="mb-2 flex items-center gap-1.5 text-xs text-purple-500 transition hover:text-purple-300"
            >
              <ArrowLeft size={12} /> Back to companion
            </button>
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-500">Caregiver Dashboard</p>
            <h1 className="text-2xl font-bold text-white">{profile.patientName}</h1>
            <p className="mt-0.5 text-sm text-purple-300">
              {profile.age} · {profile.primaryLanguage} · {profile.diagnosis.join(", ") || "—"}
            </p>
          </div>
          <div className="flex gap-2">
            {/* Notification bell */}
            <div className="relative">
              <button
                onClick={() => { setShowAlerts((v) => !v); if (unreadCount > 0) markAllRead(); }}
                className="relative rounded-xl p-2 text-purple-400 transition hover:text-white"
                style={card}
                title="Patient alerts"
              >
                {unreadCount > 0
                  ? <BellRing size={16} className="text-amber-400 animate-bounce" />
                  : <Bell size={16} />
                }
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {/* Alert dropdown */}
              <AnimatePresence>
                {showAlerts && (
                  <motion.div
                    initial={{ opacity: 0, y: 4, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    className="absolute right-0 top-10 z-50 w-80 rounded-2xl shadow-2xl"
                    style={{ background: "#160d2e", border: "1px solid rgba(139,92,246,0.3)" }}
                  >
                    <div className="flex items-center justify-between border-b border-purple-800/30 px-4 py-3">
                      <p className="text-xs font-bold uppercase tracking-widest text-purple-400">Patient Alerts</p>
                      {notifications.length > 0 && (
                        <button onClick={markAllRead} className="text-xs text-purple-500 hover:text-purple-300">
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-purple-600">No alerts yet.</p>
                      ) : notifications.map((n) => {
                        const style = ALERT_STYLE[n.type] ?? ALERT_STYLE.distress;
                        return (
                          <div key={n.id}
                            className={`flex items-start gap-3 border-b border-purple-900/20 px-4 py-3 ${n.read ? "opacity-50" : ""}`}>
                            <div className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${style.bg} ${style.text}`}>
                              {style.label}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-purple-200">{n.message}</p>
                              <p className="mt-0.5 text-[10px] text-purple-600">{fmtTime(n.createdAt)}</p>
                            </div>
                            <button onClick={() => dismissNotification(n.id)} className="shrink-0 text-purple-700 hover:text-red-400">
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              onClick={() => router.push("/setup")}
              className="rounded-xl px-3 py-2 text-xs font-semibold text-purple-300 transition hover:text-white"
              style={card}
            >
              Edit Profile
            </button>
            <button
              onClick={() => signOut({ callbackUrl: "/signin" })}
              className="rounded-xl p-2 text-purple-400 transition hover:text-white"
              style={card}
            >
              <LogOut size={14} />
            </button>
          </div>
        </header>

        {/* ── Stats row ── */}
        <div className="mb-6 grid grid-cols-3 gap-3">
          {[
            { icon: Activity,      label: "Total sessions",    value: history.length,    color: "text-violet-400"  },
            { icon: AlertTriangle, label: "High-stress",        value: highStressCount,   color: "text-red-400"     },
            { icon: Brain,         label: "Sundowning events",  value: sundowingCount,    color: "text-purple-300"  },
          ].map(({ icon: Icon, label, value, color }) => (
            <div key={label} className="rounded-2xl p-4 text-center" style={card}>
              <Icon size={18} className={`mx-auto mb-2 ${color}`} />
              <p className="text-2xl font-bold text-white">{value}</p>
              <p className="text-xs text-purple-400">{label}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-5 md:grid-cols-2">

          {/* ── Medications ── */}
          <section className="rounded-2xl p-5" style={card}>
            <div className="mb-4 flex items-center gap-2">
              <Pill size={16} className="text-violet-400" />
              <h2 className="text-sm font-bold text-white">Medications</h2>
              <span className="ml-auto rounded-full bg-violet-900/40 px-2 py-0.5 text-xs text-violet-300">
                {profile.medications.length}
              </span>
            </div>
            {profile.medications.length === 0 ? (
              <p className="text-xs text-purple-600">No medications added yet.</p>
            ) : (
              <div className="space-y-2">
                {profile.medications.map((m, i) => (
                  <div key={i} className="rounded-xl px-3 py-2.5" style={{ background: "rgba(88,28,135,0.25)", border: "1px solid rgba(139,92,246,0.15)" }}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{m.name}</span>
                      <span className="text-xs text-purple-400">{m.dosage}</span>
                    </div>
                    <p className="text-xs text-purple-500">{m.frequency}{m.notes ? ` · ${m.notes}` : ""}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Emergency Contact ── */}
          <section className="rounded-2xl p-5" style={card}>
            <div className="mb-4 flex items-center gap-2">
              <Phone size={16} className="text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Emergency Contact</h2>
            </div>
            {profile.emergencyContact?.name ? (
              <div className="space-y-1">
                <p className="text-base font-semibold text-white">{profile.emergencyContact.name}</p>
                <p className="text-sm text-purple-300">{profile.emergencyContact.relationship}</p>
                <a
                  href={`tel:${profile.emergencyContact.phone}`}
                  className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-900/30 px-3 py-2.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-900/50"
                >
                  <Phone size={14} />
                  {profile.emergencyContact.phone}
                </a>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-purple-600">No emergency contact added.</p>
                <button
                  onClick={() => router.push("/setup?step=2")}
                  className="text-xs text-violet-400 hover:text-violet-300"
                >
                  Add in profile settings →
                </button>
              </div>
            )}

            {/* Voice status */}
            <div className="mt-4 border-t border-purple-800/30 pt-4">
              <div className="flex items-center gap-2">
                <Users size={13} className={profile.lovedOneVoiceId ? "text-emerald-400" : "text-amber-400"} />
                <span className="text-xs text-purple-400">
                  {profile.lovedOneVoiceId ? "Loved one's voice cloned ✓" : "Using staff voice (no clone yet)"}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* ── Reminders ── */}
        <section className="mt-5 rounded-2xl p-5" style={card}>
          <div className="mb-4 flex items-center gap-2">
            <Bell size={16} className="text-amber-400" />
            <h2 className="text-sm font-bold text-white">Reminders</h2>
            <span className="ml-1 rounded-full bg-amber-900/40 px-2 py-0.5 text-xs text-amber-300">
              {activeReminders.length} active
            </span>
            <button
              onClick={() => setShowAddForm((v) => !v)}
              className="ml-auto flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-violet-500"
            >
              <Plus size={12} /> Add
            </button>
          </div>

          {/* Add form */}
          <AnimatePresence>
            {showAddForm && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mb-4 rounded-2xl p-4 space-y-3" style={{ background: "rgba(88,28,135,0.25)", border: "1px solid rgba(139,92,246,0.2)" }}>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label className="mb-1 block text-xs text-purple-400">Title *</label>
                      <input
                        type="text"
                        value={newReminder.title}
                        onChange={(e) => setNewReminder((p) => ({ ...p, title: e.target.value }))}
                        className="w-full rounded-xl px-3 py-2 text-sm text-white placeholder-purple-600 outline-none"
                        style={inputStyle}
                        placeholder="e.g. Morning medication"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-purple-400">Category</label>
                      <select
                        value={newReminder.category}
                        onChange={(e) => setNewReminder((p) => ({ ...p, category: e.target.value }))}
                        className="w-full rounded-xl px-3 py-2 text-sm text-white outline-none"
                        style={inputStyle}
                      >
                        <option value="general">General</option>
                        <option value="medication">Medication</option>
                        <option value="appointment">Appointment</option>
                        <option value="birthday">Birthday</option>
                        <option value="shopping">Shopping</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-purple-400">Due date *</label>
                      <input
                        type="datetime-local"
                        value={newReminder.dueDate}
                        onChange={(e) => setNewReminder((p) => ({ ...p, dueDate: e.target.value }))}
                        className="w-full rounded-xl px-3 py-2 text-sm text-white outline-none"
                        style={inputStyle}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 block text-xs text-purple-400">Description (optional)</label>
                      <input
                        type="text"
                        value={newReminder.description}
                        onChange={(e) => setNewReminder((p) => ({ ...p, description: e.target.value }))}
                        className="w-full rounded-xl px-3 py-2 text-sm text-white placeholder-purple-600 outline-none"
                        style={inputStyle}
                        placeholder="Extra details…"
                      />
                    </div>
                    <div className="col-span-2 flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="recurring"
                        checked={newReminder.recurring}
                        onChange={(e) => setNewReminder((p) => ({ ...p, recurring: e.target.checked }))}
                        className="accent-violet-500"
                      />
                      <label htmlFor="recurring" className="text-xs text-purple-400">Recurring daily</label>
                    </div>
                  </div>
                  {addError && (
                    <p className="flex items-center gap-1.5 text-xs text-red-400">
                      <AlertTriangle size={12} /> {addError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={handleAddReminder}
                      disabled={addSaving}
                      className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                    >
                      {addSaving ? "Saving…" : "Save Reminder"}
                    </button>
                    <button
                      onClick={() => { setShowAddForm(false); setAddError(null); }}
                      className="rounded-xl border border-purple-800/40 px-4 py-2 text-xs text-purple-400 transition hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Reminder list */}
          {reminders.length === 0 ? (
            <p className="text-xs text-purple-600">No reminders yet. Add one above.</p>
          ) : (
            <div className="space-y-2">
              {reminders.map((r) => {
                const cat = CATEGORY_BADGE[r.category] ?? CATEGORY_BADGE.general;
                return (
                  <div
                    key={r.id}
                    className={`flex items-start gap-3 rounded-xl px-3 py-3 transition ${
                      r.active ? "" : "opacity-50"
                    }`}
                    style={{
                      background: r.active ? "rgba(88,28,135,0.2)" : "rgba(88,28,135,0.08)",
                      border: `1px solid ${r.active ? "rgba(139,92,246,0.2)" : "rgba(139,92,246,0.08)"}`,
                    }}
                  >
                    <button
                      onClick={() => toggleReminder(r.id)}
                      className="mt-0.5 shrink-0 text-purple-600 transition hover:text-violet-400"
                    >
                      {r.active ? <CheckSquare size={15} className="text-violet-400" /> : <Square size={15} />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white">{r.title}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cat.bg} ${cat.text}`}>
                          {r.category}
                        </span>
                        {r.recurring && (
                          <span className="text-xs text-purple-500">↻ recurring</span>
                        )}
                      </div>
                      {r.description && <p className="mt-0.5 text-xs text-purple-400">{r.description}</p>}
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-purple-600">
                        <Calendar size={10} />
                        {fmtDate(r.dueDate)}
                        <Clock size={10} className="ml-1" />
                        {fmtTime(r.dueDate)}
                      </div>
                    </div>
                    <button
                      onClick={() => deleteReminder(r.id)}
                      className="shrink-0 text-purple-700 transition hover:text-red-400"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ── Clinical notes ── */}
        {(profile.medicalHistory || profile.behavioralNotes) && (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {profile.medicalHistory && (
              <section className="rounded-2xl p-5" style={card}>
                <h2 className="mb-3 text-sm font-bold text-white">Medical History</h2>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-purple-300">{profile.medicalHistory}</p>
              </section>
            )}
            {profile.behavioralNotes && (
              <section className="rounded-2xl p-5" style={card}>
                <h2 className="mb-3 text-sm font-bold text-white">Behavioral Notes</h2>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-purple-300">{profile.behavioralNotes}</p>
              </section>
            )}
          </div>
        )}

        {/* ── Conversation history ── */}
        <section className="mt-5 rounded-2xl p-5" style={card}>
          <button
            onClick={() => setShowHistory((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Clock size={15} className="text-purple-400" />
              <h2 className="text-sm font-bold text-white">Session Log</h2>
              <span className="rounded-full bg-purple-900/40 px-2 py-0.5 text-xs text-purple-400">
                {history.length}
              </span>
            </div>
            {showHistory
              ? <ChevronUp size={14} className="text-purple-500" />
              : <ChevronDown size={14} className="text-purple-500" />
            }
          </button>

          <AnimatePresence>
            {showHistory && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-4 max-h-[480px] space-y-2 overflow-y-auto pr-1">
                  {history.length === 0 ? (
                    <p className="text-xs text-purple-600">No conversations yet.</p>
                  ) : history.map((c) => {
                    const b = STRESS_BADGE[c.stressLevel] ?? STRESS_BADGE.low;
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl p-4 text-xs"
                        style={{ background: "rgba(88,28,135,0.12)", border: "1px solid rgba(139,92,246,0.12)" }}
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${b.bg} ${b.text}`}>
                              {b.label}
                            </span>
                            {c.sundowingDetected && (
                              <span className="rounded-full bg-purple-900/50 px-2 py-0.5 text-xs text-purple-200">
                                Sundowning
                              </span>
                            )}
                          </div>
                          <span className="text-purple-600">{fmtDate(c.createdAt)} {fmtTime(c.createdAt)}</span>
                        </div>
                        <p className="text-purple-300">
                          <span className="font-semibold text-purple-200">Patient: </span>
                          &ldquo;{c.transcript}&rdquo;
                        </p>
                        <p className="mt-1 text-purple-400">
                          <span className="font-semibold text-purple-300">Summary: </span>
                          {c.caregiverSummary}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <footer className="mt-10 pb-4 text-center text-xs text-purple-800">
          AitneMed.AI · Caregiver Dashboard
          {session?.user?.name && <span className="ml-2 text-purple-900">· {session.user.name}</span>}
        </footer>
      </div>
    </main>
  );
}
