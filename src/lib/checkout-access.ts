import { supabase } from "@/integrations/supabase/client";
import { calculateAge, canCheckoutDirectly, requiresAdultCheckout } from "@/lib/account-age";

export function checkoutAccess(birthDate: string | null, today = new Date()) {
  const age = birthDate ? calculateAge(birthDate, today) : null;
  if (canCheckoutDirectly(age)) return "direct";
  if (requiresAdultCheckout(age)) return "guardian";
  return "invalid";
}

export async function checkCheckoutAccess() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Entre na sua conta para contratar um plano.");
  const { data, error } = await supabase.from("profiles")
    .select("data_nascimento").eq("user_id", user.id).maybeSingle();
  if (error) throw new Error("Não foi possível validar sua conta. Tente novamente.");
  const access = checkoutAccess(data?.data_nascimento ?? null);
  if (access === "invalid") {
    throw new Error("Não foi possível validar sua data de nascimento. Fale com o suporte para conferir os dados da conta.");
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
