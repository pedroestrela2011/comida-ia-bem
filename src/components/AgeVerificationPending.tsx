import { Link } from "react-router-dom";
import { Mail, ShieldAlert } from "lucide-react";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/data/contact";

export function AgeVerificationPending({ status }: { status?: string | null }) {
  const rejected = status === "rejected";
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 py-10">
      <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 text-center space-y-4">
        <ShieldAlert className="h-12 w-12 text-primary mx-auto" />
        <h1 className="text-2xl font-display font-bold text-foreground">
          {rejected ? "Não foi possível confirmar sua idade" : "Confirmação de idade necessária"}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {rejected
            ? "A revisão não confirmou a idade desta conta. Entre em contato com o suporte para orientar a próxima etapa."
            : "Para proteger contas de menores e dados de saúde, um administrador precisa confirmar sua data de nascimento. Até lá, o período de teste, a contratação e a personalização com dados de saúde permanecem bloqueados."}
        </p>
        <a href={SUPPORT_MAILTO} className="inline-flex items-center justify-center gap-2 text-sm text-primary underline underline-offset-4">
          <Mail className="h-4 w-4" />
          Falar com o suporte ({SUPPORT_EMAIL})
        </a>
        <div>
          <Link to="/" className="text-sm text-muted-foreground hover:text-primary">Voltar ao início</Link>
        </div>
      </div>
    </div>
  );
}
