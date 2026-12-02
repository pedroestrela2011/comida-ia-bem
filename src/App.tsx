import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Index from "./pages/Index";
import Cadastro from "./pages/Cadastro";
import OnboardingSaude from "./pages/OnboardingSaude";
import EscolherPlano from "./pages/EscolherPlano";
import ResponsavelContratar from "./pages/ResponsavelContratar";
import ResponsavelAutorizarSaude from "./pages/ResponsavelAutorizarSaude";
import Login from "./pages/Login";
import RecuperarSenha from "./pages/RecuperarSenha";
import ResetSenha from "./pages/ResetSenha";
import VerificarEmail from "./pages/VerificarEmail";
import CheckoutSucesso from "./pages/CheckoutSucesso";
import Planos from "./pages/Planos";
import Termos from "./pages/Termos";
import Suporte from "./pages/Suporte";
import TermosServico from "./pages/TermosServico";
import Privacidade from "./pages/Privacidade";
import AvisoMedico from "./pages/AvisoMedico";
import NotFound from "./pages/NotFound";
import DashboardLayout from "./layouts/DashboardLayout";
import Cardapio from "./pages/dashboard/Cardapio";
import Receitas from "./pages/dashboard/Receitas";
import Chat from "./pages/dashboard/Chat";
import Configuracoes from "./pages/dashboard/Configuracoes";
import ModoEsporte from "./pages/dashboard/ModoEsporte";
import Progresso from "./pages/dashboard/Progresso";
import AnalisadorPrato from "./pages/dashboard/AnalisadorPrato";
import ScoreDiario from "./pages/dashboard/ScoreDiario";
import Conquistas from "./pages/dashboard/Conquistas";
import Favoritos from "./pages/dashboard/Favoritos";
import AdaptadorDieta from "./pages/dashboard/AdaptadorDieta";
import Jornada from "./pages/dashboard/Jornada";
import Inicio from "./pages/dashboard/Inicio";
import HistoricoSemanal from "./pages/dashboard/HistoricoSemanal";

import Admin from "./pages/dashboard/Admin";
import { PlanGate } from "./components/dashboard/PlanGate";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 min — instant back-navigation
      gcTime: 1000 * 60 * 30, // 30 min in-memory cache
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      retry: 1,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/cadastro" element={<Cadastro />} />
          <Route path="/onboarding-saude" element={<OnboardingSaude />} />
          <Route path="/escolher-plano" element={<EscolherPlano />} />
          <Route path="/responsavel/contratar" element={<ResponsavelContratar />} />
          <Route path="/responsavel/autorizar-saude" element={<ResponsavelAutorizarSaude />} />
          <Route path="/login" element={<Login />} />
          <Route path="/recuperar-senha" element={<RecuperarSenha />} />
          <Route path="/reset-password" element={<ResetSenha />} />
          <Route path="/verificar-email" element={<VerificarEmail />} />
          <Route path="/planos" element={<Planos />} />
          <Route path="/checkout/sucesso" element={<CheckoutSucesso />} />
          <Route path="/termos" element={<Termos />} />
          <Route path="/suporte" element={<Suporte />} />
          <Route path="/termos-de-servico" element={<TermosServico />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/aviso-medico" element={<AvisoMedico />} />
          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route index element={<Navigate to="inicio" replace />} />
            <Route path="inicio" element={<Inicio />} />
            <Route path="historico-semanal" element={<HistoricoSemanal />} />
            <Route path="cardapio" element={<Cardapio />} />

            <Route path="modo-esporte" element={<PlanGate feature="modoEsporte" requiredPlan="Equilíbrio"><ModoEsporte /></PlanGate>} />
            <Route path="analisador-prato" element={<PlanGate feature="analisadorPrato" requiredPlan="Essencial"><AnalisadorPrato /></PlanGate>} />
            <Route path="progresso" element={<PlanGate feature="progresso" requiredPlan="Equilíbrio"><Progresso /></PlanGate>} />
            <Route path="receitas" element={<PlanGate feature="receitas" requiredPlan="Essencial"><Receitas /></PlanGate>} />
            <Route path="chat" element={<PlanGate feature="chat" requiredPlan="Essencial"><Chat /></PlanGate>} />

            <Route path="configuracoes" element={<Configuracoes />} />
            <Route path="score" element={<PlanGate feature="scoreDiario" requiredPlan="Performance"><ScoreDiario /></PlanGate>} />
            <Route path="conquistas" element={<PlanGate feature="conquistas" requiredPlan="Performance"><Conquistas /></PlanGate>} />
            <Route path="favoritos" element={<Favoritos />} />
            <Route path="adaptador-dieta" element={<PlanGate feature="adaptadorDieta" requiredPlan="Equilíbrio"><AdaptadorDieta /></PlanGate>} />
            <Route path="jornada" element={<Jornada />} />
            
            
            <Route path="admin" element={<Admin />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
