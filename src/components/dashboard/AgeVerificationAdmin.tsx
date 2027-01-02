import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, Loader2, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";

type VerificationRow = {
  user_id: string;
  nome: string | null;
  email: string | null;
  declared_birth_date: string | null;
  verified_birth_date: string | null;
  status: "pending" | "approved" | "rejected";
  requested_at: string;
  reviewed_at: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "Não informada";
  return new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR");
}

const statusLabel = { pending: "Pendente", approved: "Confirmada", rejected: "Recusada" };

export function AgeVerificationAdmin() {
  const [rows, setRows] = useState<VerificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [confirmations, setConfirmations] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("admin-roles", {
      body: { action: "list_age_verifications" },
    });
    if (error || data?.error) {
      toast({ title: "Erro ao carregar verificações", description: data?.error ?? error?.message, variant: "destructive" });
    } else {
      setRows(data?.verifications ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const review = async (row: VerificationRow, decision: "approve" | "reject") => {
    if (!confirmations[row.user_id]) return;
    const verifiedBirthDate = dates[row.user_id] ?? row.declared_birth_date ?? "";
    if (decision === "approve" && !verifiedBirthDate) {
      toast({ title: "Informe a data confirmada", variant: "destructive" });
      return;
    }
    setReviewing(row.user_id);
    const { data, error } = await supabase.functions.invoke("admin-roles", {
      body: {
        action: "review_age_verification",
        targetUserId: row.user_id,
        decision,
        verifiedBirthDate: decision === "approve" ? verifiedBirthDate : undefined,
        independentReviewConfirmed: true,
      },
    });
    if (error || data?.error) {
      toast({ title: "Não foi possível revisar", description: data?.error ?? error?.message, variant: "destructive" });
    } else {
      toast({ title: decision === "approve" ? "Idade confirmada" : "Verificação recusada" });
      await load();
    }
    setReviewing(null);
  };

  return (
    <Card className="p-4 space-y-4">
      <div>
        <h2 className="font-semibold">Verificação independente de idade</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Confira a idade fora da plataforma antes de aprovar. Você não pode aprovar a própria conta.
        </p>
      </div>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma solicitação de verificação.</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.user_id} className="py-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium truncate">{row.nome || row.email || "Conta sem nome"}</div>
                  <div className="text-xs text-muted-foreground truncate">{row.email ?? row.user_id}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Data informada: {formatDate(row.declared_birth_date)} · {statusLabel[row.status]}
                  </div>
                </div>
                {row.status === "approved" && <CalendarCheck className="h-5 w-5 text-primary shrink-0" />}
                {row.status === "rejected" && <XCircle className="h-5 w-5 text-destructive shrink-0" />}
              </div>
              {row.status === "pending" ? (
                <div className="space-y-3 rounded-lg bg-muted/40 p-3">
                  <div className="space-y-1">
                    <Label htmlFor={`verified-date-${row.user_id}`}>Data de nascimento confirmada</Label>
                    <Input
                      id={`verified-date-${row.user_id}`}
                      type="date"
                      value={dates[row.user_id] ?? row.declared_birth_date ?? ""}
                      onChange={(event) => setDates((current) => ({ ...current, [row.user_id]: event.target.value }))}
                    />
                  </div>
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id={`age-confirm-${row.user_id}`}
                      checked={Boolean(confirmations[row.user_id])}
                      onCheckedChange={(checked) => setConfirmations((current) => ({ ...current, [row.user_id]: checked === true }))}
                    />
                    <Label htmlFor={`age-confirm-${row.user_id}`} className="text-xs font-normal leading-relaxed">
                      Confirmo que revisei a idade de forma independente e que a data acima foi conferida.
                    </Label>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Button size="sm" disabled={reviewing === row.user_id || !confirmations[row.user_id]} onClick={() => review(row, "approve")}>
                      {reviewing === row.user_id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aprovar idade"}
                    </Button>
                    <Button size="sm" variant="outline" disabled={reviewing === row.user_id || !confirmations[row.user_id]} onClick={() => review(row, "reject")}>
                      Recusar
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {row.status === "approved" ? `Data confirmada: ${formatDate(row.verified_birth_date)}` : "A conta não foi liberada."}
                  {row.reviewed_at ? ` · Revisada em ${new Date(row.reviewed_at).toLocaleDateString("pt-BR")}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
