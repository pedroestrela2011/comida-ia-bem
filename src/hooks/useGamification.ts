import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ACHIEVEMENTS } from "@/data/achievements";
import { XP_VALUES, XPAction, getLevel } from "@/lib/levels";
import { RARITY_INFO } from "@/lib/rarity";

export type UserXP = {
  user_id: string;
  total_xp: number;
  current_streak: number;
  longest_streak: number;
  last_action_date: string | null;
  streak_shield_available: boolean;
  shield_month: string | null;
};

export function useGamification() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [onboarded, setOnboarded] = useState<boolean>(true);
  const [xp, setXP] = useState<UserXP | null>(null);
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const checkAchievements = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke("sync-achievements");
    if (error) return;
    setUnlocked(new Set((data?.unlocked ?? []) as string[]));
    const newly = ACHIEVEMENTS.filter((achievement) => (data?.newly_unlocked ?? []).includes(achievement.key));
    newly.forEach((achievement) => {
      const info = RARITY_INFO[achievement.rarity];
      toast(`${achievement.icon}  ${achievement.title}`, {
        description: `Nova conquista desbloqueada! · ${info.label}`,
        duration: 4000,
        style: { borderLeft: `4px solid ${info.color}` },
      });
    });
  }, []);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data: profile } = await supabase
      .from("profiles")
      .select("gamificacao_ativa, gamificacao_onboarded")
      .eq("user_id", user.id)
      .maybeSingle() as any;

    const isEnabled = !!profile?.gamificacao_ativa;
    setEnabled(isEnabled);
    setOnboarded(!!profile?.gamificacao_onboarded);
    if (!isEnabled) { setLoading(false); return; }

    const { data: xpRow, error: xpError } = await supabase.rpc("ensure_user_xp");
    if (xpError) {
      setXP(null);
      setUnlocked(new Set());
      setLoading(false);
      return;
    }
    setXP(xpRow);
    const { data: achievements } = await supabase.functions.invoke("sync-achievements");
    setUnlocked(new Set((achievements?.unlocked ?? []) as string[]));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const setEnabledPersist = useCallback(async (value: boolean) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("profiles")
      .update({ gamificacao_ativa: value } as any)
      .eq("user_id", user.id);
    setEnabled(value);
    if (value) await load();
  }, [load]);

  const markOnboarded = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("profiles")
      .update({ gamificacao_onboarded: true } as any)
      .eq("user_id", user.id);
    setOnboarded(true);
  }, []);

  const awardXP = useCallback(async (action: XPAction, metadata: Record<string, any> = {}) => {
    if (!enabled) return;
    const current = xp;
    const { data: updated, error } = await supabase.rpc("award_xp", {
      p_action: action,
      p_metadata: metadata,
    });
    if (error || !updated) return;

    setXP(updated);
    const bonus = current ? updated.total_xp - current.total_xp - XP_VALUES[action] : 0;
    if (bonus > 0) toast(`+${bonus} XP bônus de sequência!`, { duration: 3500 });

    if (current) {
      const prevLevel = getLevel(current.total_xp);
      const nextLevel = getLevel(updated.total_xp);
      if (prevLevel.name !== nextLevel.name) {
        toast(`${nextLevel.icon}  Novo nível: ${nextLevel.name}!`, { duration: 5000 });
      }
    }
    await checkAchievements();
  }, [enabled, xp, checkAchievements]);

  return {
    enabled,
    onboarded,
    xp,
    unlocked,
    loading,
    awardXP,
    setEnabled: setEnabledPersist,
    markOnboarded,
    reload: load,
  };
}
