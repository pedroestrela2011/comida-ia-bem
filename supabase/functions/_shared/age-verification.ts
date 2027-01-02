export type AgeVerificationRow = {
  status?: string | null;
  verified_birth_date?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
};

// Calculates an age only from a complete, valid UTC calendar date.
export function calculateValidatedAge(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const birthDate = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== value) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const birthdayHasNotOccurred = today.getUTCMonth() < birthDate.getUTCMonth()
    || (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate());
  if (birthdayHasNotOccurred) age--;
  return age >= 0 ? age : null;
}

export function approvedBirthDate(row: AgeVerificationRow | null | undefined, userId: string): string | null {
  if (!row || row.status !== "approved" || !row.verified_birth_date || !row.reviewed_by || row.reviewed_by === userId || !row.reviewed_at) {
    return null;
  }
  return calculateValidatedAge(row.verified_birth_date) === null ? null : row.verified_birth_date;
}

export function readAgeVerification(client: any, userId: string) {
  return client
    .from("age_verifications")
    .select("status,verified_birth_date,reviewed_by,reviewed_at")
    .eq("user_id", userId)
    .maybeSingle();
}
