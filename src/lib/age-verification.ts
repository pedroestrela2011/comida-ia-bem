import { supabase } from "@/integrations/supabase/client";
import { calculateAge } from "@/lib/account-age";

export type AgeVerificationStatus = "pending" | "approved" | "rejected";

export type AgeVerification = {
  status: AgeVerificationStatus;
  declared_birth_date: string | null;
  verified_birth_date: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
};

export async function getOwnAgeVerification() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { user: null, verification: null, error: authError };
  const { data, error } = await supabase
    .from("age_verifications")
    .select("status,declared_birth_date,verified_birth_date,reviewed_by,reviewed_at")
    .eq("user_id", user.id)
    .maybeSingle();
  return { user, verification: (data as AgeVerification | null), error };
}

export function approvedBirthDate(row: AgeVerification | null | undefined, userId: string): string | null {
  if (!row || row.status !== "approved" || !row.verified_birth_date || !row.reviewed_by || row.reviewed_by === userId || !row.reviewed_at) {
    return null;
  }
  return calculateAge(row.verified_birth_date) === null ? null : row.verified_birth_date;
}
