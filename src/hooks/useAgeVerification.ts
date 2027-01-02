import { useCallback, useEffect, useState } from "react";
import { approvedBirthDate, AgeVerificationStatus, getOwnAgeVerification } from "@/lib/age-verification";

export function useAgeVerification() {
  const [status, setStatus] = useState<AgeVerificationStatus | null>(null);
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    const { user, verification, error } = await getOwnAgeVerification();
    if (error || !user) {
      setStatus(null);
      setBirthDate(null);
    } else {
      setStatus(verification?.status ?? "pending");
      setBirthDate(approvedBirthDate(verification, user.id));
    }
    setLoading(false);
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  return { status, birthDate, loading, isApproved: Boolean(birthDate), reload };
}
