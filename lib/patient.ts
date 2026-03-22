/**
 * patient.ts — deprecated helper.
 *
 * Patient profiles are now stored in the database (Prisma) and loaded
 * per-user inside each API route via getServerSession + prisma.patientProfile.
 *
 * This file is kept as a stub so any legacy imports don't break during migration.
 */

export function getPatientProfile(_patientId?: string): never {
  throw new Error(
    "getPatientProfile() is deprecated. Load the patient profile from the database using prisma.patientProfile.findUnique({ where: { userId } })."
  );
}
