"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  User, Heart, Mic, ChevronRight, ChevronLeft,
  CheckCircle, AlertTriangle, Upload, Plus, X,
  Stethoscope,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface LifeStoryEntry {
  description: string;
  comfort_phrases: string[];
}

interface MedicationEntry {
  name: string;
  dosage: string;
  frequency: string;
  notes: string;
}

interface FormState {
  patientName: string;
  preferredName: string;
  age: string;
  primaryLanguage: string;
  secondaryLanguages: string;
  diagnosis: string;
  knownTriggers: string;
  comfortTopics: string;
  childhood: LifeStoryEntry;
  career: LifeStoryEntry;
  family: LifeStoryEntry;
  current_safe_facts: LifeStoryEntry;
  // Step 3
  medications: MedicationEntry[];
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
  medicalHistory: string;
  behavioralNotes: string;
}

const STEPS = [
  { id: "basics",    label: "Patient Info", icon: User },
  { id: "history",   label: "Life Story",   icon: Heart },
  { id: "care",      label: "Care Info",    icon: Stethoscope },
  { id: "voice",     label: "Clone Voice",  icon: Mic },
];

const LANGUAGES = [
  "English", "Spanish", "Mandarin", "Cantonese", "French", "German",
  "Italian", "Japanese", "Korean", "Portuguese", "Arabic", "Hindi",
  "Vietnamese", "Tagalog", "Other",
];

const EMPTY_MED: MedicationEntry = { name: "", dosage: "", frequency: "", notes: "" };

// ─── Shared styles ────────────────────────────────────────────────────────────

const cardStyle = {
  background: "rgba(88,28,135,0.15)",
  border: "1px solid rgba(139,92,246,0.2)",
};

const inputStyle = {
  background: "rgba(88,28,135,0.25)",
  border: "1px solid rgba(139,92,246,0.25)",
  color: "white",
};

const inputCls = "w-full rounded-xl px-3 py-2.5 text-sm placeholder-purple-600 outline-none transition";

// ─── Tag Input ────────────────────────────────────────────────────────────────

function TagInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const tags = value.split(",").map((t) => t.trim()).filter(Boolean);

  function removeTag(i: number) {
    onChange(tags.filter((_, idx) => idx !== i).join(", "));
  }

  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-purple-400">{label}</label>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {tags.map((tag, i) => (
          <span key={i} className="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs text-purple-200"
            style={{ background: "rgba(109,40,217,0.35)", border: "1px solid rgba(139,92,246,0.3)" }}>
            {tag}
            <button type="button" onClick={() => removeTag(i)} className="text-purple-400 hover:text-white">
              <X size={10} />
            </button>
          </span>
        ))}
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
        style={inputStyle}
        placeholder={placeholder ?? "Comma-separated values"}
      />
    </div>
  );
}

// ─── Life Story Section ────────────────────────────────────────────────────────

type StorySection = "childhood" | "career" | "family" | "current_safe_facts";

function LifeStorySection({
  title, entry, placeholder,
  onDescriptionChange, onPhraseChange, onAddPhrase, onRemovePhrase,
}: {
  title: string;
  entry: LifeStoryEntry;
  placeholder: string;
  onDescriptionChange: (v: string) => void;
  onPhraseChange: (i: number, v: string) => void;
  onAddPhrase: () => void;
  onRemovePhrase: (i: number) => void;
}) {
  return (
    <div className="rounded-2xl p-4 space-y-3" style={cardStyle}>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-purple-400">Description</label>
        <textarea
          value={entry.description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          rows={2}
          className={`${inputCls} resize-none`}
          style={inputStyle}
          placeholder={placeholder}
        />
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-purple-400">
          Comfort phrases (spoken to the patient)
        </label>
        <div className="space-y-2">
          {entry.comfort_phrases.map((phrase, i) => (
            <div key={i} className="flex gap-2">
              <input
                type="text"
                value={phrase}
                onChange={(e) => onPhraseChange(i, e.target.value)}
                className={`flex-1 ${inputCls}`}
                style={inputStyle}
                placeholder={`e.g. "You are safe…"`}
              />
              {entry.comfort_phrases.length > 1 && (
                <button type="button" onClick={() => onRemovePhrase(i)}
                  className="rounded-xl px-2 text-purple-500 transition hover:text-white"
                  style={{ background: "rgba(88,28,135,0.3)", border: "1px solid rgba(139,92,246,0.2)" }}>
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={onAddPhrase}
            className="flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300">
            <Plus size={12} /> Add phrase
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefilled, setPrefilled] = useState(false);

  // Voice cloning state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [voiceName, setVoiceName] = useState("");
  const [voiceRecordingLanguage, setVoiceRecordingLanguage] = useState("");
  const [cloning, setCloning] = useState(false);
  const [cloned, setCloned] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<FormState>({
    patientName: "",
    preferredName: "",
    age: "",
    primaryLanguage: "English",
    secondaryLanguages: "",
    diagnosis: "",
    knownTriggers: "",
    comfortTopics: "",
    childhood:          { description: "", comfort_phrases: [""] },
    career:             { description: "", comfort_phrases: [""] },
    family:             { description: "", comfort_phrases: [""] },
    current_safe_facts: { description: "", comfort_phrases: [""] },
    medications: [{ ...EMPTY_MED }],
    emergencyName: "",
    emergencyRelationship: "",
    emergencyPhone: "",
    medicalHistory: "",
    behavioralNotes: "",
  });

  // Pre-fill from existing profile
  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((data) => {
        const p = data.profile;
        if (!p) return;
        setPrefilled(true);
        setForm((prev) => ({
          ...prev,
          patientName: p.patientName ?? "",
          preferredName: p.preferredName ?? "",
          age: String(p.age ?? ""),
          primaryLanguage: p.primaryLanguage ?? "English",
          secondaryLanguages: (p.secondaryLanguages ?? []).join(", "),
          diagnosis: (p.diagnosis ?? []).join(", "),
          knownTriggers: (p.knownTriggers ?? []).join(", "),
          comfortTopics: (p.comfortTopics ?? []).join(", "),
          childhood:          p.lifeStory?.childhood          ?? prev.childhood,
          career:             p.lifeStory?.career             ?? prev.career,
          family:             p.lifeStory?.family             ?? prev.family,
          current_safe_facts: p.lifeStory?.current_safe_facts ?? prev.current_safe_facts,
          medications: p.medications?.length
            ? p.medications.map((m: { name: string; dosage: string; frequency: string; notes?: string }) => ({
                name: m.name ?? "",
                dosage: m.dosage ?? "",
                frequency: m.frequency ?? "",
                notes: m.notes ?? "",
              }))
            : [{ ...EMPTY_MED }],
          emergencyName: p.emergencyContact?.name ?? "",
          emergencyRelationship: p.emergencyContact?.relationship ?? "",
          emergencyPhone: p.emergencyContact?.phone ?? "",
          medicalHistory: p.medicalHistory ?? "",
          behavioralNotes: p.behavioralNotes ?? "",
        }));
      })
      .catch(() => {/* no profile yet — that's fine */});
  }, []);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function setLifeStory(section: StorySection, value: string) {
    setForm((prev) => ({ ...prev, [section]: { ...prev[section], description: value } }));
  }

  function setComfortPhrase(section: StorySection, index: number, value: string) {
    setForm((prev) => {
      const phrases = [...prev[section].comfort_phrases];
      phrases[index] = value;
      return { ...prev, [section]: { ...prev[section], comfort_phrases: phrases } };
    });
  }

  function addComfortPhrase(section: StorySection) {
    setForm((prev) => ({
      ...prev,
      [section]: { ...prev[section], comfort_phrases: [...prev[section].comfort_phrases, ""] },
    }));
  }

  function removeComfortPhrase(section: StorySection, index: number) {
    setForm((prev) => {
      const phrases = prev[section].comfort_phrases.filter((_, i) => i !== index);
      return { ...prev, [section]: { ...prev[section], comfort_phrases: phrases.length ? phrases : [""] } };
    });
  }

  function setMed(index: number, field: keyof MedicationEntry, value: string) {
    setForm((prev) => {
      const meds = [...prev.medications];
      meds[index] = { ...meds[index], [field]: value };
      return { ...prev, medications: meds };
    });
  }

  function addMed() {
    setForm((prev) => ({ ...prev, medications: [...prev.medications, { ...EMPTY_MED }] }));
  }

  function removeMed(index: number) {
    setForm((prev) => ({
      ...prev,
      medications: prev.medications.length > 1
        ? prev.medications.filter((_, i) => i !== index)
        : [{ ...EMPTY_MED }],
    }));
  }

  async function handleCloneVoice() {
    if (!audioFile || !voiceName.trim()) {
      setCloneError("Please provide both an audio file and a voice name.");
      return;
    }
    setCloneError(null);
    setCloning(true);
    const fd = new FormData();
    fd.append("audio", audioFile, audioFile.name);
    fd.append("name", voiceName.trim());
    if (voiceRecordingLanguage) fd.append("language", voiceRecordingLanguage);
    try {
      const res = await fetch("/api/voice/clone", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Cloning failed");
      setCloned(true);
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : "Voice cloning failed");
    } finally {
      setCloning(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    const toArr = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
    const toLifeEntry = (e: LifeStoryEntry) => ({
      description: e.description,
      comfort_phrases: e.comfort_phrases.filter(Boolean),
    });

    const payload = {
      patientName:        form.patientName,
      preferredName:      form.preferredName,
      age:                parseInt(form.age, 10),
      primaryLanguage:    form.primaryLanguage,
      secondaryLanguages: toArr(form.secondaryLanguages),
      diagnosis:          toArr(form.diagnosis),
      knownTriggers:      toArr(form.knownTriggers),
      comfortTopics:      toArr(form.comfortTopics),
      lifeStory: {
        childhood:          toLifeEntry(form.childhood),
        career:             toLifeEntry(form.career),
        family:             toLifeEntry(form.family),
        current_safe_facts: toLifeEntry(form.current_safe_facts),
      },
      medications: form.medications.filter((m) => m.name.trim()).map((m) => ({
        name: m.name.trim(),
        dosage: m.dosage.trim(),
        frequency: m.frequency.trim(),
        notes: m.notes.trim() || undefined,
      })),
      emergencyContact: {
        name:         form.emergencyName.trim(),
        relationship: form.emergencyRelationship.trim(),
        phone:        form.emergencyPhone.trim(),
      },
      medicalHistory:  form.medicalHistory,
      behavioralNotes: form.behavioralNotes,
    };

    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const { error: msg } = await res.json();
        throw new Error(msg ?? "Failed to save profile");
      }
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  const step0Valid = form.patientName.trim() && form.preferredName.trim() && parseInt(form.age, 10) > 0;

  function next() {
    if (step === 0 && !step0Valid) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <main className="min-h-screen px-4 py-10" style={{ background: "#0d0818" }}>
      {/* Top accent line */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-px"
        style={{ background: "linear-gradient(90deg, transparent, rgba(139,92,246,0.4), transparent)" }} />

      <div className="mx-auto max-w-xl">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-white">Patient Setup</h1>
          <p className="mt-1 text-sm text-purple-400">
            {prefilled ? "Updating existing profile" : "Configure the AI companion for your patient"}
          </p>
        </div>

        {/* Step tabs */}
        <div className="mb-6 flex gap-1 rounded-2xl p-1" style={cardStyle}>
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const active = i === step;
            const done = i < step;
            return (
              <button key={s.id} onClick={() => i < step && setStep(i)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  active
                    ? "text-white"
                    : done
                    ? "text-emerald-400 hover:bg-purple-900/30"
                    : "text-purple-600"
                }`}
                style={active ? { background: "linear-gradient(135deg, #7c3aed, #6d28d9)" } : undefined}>
                {done ? <CheckCircle size={13} /> : <Icon size={13} />}
                {s.label}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={step}
            initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>

            {/* ── Step 0: Basics ── */}
            {step === 0 && (
              <div className="space-y-4 rounded-2xl p-6" style={cardStyle}>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-purple-400">Patient full name</label>
                    <input type="text" value={form.patientName} onChange={(e) => setField("patientName", e.target.value)}
                      className={inputCls} style={inputStyle} placeholder="Mr. Wei Chen" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-purple-400">Preferred / nickname</label>
                    <input type="text" value={form.preferredName} onChange={(e) => setField("preferredName", e.target.value)}
                      className={inputCls} style={inputStyle} placeholder="A-Chen" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-purple-400">Age</label>
                    <input type="number" min={1} max={120} value={form.age} onChange={(e) => setField("age", e.target.value)}
                      className={inputCls} style={inputStyle} placeholder="80" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-purple-400">Primary language</label>
                  <select value={form.primaryLanguage} onChange={(e) => setField("primaryLanguage", e.target.value)}
                    className={inputCls} style={inputStyle}>
                    {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <TagInput label="Secondary languages (optional)" value={form.secondaryLanguages}
                  onChange={(v) => setField("secondaryLanguages", v)} placeholder="e.g. Mandarin, English" />
                <TagInput label="Diagnoses" value={form.diagnosis}
                  onChange={(v) => setField("diagnosis", v)} placeholder="e.g. Parkinson's, early-stage dementia" />
                <TagInput label="Known triggers (things that cause distress)" value={form.knownTriggers}
                  onChange={(v) => setField("knownTriggers", v)} placeholder="e.g. loud noises, unfamiliar faces" />
                <TagInput label="Comfort topics (things that bring calm)" value={form.comfortTopics}
                  onChange={(v) => setField("comfortTopics", v)} placeholder="e.g. tea ceremonies, gardening" />
              </div>
            )}

            {/* ── Step 1: Life Story ── */}
            {step === 1 && (
              <div className="space-y-4">
                <p className="text-xs text-purple-500">
                  The AI uses this life story to ground the patient in comforting memories.
                </p>
                {(["childhood", "career", "family", "current_safe_facts"] as const).map((section) => {
                  const meta: Record<typeof section, { title: string; placeholder: string }> = {
                    childhood:          { title: "Childhood",          placeholder: "Where did they grow up? What was family life like?" },
                    career:             { title: "Career",             placeholder: "What did they do for work? Any memorable achievements?" },
                    family:             { title: "Family",             placeholder: "Spouse, children, close relationships." },
                    current_safe_facts: { title: "Current safe facts", placeholder: "Key orienting facts: where they live, who visits" },
                  };
                  return (
                    <LifeStorySection key={section}
                      title={meta[section].title}
                      entry={form[section]}
                      placeholder={meta[section].placeholder}
                      onDescriptionChange={(v) => setLifeStory(section, v)}
                      onPhraseChange={(i, v) => setComfortPhrase(section, i, v)}
                      onAddPhrase={() => addComfortPhrase(section)}
                      onRemovePhrase={(i) => removeComfortPhrase(section, i)}
                    />
                  );
                })}
              </div>
            )}

            {/* ── Step 2: Care Info ── */}
            {step === 2 && (
              <div className="space-y-5">
                {/* Medications */}
                <div className="rounded-2xl p-5 space-y-4" style={cardStyle}>
                  <div>
                    <h2 className="text-base font-bold text-white">Medications</h2>
                    <p className="mt-0.5 text-xs text-purple-400">
                      The AI uses this to provide context when medication topics come up.
                    </p>
                  </div>
                  {form.medications.map((med, i) => (
                    <div key={i} className="rounded-2xl p-4 space-y-3"
                      style={{ background: "rgba(88,28,135,0.2)", border: "1px solid rgba(139,92,246,0.15)" }}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-purple-300">Medication {i + 1}</span>
                        {form.medications.length > 1 && (
                          <button type="button" onClick={() => removeMed(i)}
                            className="text-purple-600 hover:text-red-400">
                            <X size={14} />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2">
                          <label className="mb-1 block text-xs text-purple-400">Name</label>
                          <input type="text" value={med.name} onChange={(e) => setMed(i, "name", e.target.value)}
                            className={inputCls} style={inputStyle} placeholder="e.g. Donepezil" />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-purple-400">Dosage</label>
                          <input type="text" value={med.dosage} onChange={(e) => setMed(i, "dosage", e.target.value)}
                            className={inputCls} style={inputStyle} placeholder="e.g. 10mg" />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-purple-400">Frequency</label>
                          <input type="text" value={med.frequency} onChange={(e) => setMed(i, "frequency", e.target.value)}
                            className={inputCls} style={inputStyle} placeholder="e.g. Once daily" />
                        </div>
                        <div className="col-span-2">
                          <label className="mb-1 block text-xs text-purple-400">Notes (optional)</label>
                          <input type="text" value={med.notes} onChange={(e) => setMed(i, "notes", e.target.value)}
                            className={inputCls} style={inputStyle} placeholder="e.g. Take with food" />
                        </div>
                      </div>
                    </div>
                  ))}
                  <button type="button" onClick={addMed}
                    className="flex items-center gap-2 text-sm text-violet-400 hover:text-violet-300">
                    <Plus size={14} /> Add medication
                  </button>
                </div>

                {/* Emergency contact */}
                <div className="rounded-2xl p-5 space-y-4" style={cardStyle}>
                  <div>
                    <h2 className="text-base font-bold text-white">Emergency Contact</h2>
                    <p className="mt-0.5 text-xs text-purple-400">
                      Shown to caregivers on the dashboard for quick access.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label className="mb-1 block text-xs text-purple-400">Full name</label>
                      <input type="text" value={form.emergencyName} onChange={(e) => setField("emergencyName", e.target.value)}
                        className={inputCls} style={inputStyle} placeholder="e.g. Sarah Chen" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-purple-400">Relationship</label>
                      <input type="text" value={form.emergencyRelationship} onChange={(e) => setField("emergencyRelationship", e.target.value)}
                        className={inputCls} style={inputStyle} placeholder="e.g. Daughter" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-purple-400">Phone</label>
                      <input type="tel" value={form.emergencyPhone} onChange={(e) => setField("emergencyPhone", e.target.value)}
                        className={inputCls} style={inputStyle} placeholder="e.g. +1 (555) 000-0000" />
                    </div>
                  </div>
                </div>

                {/* Medical history + behavioral notes */}
                <div className="rounded-2xl p-5 space-y-4" style={cardStyle}>
                  <h2 className="text-base font-bold text-white">Clinical Notes</h2>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-purple-400">Medical history</label>
                    <textarea value={form.medicalHistory} onChange={(e) => setField("medicalHistory", e.target.value)}
                      rows={3}
                      className={`${inputCls} resize-none`}
                      style={inputStyle}
                      placeholder="Relevant medical history, past surgeries, allergies…" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-purple-400">Behavioral notes</label>
                    <textarea value={form.behavioralNotes} onChange={(e) => setField("behavioralNotes", e.target.value)}
                      rows={3}
                      className={`${inputCls} resize-none`}
                      style={inputStyle}
                      placeholder="Patterns of distress, what calms them, time-of-day patterns, sundowning notes…" />
                  </div>
                </div>
              </div>
            )}

            {/* ── Step 3: Voice Cloning ── */}
            {step === 3 && (
              <div className="space-y-4 rounded-2xl p-6" style={cardStyle}>
                <div>
                  <h2 className="text-base font-bold text-white">Clone a loved one&apos;s voice</h2>
                  <p className="mt-1 text-xs text-purple-400">
                    Upload 1–3 minutes of clear speech from a spouse, child, or close friend.
                    The AI will speak in this familiar voice.
                  </p>
                </div>
                <div className="rounded-xl p-4 text-xs text-purple-400 space-y-1"
                  style={{ background: "rgba(88,28,135,0.2)", border: "1px solid rgba(139,92,246,0.15)" }}>
                  <p className="font-semibold text-purple-200">Tips for best results:</p>
                  <p>• Record in a quiet room with minimal background noise</p>
                  <p>• Use natural conversational speech — not a reading</p>
                  <p>• 1–3 minutes is ideal; more detail = better clone</p>
                  <p>• MP3, WAV, M4A, or WEBM formats all work</p>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-purple-400">
                    Voice name (e.g. &quot;Mei&apos;s Voice&quot;)
                  </label>
                  <input type="text" value={voiceName} onChange={(e) => setVoiceName(e.target.value)}
                    disabled={cloned}
                    className={`${inputCls} disabled:opacity-50`}
                    style={inputStyle}
                    placeholder="e.g. Mei's Voice" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-purple-400">
                    Language of this recording
                  </label>
                  <select value={voiceRecordingLanguage} onChange={(e) => setVoiceRecordingLanguage(e.target.value)}
                    disabled={cloned}
                    className={`${inputCls} disabled:opacity-50`}
                    style={inputStyle}>
                    <option value="">Select language…</option>
                    {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-purple-400">Audio file</label>
                  <input ref={fileRef} type="file" accept="audio/*" className="hidden"
                    onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)} disabled={cloned} />
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={cloned}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed py-6 text-sm text-purple-400 transition hover:text-violet-300 disabled:pointer-events-none disabled:opacity-50"
                    style={{ borderColor: "rgba(139,92,246,0.35)" }}>
                    <Upload size={16} />
                    {audioFile ? audioFile.name : "Click to upload audio"}
                  </button>
                </div>
                {cloneError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-800/60 bg-red-950/40 px-3 py-2.5 text-xs text-red-300">
                    <AlertTriangle size={13} className="shrink-0" /> {cloneError}
                  </div>
                )}
                {cloned ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-800/60 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-300">
                    <CheckCircle size={16} />
                    Voice cloned and saved! The AI will use this voice for your patient.
                  </div>
                ) : (
                  <button type="button" onClick={handleCloneVoice}
                    disabled={cloning || !audioFile || !voiceName.trim()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white transition disabled:opacity-50"
                    style={{ background: "linear-gradient(135deg, #7c3aed, #6d28d9)" }}>
                    <Mic size={16} />
                    {cloning ? "Cloning voice…" : "Clone Voice"}
                  </button>
                )}
                <p className="text-center text-xs text-purple-600">
                  You can skip this step and add a voice later from settings.
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-800/60 bg-red-950/40 px-3 py-2.5 text-xs text-red-300">
            <AlertTriangle size={13} className="shrink-0" /> {error}
          </div>
        )}

        <div className="mt-6 flex gap-3">
          {step > 0 && (
            <button onClick={() => setStep((s) => s - 1)}
              className="flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-purple-300 transition hover:text-white"
              style={cardStyle}>
              <ChevronLeft size={16} /> Back
            </button>
          )}
          <div className="flex-1" />
          {step < STEPS.length - 1 ? (
            <button onClick={next} disabled={step === 0 && !step0Valid}
              className="flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white transition disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, #7c3aed, #6d28d9)" }}>
              Next <ChevronRight size={16} />
            </button>
          ) : (
            <button onClick={handleSave} disabled={saving}
              className="flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white transition disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, #059669, #047857)" }}>
              <CheckCircle size={16} />
              {saving ? "Saving…" : "Save & Launch"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
