import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  icon: string;
  category: "streak" | "score" | "acao";
  condition: (ctx: AchievementContext) => boolean;
}

interface AchievementContext {
  streak: number;
  totalAccumulated: number;
  totalCardapios: number;
  totalAnalises: number;
  totalProgressos: number;
  totalExercicios: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: "streak_3", title: "Primeiros Passos", description: "3 dias consecutivos", icon: "🔥", category: "streak", condition: (c) => c.streak >= 3 },
  { key: "streak_7", title: "Uma Semana Forte", description: "7 dias consecutivos", icon: "💪", category: "streak", condition: (c) => c.streak >= 7 },
  { key: "streak_14", title: "Duas Semanas", description: "14 dias consecutivos", icon: "⚡", category: "streak", condition: (c) => c.streak >= 14 },
  { key: "streak_30", title: "Mês de Ouro", description: "30 dias consecutivos", icon: "👑", category: "streak", condition: (c) => c.streak >= 30 },
  { key: "streak_60", title: "Inabalável", description: "60 dias consecutivos", icon: "💎", category: "streak", condition: (c) => c.streak >= 60 },
  { key: "streak_90", title: "Lenda Fitness", description: "90 dias consecutivos", icon: "🏆", category: "streak", condition: (c) => c.streak >= 90 },
  { key: "score_100", title: "Centenário", description: "100 pontos acumulados", icon: "⭐", category: "score", condition: (c) => c.totalAccumulated >= 100 },
  { key: "score_500", title: "Meio Milhar", description: "500 pontos acumulados", icon: "🌟", category: "score", condition: (c) => c.totalAccumulated >= 500 },
  { key: "score_1000", title: "Mil Pontos", description: "1.000 pontos acumulados", icon: "🎯", category: "score", condition: (c) => c.totalAccumulated >= 1000 },
  { key: "score_2500", title: "Expert Nutri", description: "2.500 pontos acumulados", icon: "🧠", category: "score", condition: (c) => c.totalAccumulated >= 2500 },
  { key: "score_5000", title: "Mestre da Saúde", description: "5.000 pontos acumulados", icon: "🏅", category: "score", condition: (c) => c.totalAccumulated >= 5000 },
  { key: "first_cardapio", title: "Primeiro Cardápio", description: "Gere seu primeiro cardápio", icon: "🍽️", category: "acao", condition: (c) => c.totalCardapios >= 1 },
  { key: "cardapios_10", title: "Chef de Cozinha", description: "10 cardápios gerados", icon: "👨‍🍳", category: "acao", condition: (c) => c.totalCardapios >= 10 },
  { key: "first_analise", title: "Olho Clínico", description: "Primeira análise de prato", icon: "🔍", category: "acao", condition: (c) => c.totalAnalises >= 1 },
  { key: "analises_10", title: "Analista Pro", description: "10 análises de prato", icon: "🧪", category: "acao", condition: (c) => c.totalAnalises >= 10 },
  { key: "first_progresso", title: "Registro Inicial", description: "Primeiro registro de progresso", icon: "📊", category: "acao", condition: (c) => c.totalProgressos >= 1 },
  { key: "exercicios_5", title: "Atleta em Formação", description: "5 atividades físicas", icon: "🏃", category: "acao", condition: (c) => c.totalExercicios >= 5 },
];

export function useAchievements() {
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set());
  const [newlyUnlocked, setNewlyUnlocked] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const checkAndUnlock = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke("sync-achievements");
    if (error) {
      setLoading(false);
      return;
    }
    setUnlocked(new Set((data?.unlocked ?? []) as string[]));
    setNewlyUnlocked((data?.newly_unlocked ?? []) as string[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    checkAndUnlock();
  }, [checkAndUnlock]);

  return {
    achievements: ACHIEVEMENTS,
    unlocked,
    newlyUnlocked,
    loading,
    totalUnlocked: unlocked.size,
    totalAchievements: ACHIEVEMENTS.length,
    refetch: checkAndUnlock,
  };
}
