import { PanelLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";

function MenuToggle() {
  const { toggleSidebar } = useSidebar();
  return (
    <Button variant="ghost" size="sm" onClick={toggleSidebar} aria-label="Abrir ou fechar o menu" className="gap-2 px-2">
      <PanelLeft className="h-4 w-4" />
      <span className="text-sm font-medium">Menu</span>
    </Button>
  );
}
import { AppSidebar } from "@/components/AppSidebar";
import { ScoreReminders } from "@/components/dashboard/ScoreReminders";
import { PageTransition } from "@/components/PageTransition";
import { PremiumAssistant } from "@/components/dashboard/PremiumAssistant";

import { SubscriptionProvider, useSubscription } from "@/contexts/SubscriptionContext";
import { TrialExpired } from "@/components/dashboard/TrialExpired";
import { TrialBanner } from "@/components/dashboard/TrialBanner";
import { toast } from "@/hooks/use-toast";
import { useUserPlan } from "@/hooks/useUserPlan";
import { clearLocalAuthSession, isStaleAuthSessionError } from "@/lib/auth-session";
import { useAgeVerification } from "@/hooks/useAgeVerification";
import { AgeVerificationPending } from "@/components/AgeVerificationPending";

function DashboardShell() {
  const { trialExpired, loading } = useSubscription();
  const { isAdmin, loading: planLoading } = useUserPlan();
  const { isApproved, loading: ageLoading, status: ageStatus } = useAgeVerification();

  if (loading || planLoading || ageLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="animate-pulse text-primary text-lg">Carregando...</div>
      </div>
    );
  }

  if (!isAdmin && !isApproved) {
    return <AgeVerificationPending status={ageStatus} />;
  }

  if (trialExpired && !isAdmin) {
    return <TrialExpired />;
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <main className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center border-b border-border px-3 md:px-4 shrink-0">
            <MenuToggle />
          </header>
          <div className="flex-1 p-3 md:p-6 overflow-auto">
            <TrialBanner />
            <ScoreReminders />
            <PageTransition />
          </div>
        </main>
        <PremiumAssistant />
      </div>

    </SidebarProvider>
  );
}

// Module-level cache so that navigating between dashboard pages doesn't
// flash the "Carregando..." screen again after the first successful check.
let authCheckedOnce = false;

export default function DashboardLayout() {
  const navigate = useNavigate();
  const [authLoading, setAuthLoading] = useState(!authCheckedOnce);
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const checkout = searchParams.get("checkout");
    if (checkout === "success") {
      toast({ title: "Assinatura realizada com sucesso!", description: "Seu plano foi atualizado." });
    }
  }, [searchParams]);

  // Apply dark theme only inside the dashboard. Load instantly from
  // localStorage, then sync from the user's profile. Cleanup on unmount
  // ensures landing/public pages are never dark.
  useEffect(() => {
    const cached = localStorage.getItem("comafacil-tema");
    if (cached === "dark") {
      document.documentElement.classList.add("dark");
    }

    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data } = await supabase
          .from("profiles")
          .select("tema")
          .eq("user_id", user.id)
          .single();
        const tema = (data as any)?.tema;
        if (tema === "dark") {
          document.documentElement.classList.add("dark");
          localStorage.setItem("comafacil-tema", "dark");
        } else {
          document.documentElement.classList.remove("dark");
          localStorage.setItem("comafacil-tema", "light");
        }
      } catch {
        /* ignore */
      }
    })();

    return () => {
      document.documentElement.classList.remove("dark");
    };
  }, []);

  useEffect(() => {
    const redirectToLogin = async (showExpiredMessage = false) => {
      await clearLocalAuthSession();
      if (showExpiredMessage) {
        toast({
          title: "Sessão expirada",
          description: "Entre novamente para acessar o dashboard.",
        });
      }
      navigate("/login", { replace: true });
    };

    supabase.auth.getSession()
      .then(async ({ data: { session } }) => {
        if (!session) {
          await redirectToLogin();
          return;
        }

        const { data: { user }, error } = await supabase.auth.getUser();
        if (!user) {
          await redirectToLogin(Boolean(error && isStaleAuthSessionError(error)));
          return;
        }
        authCheckedOnce = true;
        setAuthLoading(false);
      })
      .catch(async (error) => {
        await redirectToLogin(isStaleAuthSessionError(error));
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate("/login", { replace: true });
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="animate-pulse text-primary text-lg">Carregando...</div>
      </div>
    );
  }

  return (
    <SubscriptionProvider>
      <DashboardShell />
    </SubscriptionProvider>
  );
}
