/**
 * Zod validation schemas for all API routes.
 */

import { z } from "zod";

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const RegisterSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

// ─── Patient Profile ──────────────────────────────────────────────────────────

const LifeStoryMemorySchema = z.object({
  description: z.string(),
  people: z.array(z.string()).optional(),
  places: z.array(z.string()).optional(),
  sensory_cues: z.array(z.string()).optional(),
  comfort_phrases: z.array(z.string()).optional(),
});

const MedicationSchema = z.object({
  name: z.string().min(1),
  dosage: z.string().default(""),
  frequency: z.string().default(""),
  notes: z.string().optional(),
});

const EmergencyContactSchema = z.object({
  name: z.string().default(""),
  relationship: z.string().default(""),
  phone: z.string().default(""),
});

export const PatientProfileSchema = z.object({
  patientName: z.string().min(1, "Patient name is required"),
  preferredName: z.string().min(1, "Preferred name is required"),
  age: z.number().int().min(1).max(120),
  primaryLanguage: z.string().min(1),
  secondaryLanguages: z.array(z.string()).default([]),
  staffVoiceId: z.string().default("21m00Tcm4TlvDq8ikWAM"),
  diagnosis: z.array(z.string()).default([]),
  knownTriggers: z.array(z.string()).default([]),
  comfortTopics: z.array(z.string()).default([]),
  lifeStory: z.record(LifeStoryMemorySchema).default({}),
  medications: z.array(MedicationSchema).default([]),
  emergencyContact: EmergencyContactSchema.default({}),
  medicalHistory: z.string().default(""),
  behavioralNotes: z.string().default(""),
});

// ─── Reminder ─────────────────────────────────────────────────────────────────

export const CreateReminderSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().default(""),
  category: z
    .enum(["medication", "birthday", "appointment", "shopping", "general"])
    .default("general"),
  dueDate: z.string().min(1, "Due date is required"), // ISO string, coerced to DateTime in route
  timeOfDay: z.string().default(""),
  recurring: z.boolean().default(false),
});

// ─── API Routes ───────────────────────────────────────────────────────────────

export const ChatRequestSchema = z.object({
  transcript: z.string().min(1, "transcript is required"),
  patientId: z.string().optional(),
});

export const TTSRequestSchema = z.object({
  text: z.string().min(1).max(2500),
  voice_id: z.string().optional(),
  language_code: z.string().optional(),
});

// ─── Chat Response from LLM ───────────────────────────────────────────────────

export const ChatResponseSchema = z.object({
  patient_response: z.string(),
  caregiver_summary: z.string(),
  voice_id: z.string(),
  stress_level: z.enum(["low", "medium", "high"]),
  sundowning_detected: z.boolean(),
  matched_memory_key: z.string().optional(),
  care_alert: z
    .enum(["water", "medication", "bathroom", "distress", "urgent"])
    .nullable()
    .optional(),
});
