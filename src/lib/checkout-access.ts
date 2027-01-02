import { calculateAge, canCheckoutDirectly, requiresAdultCheckout } from "@/lib/account-age";
import { approvedBirthDate, getOwnAgeVerification } from "@/lib/age-verification";

export function checkoutAccess(birthDate: string | null, today = new Date()) {
  const age = birthDate ? calculateAge(birthDate, today) : null;
  if (canCheckoutDirectly(age)) return "direct";
  if (requiresAdultCheckout(age)) return "guardian";
  return "invalid";
}

export async function checkCheckoutAccess() {
  const { user, verification, error } = await getOwnAgeVerification();
  if (error || !user) throw new Error("Entre na sua conta para contratar um plano.");
  const birthDate = approvedBirthDate(verification, user.id);
  const access = checkoutAccess(birthDate);
  if (access === "invalid") {
    throw new Error(verification?.status === "approved"
      ? "Não foi possível validar a data de nascimento confirmada. Fale com o suporte."
      : "Sua idade precisa ser confirmada por um administrador antes de contratar um plano.");
  }
  return access;
}

export async function checkoutErrorMessage(error: unknown): Promise<string> {
  if (error && typeof error === "object" && "context" in error && error.context instanceof Response) {
    const body = await error.context.clone().json().catch(() => null);
    if (typeof body?.error === "string") return body.error;
  }
  return error instanceof Error ? error.message : "Não foi possível iniciar o pagamento. Tente novamente.";
}
