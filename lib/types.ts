/**
 * Shared TypeScript types for AitneMed.AI
 */

// ─── Recorder ─────────────────────────────────────────────────────────────────

export type RecorderState = "idle" | "recording" | "transcribing" | "error";

// ─── /api/stt ─────────────────────────────────────────────────────────────────

export interface STTResponse {
  transcript: string;
}

export interface STTErrorResponse {
  error: string;
}

// ─── /api/chat ────────────────────────────────────────────────────────────────

export type StressLevel = "low" | "medium" | "high";
export type CareAlert = "water" | "medication" | "bathroom" | "distress" | "urgent";

export interface ChatRequest {
  transcript: string;
  patientId?: string;
}

export interface ChatResponse {
  patient_response: string;
  caregiver_summary: string;
  voice_id: string;
  stress_level: StressLevel;
  sundowning_detected: boolean;
  matched_memory_key?: string;
  language_code?: string;
  tts_provider?: "elevenlabs" | "google";
  care_alert?: CareAlert | null;
}

export interface CareNotification {
  id: string;
  type: CareAlert;
  message: string;
  read: boolean;
  createdAt: string;
}

// ─── /api/tts ─────────────────────────────────────────────────────────────────

export interface TTSRequest {
  text: string;
  voice_id: string;
  language_code?: string;
}

// ─── Medication / Emergency Contact / Reminder ────────────────────────────────

export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  notes?: string;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface Reminder {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: "medication" | "birthday" | "appointment" | "shopping" | "general";
  dueDate: string;
  timeOfDay: string;
  recurring: boolean;
  active: boolean;
  createdAt: string;
}

// ─── Patient Profile ──────────────────────────────────────────────────────────

export interface LifeStoryMemory {
  description: string;
  people?: string[];
  places?: string[];
  sensory_cues?: string[];
  comfort_phrases?: string[];
}

export interface PatientProfile {
  id: string;
  userId: string;
  patientName: string;
  preferredName: string;
  age: number;
  primaryLanguage: string;
  secondaryLanguages: string[];
  lovedOneVoiceId: string | null;
  voiceLanguage: string | null;
  staffVoiceId: string;
  diagnosis: string[];
  knownTriggers: string[];
  comfortTopics: string[];
  lifeStory: Record<string, LifeStoryMemory>;
  medications: Medication[];
  emergencyContact: EmergencyContact;
  medicalHistory: string;
  behavioralNotes: string;
}

// ─── Conversation history ─────────────────────────────────────────────────────

export interface ConversationRecord {
  id: string;
  userId: string;
  transcript: string;
  patientResponse: string;
  caregiverSummary: string;
  stressLevel: StressLevel;
  sundowingDetected: boolean;
  matchedMemoryKey?: string;
  createdAt: string;
}
