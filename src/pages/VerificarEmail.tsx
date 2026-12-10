import { checkCheckoutAccess, checkoutErrorMessage } from "@/lib/checkout-access";
import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Mail, CheckCircle, CreditCard } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PLAN_CONFIG, PlanType } from "@/contexts/SubscriptionContext";

const VerificarEmail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const state = (location.state as { email?: string; plano?: PlanType; skipCheckout?: boolean; flow?: string; redirect?: string }) || {};
  const query = new URLSearchParams(location.search);
  const guardianFlow = state.flow === "guardian" || query.get("flow") === "guardian";
  const requestedReturn = state.redirect || query.get("redirect");
  const safeReturn = requestedReturn && requestedReturn.startsWith("/") && !requestedReturn.startsWith("//")
    ? requestedReturn
    : null;
  const onboardingFlow = !guardianFlow && (state.flow === "onboarding" || query.get("flow") === "onboarding");
  const email = state.email || "";
  const planoFromState = state.plano;
  const skipCheckout = state.skipCheckout === true;
  const [resending, setResending] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  // Listen for auth state changes (user clicks link and gets verified)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_IN" && session) {
        setRedirecting(true);

        if (guardianFlow) {
          toast({ title: "Email verificado!", description: "Continue a autorização do adolescente." });
          navigate(safeReturn || "/dashboard", { replace: true });
          return;
        }

        if (onboardingFlow) {
          toast({ title: "Email verificado!", description: "Continue seu cadastro." });
          navigate("/onboarding-saude", { replace: true });
          return;
        }

        if (skipCheckout) {
          toast({ title: "Email verificado!", description: "Bem-vindo ao ComaFacil." });
          navigate("/dashboard");
          return;
        }

        toast({ title: "Email verificado!", description: "Abrindo o pagamento..." });

        // Get the plan: prefer state, fallback to user metadata
        const plano = (planoFromState ||
          (session.user.user_metadata?.plano as PlanType) ||
          "essencial") as keyof typeof PLAN_CONFIG;
        const priceId = PLAN_CONFIG[plano]?.price_id;

        if (priceId) {
          try {
            if (await checkCheckoutAccess() === "guardian") {
              navigate("/escolher-plano", { replace: true });
              return;
            }
            const { data, error } = await supabase.functions.invoke("create-checkout", {
              body: { priceId },
            });
            if (error) throw error;
            if (data?.url) {
              const win = window.open(data.url, "_blank", "noopener,noreferrer");
              if (!win) {
                if (window.top) {
                  window.top.location.href = data.url;
                } else {
                  window.location.href = data.url;
                }
              }
              navigate("/dashboard");
              return;
            }
          } catch (err) {
            toast({
              title: "Erro ao redirecionar para pagamento",
              description: await checkoutErrorMessage(err),
              variant: "destructive",
            });
          }
        }

        navigate("/dashboard");
      }
    });
    return () => subscription.unsubscribe();
  }, [navigate, toast, planoFromState, skipCheckout, onboardingFlow, guardianFlow, safeReturn]);

  const handleResend = async () => {
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({ type: "signup", email });
      if (error) throw error;
      toast({ title: "Email reenviado!", description: "Verifique sua caixa de entrada." });
    } catch (err: any) {
      toast({ title: "Erro ao reenviar", description: err.message, variant: "destructive" });
    } finally {
      setResending(false);
    }
  };

  const planLabel = planoFromState ? PLAN_CONFIG[planoFromState].label : null;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-md text-center">
        <Link
          to="/cadastro"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-8"
        >
          <ArrowLeft size={16} />
          Voltar ao cadastro
        </Link>

        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <Mail className="text-primary" size={28} />
        </div>

        <h2 className="text-2xl md:text-3xl font-display font-bold text-foreground mb-2">
          {redirecting ? "Redirecionando..." : "Verifique seu email"}
        </h2>
        <p className="text-muted-foreground mb-2">
          Enviamos um link de confirmação para
        </p>
        <p className="text-foreground font-medium mb-6">{email}</p>

        {planLabel && (
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-6 flex items-center gap-3 text-left">
            <CreditCard className="text-primary shrink-0" size={20} />
            <div>
              <p className="text-sm font-medium text-foreground">
                Plano {planLabel} selecionado
              </p>
              <p className="text-xs text-muted-foreground">
                Após confirmar o email, você irá direto para o pagamento.
              </p>
            </div>
          </div>
        )}

        <div className="bg-muted/50 rounded-lg p-4 mb-6 text-left space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle size={18} className="text-primary mt-0.5 shrink-0" />
            <p className="text-sm text-muted-foreground">Abra seu email e clique no link de confirmação</p>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle size={18} className="text-primary mt-0.5 shrink-0" />
            <p className="text-sm text-muted-foreground">
              {guardianFlow
                ? "Depois da confirmação, você voltará à página de autorização."
                : onboardingFlow
                  ? "Depois da confirmação, você poderá concluir o onboarding da sua conta."
                  : "Depois da confirmação, você poderá continuar para a próxima etapa."}
            </p>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle size={18} className="text-primary mt-0.5 shrink-0" />
            <p className="text-sm text-muted-foreground">Verifique também a pasta de spam</p>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          Não recebeu o email?{" "}
          <button
            onClick={handleResend}
            disabled={resending}
            className="text-primary font-medium hover:underline disabled:opacity-50"
          >
            {resending ? "Reenviando..." : "Reenviar"}
          </button>
        </p>

        <div className="mt-8 pt-6 border-t border-border">
          <button
            onClick={() => navigate("/dashboard")}
            className="text-sm text-muted-foreground hover:text-primary underline underline-offset-4"
          >
            Pular pagamento e entrar com plano gratuito
          </button>
          <p className="text-xs text-muted-foreground/80 mt-2">
            Você pode fazer upgrade a qualquer momento nas configurações.
          </p>
        </div>
      </div>
    </div>
  );
};

export default VerificarEmail;
