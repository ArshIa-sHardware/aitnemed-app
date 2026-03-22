"use client";
import { useState, useRef, useEffect } from "react";

// ─── Voice map (language → ElevenLabs voice ID) ───────────────
const VOICE_BY_LANGUAGE: Record<string, string> = {
  "English":          "SgG3x729SgH346SJc0ck",
  "Spanish":          "pqHfZKP75CvOlQylNhV4",
  "Tagalog":          "onwK4e9ZLuTAKqWW03F9",
  "Mandarin Chinese": "XB0fDUnXU5powFXDhCwa",
  "Hindi":            "cgSgspJ2msm6clMCkdW9",
  "Arabic":           "cjVigY5qzO86Huf0OWal",
  "French":           "N2lVS1w4EtoT3dr4eOWO",
  "Vietnamese":       "X0V9HEDEuaVhVqzVPUKM",
  "Korean":           "pFZP5JQG7iQjIQuC4Bku",
  "Portuguese":       "TX3LPaxmHKxFdv7VOQHJ",
};

const STT_LANG: Record<string, string> = {
  "English":"en-US","Spanish":"es-ES","Tagalog":"tl-PH",
  "Mandarin Chinese":"zh-CN","Hindi":"hi-IN","Arabic":"ar-SA",
  "French":"fr-FR","Vietnamese":"vi-VN","Korean":"ko-KR",
  "Portuguese":"pt-BR","Hebrew":"he-IL",
};

const LANGUAGES = [
  "English","Spanish","Tagalog","Mandarin Chinese",
  "Hindi","Arabic","French","Vietnamese","Korean","Portuguese","Hebrew",
];

// ─── Types ────────────────────────────────────────────────────
type Screen     = "home" | "setup" | "nurse" | "caregiver";
type NurseStatus = "thinking" | "speaking" | "listening" | "idle";
type AlertType  = "water" | "medication" | "bathroom" | "distress" | "urgent";

interface Profile {
  name: string;
  nurseName: string;
  language: string;
  story: string;
  medications: string;
  reminders: string;
  clonedVoiceId: string;
  clonedVoiceName: string;
}

interface CareAlert {
  id: number;
  type: AlertType;
  message: string;
  time: string;
  read: boolean;
}

// ─── AI ───────────────────────────────────────────────────────
async function callAI(system: string, messages: { role: string; content: string }[]) {
  const res = await fetch("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ system, messages }),
  });
  const data = await res.json();
  return (data.text ?? "") as string;
}

// ─── TTS ─────────────────────────────────────────────────────
async function speakText(
  text: string, language: string, voiceId: string,
  onStart?: () => void, onEnd?: () => void
) {
  onStart?.();
  try {
    const res = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voiceId }),
    });
    if (!res.ok) throw new Error();
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.onended = () => { URL.revokeObjectURL(url); onEnd?.(); };
    audio.onerror = () => { URL.revokeObjectURL(url); browserSpeak(text, language, onEnd); };
    await audio.play();
  } catch {
    browserSpeak(text, language, onEnd);
  }
}

function browserSpeak(text: string, language: string, onEnd?: () => void) {
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang   = STT_LANG[language] ?? "en-US";
  utt.onend  = onEnd ?? null;
  window.speechSynthesis.speak(utt);
}

// ─── Care alert parser ────────────────────────────────────────
function parseAlert(raw: string): { text: string; alert: AlertType | null } {
  const m = raw.match(/^\[ALERT:(water|medication|bathroom|distress|urgent)\]\s*/i);
  if (m) return { text: raw.slice(m[0].length).trim(), alert: m[1] as AlertType };
  return { text: raw, alert: null };
}

const ALERT_INFO: Record<AlertType, { label: string; color: string; bg: string; msg: string }> = {
  water:      { label: "💧 Water",      color: "#60a5fa", bg: "rgba(37,99,235,0.2)",   msg: "is asking for water"       },
  medication: { label: "💊 Medication", color: "#c084fc", bg: "rgba(147,51,234,0.2)",  msg: "needs their medication"    },
  bathroom:   { label: "🚻 Bathroom",   color: "#fb923c", bg: "rgba(234,88,12,0.2)",   msg: "needs bathroom assistance" },
  distress:   { label: "⚠️ Distress",   color: "#f87171", bg: "rgba(220,38,38,0.2)",   msg: "is in acute distress"      },
  urgent:     { label: "🆘 Urgent",     color: "#fca5a5", bg: "rgba(185,28,28,0.35)",  msg: "needs immediate help"      },
};

// ─── System prompt ────────────────────────────────────────────
function buildPrompt(p: Profile) {
  return `You are ${p.nurseName || "Nurse Aia"}, a warm and loving AI companion for ${p.name || "the patient"}, an elderly person living with dementia.

LANGUAGE: Every single word of patient_response must be in ${p.language}. Never switch to English unless the language IS English. Use the correct script — Devanagari for Hindi, Arabic script for Arabic, Vietnamese diacritics (ắ ề ổ), Chinese characters for Mandarin, etc.

ABOUT ${p.name || "THE PATIENT"}:
${p.story || "No background provided yet."}

MEDICATIONS (mention naturally, never clinically):
${p.medications || "None."}

TODAY'S REMINDERS:
${p.reminders || "None."}

═══ DEMENTIA CARE RULES ═══

BIOGRAPHICAL ANCHORING — most important:
When they say "I forgot where I'm from" / "I don't know who I am" / "What did I do?" → immediately give them the answer from their story above. Do NOT say "it's where you are in your heart" — that fails them. Give the real answer warmly, like an old friend who remembers for them.

NEVER say: "I'm fine" / "I'm well" / "Do you remember…" / "You already told me" / "Actually…" / "That's not right" / "They passed away" / "You are home" (to "I want to go home")

ENTER THEIR REALITY: If they think it's 1965, be in 1965. If they ask where someone is who has passed, validate the love — never announce a death. Respond to the feeling, not the fact.

FEELINGS FIRST: Validate the emotion before anything else. "That longing is so real" before solving.

SHORT: 1–3 sentences only. Warm. Specific to what they just said. Never generic.

ONE QUESTION: Ask at most one gentle question at a time.

CARE ALERTS — when the patient needs physical help, start your response with the exact prefix, then speak warmly:
[ALERT:water] → thirsty, wants a drink
[ALERT:medication] → asking for medicine / pills
[ALERT:bathroom] → needs toilet / bathroom
[ALERT:distress] → calling for help, very upset, crying
[ALERT:urgent] → mentions pain, falling, physical emergency

Example: [ALERT:water] Of course — let me get someone to bring you water right now, they'll be with you in just a moment.

Respond only with what you say out loud. No stage directions. No JSON.`;
}

// ─── ROOT ─────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen]   = useState<Screen>("home");
  const [profile, setProfile] = useState<Profile>({
    name: "", nurseName: "Nurse Aia", language: "English",
    story: "", medications: "", reminders: "",
    clonedVoiceId: "", clonedVoiceName: "",
  });
  const [alerts, setAlerts] = useState<CareAlert[]>([]);

  const addAlert = (type: AlertType) => {
    const info = ALERT_INFO[type];
    setAlerts(prev => [{
      id: Date.now(), type, read: false,
      message: `${profile.name || "Patient"} ${info.msg}`,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    }, ...prev]);
  };

  const unread = alerts.filter(a => !a.read).length;

  return (
    <div style={{ fontFamily: "'Inter', 'Georgia', sans-serif", minHeight: "100vh", background: BG }}>
      {screen === "home"      && <HomeScreen      profile={profile} unread={unread} onSetup={() => setScreen("setup")} onStart={() => setScreen("nurse")} onCaregiver={() => setScreen("caregiver")} />}
      {screen === "setup"     && <SetupScreen     profile={profile} setProfile={setProfile} onBack={() => setScreen("home")} />}
      {screen === "nurse"     && <NurseScreen     profile={profile} onBack={() => setScreen("home")} onAlert={addAlert} />}
      {screen === "caregiver" && <CaregiverScreen alerts={alerts} setAlerts={setAlerts} onBack={() => setScreen("home")} />}
    </div>
  );
}

// ─── HOME ─────────────────────────────────────────────────────
function HomeScreen({ profile, unread, onSetup, onStart, onCaregiver }: {
  profile: Profile; unread: number;
  onSetup: () => void; onStart: () => void; onCaregiver: () => void;
}) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24,
      background: "radial-gradient(ellipse 80% 60% at 50% 30%, rgba(109,40,217,0.18) 0%, transparent 70%)" }}>
      <div style={{ maxWidth: 380, width: "100%", textAlign: "center" }}>
        <div style={{ width: 88, height: 88, borderRadius: "50%", background: "rgba(139,92,246,0.15)",
          border: "2px solid rgba(139,92,246,0.35)", display: "flex", alignItems: "center", justifyContent: "center",
          margin: "0 auto 20px", boxShadow: "0 0 40px rgba(139,92,246,0.2)" }}>
          <span style={{ fontSize: 38 }}>🩺</span>
        </div>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: 4, color: "#8b5cf6", textTransform: "uppercase", marginBottom: 6 }}>AI Companion</p>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: "0 0 10px", letterSpacing: "-1px" }}>
          AitneMed<span style={{ color: "#8b5cf6" }}>.ai</span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15, margin: "0 0 40px", fontStyle: "italic", lineHeight: 1.6 }}>
          Speaking their language,<br />knowing their story.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 32 }}>
          <button style={btn.primary} onClick={onStart}>
            <span style={{ fontSize: 20 }}>▶</span>
            <span>Start Session{profile.name ? ` with ${profile.name}` : ""}</span>
          </button>
          <button style={btn.secondary} onClick={onSetup}>⚙️&nbsp; Family Setup</button>
          <div style={{ position: "relative", display: "inline-block" }}>
            <button style={{ ...btn.secondary, width: "100%" }} onClick={onCaregiver}>
              🩺&nbsp; Caregiver Dashboard
            </button>
            {unread > 0 && (
              <span style={{ position: "absolute", top: -6, right: -6, background: "#ef4444", color: "#fff",
                borderRadius: "50%", width: 22, height: 22, fontSize: 11, fontWeight: 700,
                display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1 }}>
                {unread}
              </span>
            )}
          </div>
        </div>
        <p style={{ color: "rgba(255,255,255,0.15)", fontSize: 11 }}>Unheard Voices · LancerHacks IX · 2026</p>
      </div>
    </div>
  );
}

// ─── SETUP ────────────────────────────────────────────────────
function SetupScreen({ profile, setProfile, onBack }: {
  profile: Profile; setProfile: (p: Profile) => void; onBack: () => void;
}) {
  const [recording, setRecording]   = useState(false);
  const [cloneStatus, setCloneStatus] = useState<"idle"|"recording"|"uploading"|"done"|"error">("idle");
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRef  = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);

  const set = (k: keyof Profile) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setProfile({ ...profile, [k]: e.target.value });

  async function startRecording() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
    chunksRef.current = [];
    mr.ondataavailable = e => chunksRef.current.push(e.data);
    mr.start(250);
    mediaRef.current = stream as unknown as MediaRecorder;
    (mediaRef as any).current = mr;
    setRecording(true);
    setCloneStatus("recording");
    setRecordSeconds(0);
    timerRef.current = setInterval(() => setRecordSeconds(s => s + 1), 1000);
  }

  async function stopAndClone() {
    if (timerRef.current) clearInterval(timerRef.current);
    const mr = (mediaRef as any).current as MediaRecorder;
    mr.stop();
    mr.stream.getTracks().forEach((t: MediaStreamTrack) => t.stop());
    setRecording(false);
    setCloneStatus("uploading");

    await new Promise(r => setTimeout(r, 300));
    const blob = new Blob(chunksRef.current, { type: "audio/webm" });
    const form = new FormData();
    form.append("audio", blob, "voice.webm");
    form.append("name", `${profile.name || "Loved One"} Voice`);

    try {
      const res  = await fetch("/api/clone-voice", { method: "POST", body: form });
      const data = await res.json();
      if (data.voiceId) {
        setProfile({ ...profile, clonedVoiceId: data.voiceId, clonedVoiceName: `${profile.name || "Loved One"} Voice` });
        setCloneStatus("done");
      } else {
        setCloneStatus("error");
      }
    } catch {
      setCloneStatus("error");
    }
  }

  const cloneLabel = {
    idle:      "🎙 Record Voice Sample",
    recording: `⏹ Stop Recording (${recordSeconds}s)`,
    uploading: "⏳ Cloning voice…",
    done:      "✅ Voice cloned!",
    error:     "❌ Failed — try again",
  }[cloneStatus];

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "28px 16px 48px", background: BG }}>
      <div style={card}>
        <button style={backBtn} onClick={onBack}>← Back</button>
        <h2 style={cardTitle}>Family Setup</h2>
        <p style={cardSub}>Tell us about your loved one so the AI nurse can speak personally to them.</p>

        <label style={lbl}>Patient&apos;s Name</label>
        <input style={inp} placeholder="e.g. Lola Rosa" value={profile.name} onChange={set("name")} />

        <label style={lbl}>AI Nurse&apos;s Name</label>
        <input style={inp} placeholder="e.g. Nurse Aia" value={profile.nurseName} onChange={set("nurseName")} />

        <label style={lbl}>Preferred Language</label>
        <select style={inp} value={profile.language} onChange={set("language")}>
          {LANGUAGES.map(l => <option key={l}>{l}</option>)}
        </select>

        <label style={lbl}>Life Story &amp; Personality</label>
        <textarea style={ta}
          placeholder="Share memories, family names, hometown, hobbies, career, phrases they love, their humor. The more detail, the more personal the AI feels."
          value={profile.story} onChange={set("story")} />

        <label style={lbl}>Medications <span style={{ color: "rgba(255,255,255,0.3)", fontWeight: 400 }}>(name, dose, schedule)</span></label>
        <textarea style={{ ...ta, height: 80 }}
          placeholder="e.g. Lisinopril 10mg every morning. Metformin 500mg with lunch and dinner."
          value={profile.medications} onChange={set("medications")} />

        <label style={lbl}>Today&apos;s Reminders <span style={{ color: "rgba(255,255,255,0.3)", fontWeight: 400 }}>(meals, visits, appointments)</span></label>
        <textarea style={{ ...ta, height: 72 }}
          placeholder="e.g. Lunch at noon. Daughter Maria visits at 5pm."
          value={profile.reminders} onChange={set("reminders")} />

        {/* Voice cloning */}
        <div style={{ marginTop: 28, borderTop: "1px solid rgba(139,92,246,0.2)", paddingTop: 24 }}>
          <label style={{ ...lbl, marginTop: 0 }}>Clone a Loved One&apos;s Voice <span style={{ color: "#8b5cf6", fontWeight: 400, fontSize: 12 }}>optional</span></label>
          <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, marginBottom: 14, lineHeight: 1.5 }}>
            Record 30–60 seconds of a family member speaking clearly. The AI will speak in their voice during sessions.
          </p>

          {profile.clonedVoiceId && cloneStatus !== "error" ? (
            <div style={{ background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.3)", borderRadius: 12, padding: "12px 16px", marginBottom: 12 }}>
              <p style={{ color: "#c4b5fd", fontSize: 14, margin: 0 }}>✅ <strong>{profile.clonedVoiceName}</strong> is active</p>
              <button style={{ ...backBtn, marginTop: 8, color: "#f87171" }}
                onClick={() => { setProfile({ ...profile, clonedVoiceId: "", clonedVoiceName: "" }); setCloneStatus("idle"); }}>
                Remove voice
              </button>
            </div>
          ) : (
            <button
              style={{ ...saveBtn, background: recording ? "rgba(220,38,38,0.8)" : "rgba(139,92,246,0.25)",
                border: "1px solid rgba(139,92,246,0.4)", marginTop: 0,
                opacity: cloneStatus === "uploading" ? 0.6 : 1,
                cursor: cloneStatus === "uploading" ? "default" : "pointer" }}
              disabled={cloneStatus === "uploading"}
              onClick={recording ? stopAndClone : startRecording}>
              {cloneLabel}
            </button>
          )}
          {cloneStatus === "recording" && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", display: "inline-block",
                animation: "pulse 1s infinite" }} />
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 13 }}>Recording… speak naturally for at least 30 seconds</span>
            </div>
          )}
        </div>

        <button style={saveBtn} onClick={onBack}>Save &amp; Return →</button>
      </div>
    </div>
  );
}

// ─── NURSE SCREEN ─────────────────────────────────────────────
function NurseScreen({ profile, onBack, onAlert }: {
  profile: Profile; onBack: () => void; onAlert: (t: AlertType) => void;
}) {
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([]);
  const [status,   setStatus]   = useState<NurseStatus>("thinking");
  const [input,    setInput]    = useState("");
  const [listening, setListening] = useState(false);
  const [liveText,  setLiveText]  = useState("");
  const [banner,    setBanner]    = useState<{ type: AlertType; msg: string } | null>(null);

  const recRef     = useRef<any>(null);
  const bottomRef  = useRef<HTMLDivElement>(null);
  const historyRef = useRef<{ role: string; content: string }[]>([]);
  const liveRef    = useRef("");
  const startedRef = useRef(false);

  // pick voice: cloned voice if available, else language-matched
  const voiceId = profile.clonedVoiceId || VOICE_BY_LANGUAGE[profile.language] || VOICE_BY_LANGUAGE["English"];

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    startTurn([], true);
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, liveText]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 9000);
    return () => clearTimeout(t);
  }, [banner]);

  async function startTurn(history: { role: string; content: string }[], isOpening = false) {
    setStatus("thinking");
    const msgs = isOpening
      ? [{ role: "user", content: `Begin the session. Greet ${profile.name || "the patient"} warmly and start your check-in.` }]
      : history;

    let raw: string;
    try { raw = await callAI(buildPrompt(profile), msgs); }
    catch {
      setMessages(m => [...m, { role: "nurse", text: "⚠️ Could not connect to AI. Please try again." }]);
      setStatus("idle"); return;
    }
    if (!raw) { setStatus("idle"); return; }

    const { text, alert } = parseAlert(raw);
    if (alert) {
      onAlert(alert);
      setBanner({ type: alert, msg: ALERT_INFO[alert].msg });
    }

    setMessages(m => [...m, { role: "nurse", text }]);
    const updated = isOpening
      ? [{ role: "user", content: `Begin the session. Greet ${profile.name || "the patient"} warmly and start your check-in.` }, { role: "assistant", content: text }]
      : [...history, { role: "assistant", content: text }];
    historyRef.current = updated;

    await speakText(text, profile.language, voiceId, () => setStatus("speaking"), () => setStatus("listening"));
  }

  async function handleReply(raw: string) {
    if (!raw.trim()) return;
    setLiveText(""); liveRef.current = ""; setInput("");
    setMessages(m => [...m, { role: "patient", text: raw }]);
    setStatus("thinking");
    const updated = [...historyRef.current, { role: "user", content: `[Patient said, possibly unclear]: "${raw}"` }];
    historyRef.current = updated;
    await startTurn(updated);
  }

  function startListening() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert("Use Chrome for voice input."); return; }
    const rec = new SR();
    rec.lang = STT_LANG[profile.language] ?? "en-US";
    rec.continuous = false; rec.interimResults = true;
    rec.onresult = (e: SpeechRecognitionEvent) => {
      const t = Array.from(e.results).map(r => r[0].transcript).join(" ");
      setLiveText(t); liveRef.current = t;
    };
    rec.onend = () => { setListening(false); if (liveRef.current.trim()) handleReply(liveRef.current); };
    rec.onerror = () => setListening(false);
    rec.start(); recRef.current = rec; setListening(true);
  }

  function stopListening() { recRef.current?.stop(); setListening(false); }

  const canRespond = status === "listening" || status === "idle";
  const statusLabel: Record<NurseStatus, string> = {
    thinking:  `${profile.nurseName || "Nurse Aia"} is thinking…`,
    speaking:  `${profile.nurseName || "Nurse Aia"} is speaking…`,
    listening: "Your turn to respond",
    idle: "",
  };
  const statusColor: Record<NurseStatus, string> = {
    thinking: "#fbbf24", speaking: "#34d399", listening: "#60a5fa", idle: "rgba(255,255,255,0.2)",
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: BG }}>

      {/* Alert banner */}
      {banner && (
        <div style={{ background: ALERT_INFO[banner.type].bg, borderBottom: `1px solid ${ALERT_INFO[banner.type].color}`,
          padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ color: "#fff", fontSize: 14, fontWeight: 600 }}>
            {ALERT_INFO[banner.type].label} — {profile.name || "Patient"} {banner.msg} — caregiver notified
          </span>
          <button onClick={() => setBanner(null)}
            style={{ background: "none", border: "none", color: "rgba(255,255,255,0.6)", cursor: "pointer", fontSize: 18 }}>✕</button>
        </div>
      )}

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px",
        borderBottom: "1px solid rgba(139,92,246,0.15)", background: "rgba(0,0,0,0.2)" }}>
        <button onClick={onBack}
          style={{ background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.25)", color: "rgba(255,255,255,0.7)",
            borderRadius: 10, padding: "6px 14px", cursor: "pointer", fontSize: 13 }}>← End</button>
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ fontSize: 28 }}>{status === "speaking" ? "🔊" : "🩺"}</div>
          <div>
            <div style={{ color: "#fff", fontWeight: 700, fontSize: 16 }}>{profile.nurseName || "Nurse Aia"}</div>
            <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 12 }}>
              caring for {profile.name || "your loved one"} · {profile.language}
              {profile.clonedVoiceId && <span style={{ color: "#8b5cf6", marginLeft: 6 }}>· cloned voice</span>}
            </div>
          </div>
        </div>
        <div style={{ width: 10, height: 10, borderRadius: "50%", background: statusColor[status],
          boxShadow: `0 0 8px ${statusColor[status]}` }} />
      </div>

      {/* Status bar */}
      <div style={{ padding: "7px 18px", background: "rgba(0,0,0,0.25)", display: "flex", alignItems: "center", gap: 8, minHeight: 32 }}>
        <div style={{ width: 7, height: 7, borderRadius: "50%", background: statusColor[status], flexShrink: 0 }} />
        <span style={{ color: "rgba(255,255,255,0.45)", fontSize: 13, fontStyle: "italic", flex: 1 }}>{statusLabel[status]}</span>
        {status === "speaking" && <span style={{ color: "#8b5cf6", letterSpacing: 3, fontSize: 11 }}>▁▂▄▆▄▂▁</span>}
      </div>

      {/* Chat */}
      <div style={{ flex: 1, overflowY: "auto", padding: "18px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-end", gap: 8,
            maxWidth: "82%", alignSelf: msg.role === "patient" ? "flex-end" : "flex-start" }}>
            {msg.role === "nurse" && <span style={{ fontSize: 22, flexShrink: 0 }}>🩺</span>}
            <div style={msg.role === "nurse" ? nurseBubble : patientBubble}>{msg.text}</div>
            {msg.role === "patient" && <span style={{ fontSize: 22, flexShrink: 0 }}>🧓</span>}
          </div>
        ))}
        {liveText && (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, maxWidth: "82%", alignSelf: "flex-end" }}>
            <div style={{ ...patientBubble, opacity: 0.5, fontStyle: "italic" }}>{liveText}…</div>
            <span style={{ fontSize: 22, flexShrink: 0 }}>🧓</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div style={{ display: "flex", gap: 8, padding: "12px 16px 24px",
        borderTop: "1px solid rgba(139,92,246,0.15)", background: "rgba(0,0,0,0.25)" }}>
        <button onClick={listening ? stopListening : canRespond ? startListening : undefined}
          style={{ width: 48, height: 48, borderRadius: 12, border: "none", cursor: canRespond ? "pointer" : "default",
            background: listening ? "rgba(220,38,38,0.8)" : "rgba(139,92,246,0.25)",
            color: "#fff", fontSize: 20, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
            opacity: !canRespond && !listening ? 0.35 : 1,
            boxShadow: listening ? "0 0 0 4px rgba(220,38,38,0.25)" : "none" }}>
          {listening ? "⏹" : "🎙"}
        </button>
        <input style={{ flex: 1, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(139,92,246,0.2)",
          borderRadius: 12, padding: "10px 14px", color: "#fff", fontSize: 15, fontFamily: "inherit", outline: "none" }}
          placeholder={canRespond ? "Type a response…" : "Waiting…"}
          value={input} disabled={!canRespond}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && input.trim() && canRespond) handleReply(input); }} />
        <button onClick={() => canRespond && input.trim() && handleReply(input)}
          style={{ background: "linear-gradient(135deg,#7c3aed,#6d28d9)", color: "#fff", border: "none",
            borderRadius: 12, padding: "10px 18px", fontSize: 18, cursor: "pointer", flexShrink: 0,
            opacity: canRespond && input.trim() ? 1 : 0.3 }}>→</button>
      </div>
    </div>
  );
}

// ─── CAREGIVER DASHBOARD ──────────────────────────────────────
function CaregiverScreen({ alerts, setAlerts, onBack }: {
  alerts: CareAlert[]; setAlerts: React.Dispatch<React.SetStateAction<CareAlert[]>>; onBack: () => void;
}) {
  const unread  = alerts.filter(a => !a.read).length;
  const markAll = () => setAlerts(a => a.map(x => ({ ...x, read: true })));
  const dismiss = (id: number) => setAlerts(a => a.filter(x => x.id !== id));
  const markOne = (id: number) => setAlerts(a => a.map(x => x.id === id ? { ...x, read: true } : x));

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "28px 16px 48px", background: BG }}>
      <div style={{ ...card, maxWidth: 560 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <button style={backBtn} onClick={onBack}>← Back</button>
          {unread > 0 && (
            <button onClick={markAll}
              style={{ background: "rgba(139,92,246,0.2)", border: "1px solid rgba(139,92,246,0.3)",
                color: "#c4b5fd", borderRadius: 8, padding: "5px 14px", fontSize: 13, cursor: "pointer" }}>
              Mark all read
            </button>
          )}
        </div>
        <h2 style={cardTitle}>Caregiver Dashboard</h2>
        <p style={cardSub}>Real-time alerts from the patient session.</p>

        {alerts.length === 0 ? (
          <div style={{ textAlign: "center", padding: "50px 0" }}>
            <span style={{ fontSize: 40 }}>✅</span>
            <p style={{ color: "rgba(255,255,255,0.3)", marginTop: 12 }}>No alerts yet. Session alerts appear here.</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
            {alerts.map(alert => {
              const info = ALERT_INFO[alert.type];
              return (
                <div key={alert.id} style={{ background: alert.read ? "rgba(255,255,255,0.03)" : info.bg,
                  border: `1px solid ${info.color}40`, borderLeft: `3px solid ${info.color}`,
                  borderRadius: 12, padding: "14px 16px", opacity: alert.read ? 0.6 : 1,
                  transition: "opacity 0.2s" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ background: `${info.color}30`, color: info.color, borderRadius: 6,
                      padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>{info.label}</span>
                    <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12 }}>{alert.time}</span>
                  </div>
                  <p style={{ color: "#e2e8f0", fontSize: 14, margin: "0 0 10px", fontWeight: 500 }}>{alert.message}</p>
                  <div style={{ display: "flex", gap: 8 }}>
                    {!alert.read && (
                      <button onClick={() => markOne(alert.id)}
                        style={{ background: "rgba(139,92,246,0.2)", border: "1px solid rgba(139,92,246,0.3)",
                          color: "#c4b5fd", borderRadius: 6, padding: "4px 12px", fontSize: 12, cursor: "pointer" }}>
                        Mark read
                      </button>
                    )}
                    <button onClick={() => dismiss(alert.id)}
                      style={{ background: "rgba(220,38,38,0.15)", border: "1px solid rgba(220,38,38,0.3)",
                        color: "#fca5a5", borderRadius: 6, padding: "4px 12px", fontSize: 12, cursor: "pointer" }}>
                      Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Design tokens ────────────────────────────────────────────
const BG = "#0d0818";

const card: React.CSSProperties = {
  maxWidth: 500, width: "100%",
  background: "rgba(88,28,135,0.1)",
  border: "1px solid rgba(139,92,246,0.18)",
  borderRadius: 20, padding: "28px 26px",
  boxShadow: "0 8px 48px rgba(0,0,0,0.4)",
};
const cardTitle: React.CSSProperties = { color: "#fff", fontSize: 22, fontWeight: 700, margin: "0 0 4px" };
const cardSub:   React.CSSProperties = { color: "rgba(255,255,255,0.35)", fontSize: 14, margin: "0 0 20px", lineHeight: 1.5 };
const backBtn:   React.CSSProperties = { background: "none", border: "none", color: "#8b5cf6", cursor: "pointer", fontSize: 14, padding: 0, marginBottom: 14 };
const lbl:       React.CSSProperties = { display: "block", color: "rgba(255,255,255,0.7)", fontWeight: 600, fontSize: 13, marginBottom: 6, marginTop: 18 };
const inp:       React.CSSProperties = { width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(139,92,246,0.25)", borderRadius: 10, padding: "10px 13px", fontSize: 15, color: "#fff", fontFamily: "inherit", outline: "none" };
const ta:        React.CSSProperties = { ...inp, height: 110, resize: "vertical", lineHeight: 1.5 };
const saveBtn:   React.CSSProperties = { marginTop: 28, width: "100%", background: "linear-gradient(135deg,#7c3aed,#6d28d9)", color: "#fff", border: "none", borderRadius: 12, padding: "14px", fontSize: 16, fontWeight: 700, cursor: "pointer" };

const nurseBubble:  React.CSSProperties = { background: "rgba(109,40,217,0.22)", border: "1px solid rgba(139,92,246,0.25)", borderRadius: "18px 18px 18px 4px", padding: "13px 16px", color: "#ede9fe", fontSize: 17, lineHeight: 1.6 };
const patientBubble: React.CSSProperties = { background: "rgba(255,255,255,0.09)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "18px 18px 4px 18px", padding: "13px 16px", color: "rgba(255,255,255,0.88)", fontSize: 17, lineHeight: 1.6 };

const btn = {
  primary:   { background: "linear-gradient(135deg,#7c3aed,#6d28d9)", color: "#fff", border: "none", borderRadius: 14, padding: "18px 24px", fontSize: 17, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, boxShadow: "0 4px 24px rgba(109,40,217,0.4)", width: "100%" } as React.CSSProperties,
  secondary: { background: "rgba(139,92,246,0.1)", color: "rgba(255,255,255,0.75)", border: "1px solid rgba(139,92,246,0.25)", borderRadius: 14, padding: "14px", fontSize: 15, cursor: "pointer", width: "100%" } as React.CSSProperties,
};
