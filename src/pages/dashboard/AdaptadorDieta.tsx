import { CookingModeButton } from "@/components/dashboard/CookingMode";
import { useEffect, useMemo, useRef, useState } from "react";
import { useHealthProfile } from "@/hooks/useHealthProfile";
import { HealthProfileSummary } from "@/components/dashboard/HealthProfileSummary";
import { useCheckedItems } from "@/hooks/useCheckedItems";
import { cn } from "@/lib/utils";
import { scaleIngredient } from "@/lib/scale-ingredient";
import { exportAdaptedShoppingPDF } from "@/lib/adapted-shopping-pdf";
import { usePdfLimit } from "@/hooks/usePdfLimit";
import { PdfLimitModal } from "@/components/dashboard/PdfLimitModal";

import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { FavoriteButton } from "@/components/dashboard/FavoriteButton";
import {
  FileText, Image as ImageIcon, ClipboardPaste, Sparkles, Loader2, Save,
  ShoppingBasket, AlertTriangle, Wand2, ChefHat, Clock, Trash2, X, CheckCircle2,
  Pencil, Plus, CalendarPlus, ArrowLeft, CalendarDays, Upload, ScanText, Brain, Utensils,
  CheckCheck, Eraser, Download, Minus,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// pdfjs client-side text extraction
import * as pdfjsLib from "pdfjs-dist";
// @ts-ignore vite worker import
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = pdfWorker;

type SourceType = "text" | "image" | "pdf";

interface AdaptedResult {
  plano_original?: {
    resumo?: string;
    objetivos?: string[];
    restricoes_identificadas?: string[];
    refeicoes?: { nome: string; horario_original?: string; itens?: { alimento: string; quantidade: string }[] }[];
  };
  plano_adaptado?: {
    resumo?: string;
    refeicoes?: {
      nome: string;
      horario?: string;
      itens?: { alimento: string; quantidade: string }[];
      receita?: {
        nome: string;
        tempo_preparo?: string;
        dificuldade?: string;
        ingredientes?: string[];
        modo_preparo?: string[];
        beneficios?: string;
      };
      substituicoes_feitas?: string[];
    }[];
  };
  lista_compras?: {
    semanal?: Record<string, string[]>;
    mensal_estoque?: string[];
  };
  dificuldades_originais?: { ponto: string; solucao: string }[];
  compatibilidade?: { pontuacao: number; justificativa: string };
}

const CATEGORIA_LABELS: Record<string, string> = {
  proteinas: "Proteínas",
  hortifruti: "Hortifruti",
  laticinios: "Laticínios",
  graos_e_cereais: "Grãos e cereais",
  temperos: "Temperos",
  outros: "Outros",
};

export default function AdaptadorDieta() {
  const { profile: healthProfile } = useHealthProfile();
  const [sourceType, setSourceType] = useState<SourceType>("text");
  const [textContent, setTextContent] = useState("");
  const [fileName, setFileName] = useState<string>("");
  const [fileDataUrl, setFileDataUrl] = useState<string>("");
  const [extracting, setExtracting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [horarios, setHorarios] = useState("");
  const [gosta, setGosta] = useState("");
  const [naoGosta, setNaoGosta] = useState("");
  const [rotina, setRotina] = useState("");
  const [tempoCozinhar, setTempoCozinhar] = useState("");
  const [orcamento, setOrcamento] = useState("");


  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AdaptedResult | null>(null);
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<any[]>([]);
  const [dietKey, setDietKey] = useState<string | null>(null);
  const [tab, setTab] = useState("nova");
  const navigate = useNavigate();

  type StepStatus = "pending" | "active" | "done" | "error";
  type Step = { key: string; label: string; icon: any; status: StepStatus; detail?: string };
  const INITIAL_STEPS: Step[] = [
    { key: "upload", label: "Upload do arquivo", icon: Upload, status: "pending" },
    { key: "extract", label: "Extração do conteúdo", icon: ScanText, status: "pending" },
    { key: "analyze", label: "Análise do plano original", icon: Brain, status: "pending" },
    { key: "adapt", label: "Adaptação à sua rotina", icon: Wand2, status: "pending" },
    { key: "recipes", label: "Geração das receitas", icon: Utensils, status: "pending" },
    { key: "shopping", label: "Lista de compras", icon: ShoppingBasket, status: "pending" },
  ];
  const [steps, setSteps] = useState<Step[]>(INITIAL_STEPS);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const setStep = (key: string, status: StepStatus, detail?: string) =>
    setSteps((prev) => prev.map((s) => (s.key === key ? { ...s, status, detail } : s)));
  const resetSteps = () => { setSteps(INITIAL_STEPS.map((s) => ({ ...s }))); setFatalError(null); };

  useEffect(() => { loadSaved(); }, []);

  const loadSaved = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from("adapted_diets" as any)
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setSaved((data as any) || []);
  };

  const readAsDataUrl = (f: File) => new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error("Não foi possível ler o arquivo. Ele pode estar corrompido ou muito grande."));
    r.readAsDataURL(f);
  });

  const handleFile = async (f: File) => {
    resetSteps();
    setFileName(f.name);
    setFileDataUrl("");

    // Validate size (20MB max)
    const MAX = 20 * 1024 * 1024;
    if (f.size > MAX) {
      setStep("upload", "error", `Arquivo muito grande (${(f.size / 1024 / 1024).toFixed(1)}MB). Máximo 20MB.`);
      setFatalError(`O arquivo "${f.name}" tem ${(f.size / 1024 / 1024).toFixed(1)}MB. Envie um arquivo de até 20MB ou cole o texto do plano.`);
      toast({ title: "Arquivo muito grande", description: "Máximo 20MB.", variant: "destructive" });
      return;
    }

    setStep("upload", "active");

    if (f.type === "application/pdf") {
      setSourceType("pdf");
      try {
        const dataUrl = await readAsDataUrl(f);
        setFileDataUrl(dataUrl);
        setStep("upload", "done", `${(f.size / 1024).toFixed(0)} KB`);
      } catch (e: any) {
        setStep("upload", "error", e.message);
        setFatalError(e.message);
        toast({ title: "Erro no upload do PDF", description: e.message, variant: "destructive" });
        return;
      }

      setStep("extract", "active", "Lendo páginas do PDF...");
      try {
        setExtracting(true);
        const buf = await f.arrayBuffer();
        const pdf = await (pdfjsLib as any).getDocument({ data: buf }).promise;
        let full = "";
        const nPages = Math.min(pdf.numPages, 20);
        for (let i = 1; i <= nPages; i++) {
          const page = await pdf.getPage(i);
          const txt = await page.getTextContent();
          full += txt.items.map((it: any) => it.str).join(" ") + "\n\n";
        }
        if (full.trim().length < 20) {
          setStep("extract", "done", "PDF sem texto legível — será analisado como imagem pela IA.");
          toast({
            title: "PDF parece ser escaneado",
            description: "Não conseguimos extrair texto. A IA vai tentar ler o conteúdo diretamente.",
          });
        } else {
          setTextContent(full.trim());
          setStep("extract", "done", `${nPages} ${nPages === 1 ? "página lida" : "páginas lidas"} · ${full.length.toLocaleString("pt-BR")} caracteres`);
        }
      } catch (e: any) {
        console.warn("PDF text extraction failed", e);
        setStep("extract", "error", "Falha ao extrair texto. O arquivo será enviado como imagem para a IA.");
        toast({
          title: "Não foi possível ler o PDF",
          description: "Vamos enviar o arquivo para a IA analisar. Se der erro, cole o texto do plano manualmente.",
          variant: "destructive",
        });
      } finally { setExtracting(false); }
    } else if (f.type.startsWith("image/")) {
      setSourceType("image");
      try {
        const dataUrl = await readAsDataUrl(f);
        setFileDataUrl(dataUrl);
        setStep("upload", "done", `${(f.size / 1024).toFixed(0)} KB`);
        setStep("extract", "done", "Imagem pronta para análise pela IA.");
      } catch (e: any) {
        setStep("upload", "error", e.message);
        setFatalError(e.message);
        toast({ title: "Erro ao carregar imagem", description: e.message, variant: "destructive" });
      }
    } else {
      setStep("upload", "error", `Formato "${f.type || "desconhecido"}" não suportado.`);
      setFatalError("Formato não suportado. Envie PDF, imagem (JPG/PNG) ou cole o texto.");
      toast({ title: "Formato não suportado", description: "Envie PDF, imagem ou cole o texto.", variant: "destructive" });
    }
  };

  const clearFile = () => {
    setFileName(""); setFileDataUrl(""); if (fileRef.current) fileRef.current.value = "";
    if (sourceType !== "text") setSourceType("text");
  };

  const canSubmit = useMemo(() => {
    if (sourceType === "text") return textContent.trim().length > 20;
    return !!fileDataUrl;
  }, [sourceType, textContent, fileDataUrl]);

  const adaptar = async () => {
    if (!canSubmit) {
      toast({ title: "Envie ou cole o plano alimentar antes de continuar.", variant: "destructive" });
      return;
    }
    setLoading(true); setResult(null); setFatalError(null); setDietKey(null);

    // If text-only flow, mark upload/extract as done
    if (sourceType === "text") {
      setStep("upload", "done", "Texto colado");
      setStep("extract", "done", `${textContent.trim().length.toLocaleString("pt-BR")} caracteres`);
    }

    // Simulate substep progression while the single edge-function call runs.
    // The IA returns the full JSON, so we advance UI stages on a timer.
    setStep("analyze", "active", "A IA está lendo seu plano...");
    const t1 = setTimeout(() => { setStep("analyze", "done"); setStep("adapt", "active", "Ajustando refeições à sua rotina..."); }, 4000);
    const t2 = setTimeout(() => { setStep("adapt", "done"); setStep("recipes", "active", "Criando receitas..."); }, 10000);
    const t3 = setTimeout(() => { setStep("recipes", "done"); setStep("shopping", "active", "Montando lista de compras..."); }, 16000);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setStep("analyze", "error", "Sessão expirada");
        setFatalError("Faça login novamente para usar esta funcionalidade.");
        toast({ title: "Faça login para usar esta funcionalidade.", variant: "destructive" });
        return;
      }

      let source: any;
      if (sourceType === "text" || (sourceType === "pdf" && textContent.trim())) {
        source = { type: "text", content: textContent.trim() };
      } else if (sourceType === "image") {
        source = { type: "image", content: fileDataUrl };
      } else {
        source = { type: "pdf", content: fileDataUrl, filename: fileName };
      }

      const { data, error } = await supabase.functions.invoke("adaptar-dieta", {
        body: {
          source,
          personalization: { horarios, gosta, nao_gosta: naoGosta, rotina, tempo_cozinhar: tempoCozinhar, orcamento, health: healthProfile },
        },
      });
      if (error) throw error;

      const content: string = data?.content || "";
      const match = content.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("A IA retornou uma resposta em formato inesperado. Tente novamente ou cole o texto do plano.");
      const parsed: AdaptedResult = JSON.parse(match[0]);

      [t1, t2, t3].forEach(clearTimeout);
      setStep("analyze", "done");
      setStep("adapt", "done", parsed.plano_adaptado?.refeicoes?.length ? `${parsed.plano_adaptado.refeicoes.length} refeições adaptadas` : undefined);

      const nReceitas = parsed.plano_adaptado?.refeicoes?.filter((r) => r.receita).length || 0;
      setStep("recipes", nReceitas > 0 ? "done" : "error", nReceitas > 0 ? `${nReceitas} ${nReceitas === 1 ? "receita gerada" : "receitas geradas"}` : "Nenhuma receita gerada.");

      const nItens = Object.values(parsed.lista_compras?.semanal || {}).reduce((acc: number, arr: any) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
      setStep("shopping", nItens > 0 ? "done" : "error", nItens > 0 ? `${nItens} itens na lista` : "Lista de compras vazia.");

      setResult(parsed);
      toast({ title: "Dieta adaptada com sucesso!" });
    } catch (e: any) {
      [t1, t2, t3].forEach(clearTimeout);
      console.error(e);
      const msg = e.message || "Erro desconhecido.";
      const friendly =
        msg.includes("Failed to fetch") ? "Sem conexão com o servidor. Verifique sua internet e tente novamente."
        : msg.includes("timeout") || msg.includes("aborted") ? "A análise demorou demais. Tente reduzir o tamanho do arquivo ou colar o texto do plano."
        : msg.includes("JSON") || msg.includes("formato") ? "A IA não conseguiu ler o conteúdo. Se enviou um PDF escaneado ou foto de baixa qualidade, tente colar o texto manualmente."
        : msg;
      setSteps((prev) => prev.map((s) => (s.status === "active" ? { ...s, status: "error", detail: friendly } : s)));
      setFatalError(friendly);
      toast({ title: "Erro ao adaptar dieta", description: friendly, variant: "destructive" });
    } finally { setLoading(false); }
  };

  const salvar = async () => {
    if (!result) return;
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada");
      const titulo = result.plano_adaptado?.resumo?.slice(0, 80) || "Dieta adaptada";
      const { error } = await supabase.from("adapted_diets" as any).insert({
        user_id: user.id,
        titulo,
        source_type: sourceType,
        personalization: { horarios, gosta, nao_gosta: naoGosta, rotina, tempo_cozinhar: tempoCozinhar, orcamento },
        resultado: result,
        compatibilidade: result.compatibilidade?.pontuacao ?? null,
      });
      if (error) throw error;
      toast({ title: "Dieta adaptada salva!" });
      await loadSaved();
    } catch (e: any) {
      toast({ title: "Erro ao salvar.", description: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const excluirSalva = async (id: string) => {
    const { error } = await supabase.from("adapted_diets" as any).delete().eq("id", id);
    if (error) return toast({ title: "Erro ao excluir.", variant: "destructive" });
    setSaved((s) => s.filter((r) => r.id !== id));
  };

  const converterEmCardapio = async () => {
    if (!result?.plano_adaptado) return;
    setConverting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada");
      const dados = {
        titulo: result.plano_adaptado.resumo?.slice(0, 80) || "Dieta adaptada",
        origem: "adaptador_dieta",
        refeicoes: (result.plano_adaptado.refeicoes || []).map((r) => ({
          nome: r.nome,
          horario: r.horario,
          itens: r.itens || [],
          receita: r.receita || null,
        })),
      };
      const { error } = await supabase.from("cardapios_salvos").insert({
        user_id: user.id,
        tipo: "adaptado",
        dados,
      });
      if (error) throw error;
      toast({ title: "Cardápio criado! Abrindo em Meu Cardápio..." });
      navigate("/dashboard/cardapio");
    } catch (e: any) {
      toast({ title: "Erro ao criar cardápio.", description: e.message, variant: "destructive" });
    } finally { setConverting(false); }
  };

  const [adding, setAdding] = useState(false);

  const adicionarAoMeuCardapio = async (semanas: number) => {
    if (!result?.plano_adaptado?.refeicoes?.length) return;
    setAdding(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada");

      const DIAS = ["segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo"];
      const SLOT_ORDER = ["cafe_da_manha", "lanche_manha", "almoco", "lanche_tarde", "jantar"];
      const parseHour = (h?: string): number | null => {
        if (!h) return null;
        const m = h.match(/(\d{1,2})/);
        return m ? parseInt(m[1], 10) : null;
      };
      const slotFromHour = (h?: string): string => {
        const n = parseHour(h);
        if (n === null) return "lanche_tarde";
        if (n < 10) return "cafe_da_manha";
        if (n < 12) return "lanche_manha";
        if (n < 15) return "almoco";
        if (n < 18) return "lanche_tarde";
        return "jantar";
      };
      const toRefeicao = (r: any) => {
        const rec = r.receita || {};
        const ingFromItens = (r.itens || []).map((i: any) => `${i.alimento}${i.quantidade ? ` — ${i.quantidade}` : ""}`);
        return {
          nome: rec.nome || r.nome || "Refeição",
          descricao: rec.beneficios || (r.substituicoes_feitas?.join(" · ") ?? ""),
          ingredientes: (rec.ingredientes && rec.ingredientes.length ? rec.ingredientes : ingFromItens),
          modo_preparo: rec.modo_preparo || [],
          tempo_preparo: rec.tempo_preparo || "",
          dificuldade: rec.dificuldade || "",
          dicas: r.horario ? `Horário sugerido: ${r.horario}` : undefined,
        };
      };

      // Build one day of meals from adapted diet
      const refeicoes = result.plano_adaptado.refeicoes;
      const diaBase: Record<string, any> = {};
      const usedSlots = new Set<string>();
      refeicoes.forEach((r, idx) => {
        let slot = slotFromHour(r.horario);
        if (usedSlots.has(slot)) {
          // fallback to first free ordered slot
          slot = SLOT_ORDER.find((s) => !usedSlots.has(s)) || `refeicao_extra_${idx}`;
        }
        usedSlots.add(slot);
        diaBase[slot] = toRefeicao(r);
      });

      const cardapio: Record<string, any> = {};
      DIAS.forEach((d) => { cardapio[d] = { ...diaBase }; });

      const listaCompras: string[] = [];
      const semanal = result.lista_compras?.semanal || {};
      Object.values(semanal).forEach((arr: any) => Array.isArray(arr) && listaCompras.push(...arr));

      const tituloBase = result.plano_adaptado.resumo?.slice(0, 60) || "Dieta adaptada";
      const rows = Array.from({ length: semanas }).map((_, i) => ({
        user_id: user.id,
        tipo: "normal" as const,
        dados: {
          cardapio,
          lista_compras: listaCompras,
          titulo: `Semana ${i + 1} · ${tituloBase}`,
          origem: "adaptador_dieta",
        } as any,
      }));

      const { error } = await supabase.from("cardapios_salvos").insert(rows);
      if (error) throw error;
      toast({ title: `${semanas} ${semanas === 1 ? "semana adicionada" : "semanas adicionadas"} ao seu cardápio!` });
      navigate("/dashboard/cardapio");
    } catch (e: any) {
      toast({ title: "Erro ao adicionar ao cardápio.", description: e.message, variant: "destructive" });
    } finally { setAdding(false); }
  };

  const scoreColor = (n?: number) => !n ? "text-muted-foreground" : n >= 85 ? "text-green-600" : n >= 65 ? "text-yellow-600" : "text-red-500";

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
          <Wand2 className="h-6 w-6 md:h-7 md:w-7 text-primary" />
          Adaptador Inteligente de Dietas
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Envie o plano do seu nutricionista e receba uma versão adaptada à sua rotina, mantendo os objetivos.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="nova">Nova adaptação</TabsTrigger>
          <TabsTrigger value="salvas">Minhas dietas ({saved.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="nova" className="space-y-6 mt-4">
          {/* Etapa 1 - Origem */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">1. Envie o plano alimentar</CardTitle>
              <CardDescription>PDF, imagem, captura de tela ou cole o texto abaixo.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <input ref={fileRef} type="file" accept="application/pdf,image/*" className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
                <Button type="button" variant="outline" onClick={() => { setSourceType("pdf"); fileRef.current?.click(); }}>
                  <FileText className="mr-2 h-4 w-4" /> Enviar PDF
                </Button>
                <Button type="button" variant="outline" onClick={() => { setSourceType("image"); fileRef.current?.click(); }}>
                  <ImageIcon className="mr-2 h-4 w-4" /> Enviar imagem
                </Button>
                <Button type="button" variant={sourceType === "text" ? "default" : "outline"} onClick={() => { clearFile(); setSourceType("text"); }}>
                  <ClipboardPaste className="mr-2 h-4 w-4" /> Colar texto
                </Button>
              </div>

              {fileName && (
                <div className="flex items-center gap-3 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                  {sourceType === "pdf" ? <FileText className="h-4 w-4 text-primary" /> : <ImageIcon className="h-4 w-4 text-primary" />}
                  <span className="flex-1 truncate">{fileName}</span>
                  {extracting && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  <button onClick={clearFile} className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
                </div>
              )}

              {sourceType === "image" && fileDataUrl && (
                <img src={fileDataUrl} alt="Prévia" className="max-h-56 rounded-lg border" />
              )}

              <div>
                <Label className="text-sm">Texto do plano (opcional se enviou arquivo, mas ajuda na precisão)</Label>
                <Textarea
                  placeholder="Cole aqui o plano alimentar exatamente como você recebeu do nutricionista..."
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  rows={8}
                  className="mt-1 resize-none"
                />
              </div>
            </CardContent>
          </Card>

          {/* Etapa 2 - Personalização */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">2. Personalize à sua rotina</CardTitle>
              <CardDescription>Quanto mais detalhes, melhor a adaptação. Suas alergias, restrições e condições de saúde já são usadas automaticamente do seu perfil.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <HealthProfileSummary profile={healthProfile} fields={["objetivo", "restricoes", "condicoes", "alergias"]} />
              <div className="grid gap-4 md:grid-cols-2">
                <div><Label>Horários que costuma comer</Label><Input placeholder="ex: 7h, 12h, 16h, 20h" value={horarios} onChange={(e) => setHorarios(e.target.value)} /></div>
                <div><Label>Rotina de trabalho / estudo</Label><Input placeholder="ex: escritório 9h-18h, treino 19h" value={rotina} onChange={(e) => setRotina(e.target.value)} /></div>
                <div><Label>Alimentos que gosta</Label><Input placeholder="ex: frango, ovo, batata doce" value={gosta} onChange={(e) => setGosta(e.target.value)} /></div>
                <div><Label>Alimentos que NÃO gosta</Label><Input placeholder="ex: brócolis, peixe" value={naoGosta} onChange={(e) => setNaoGosta(e.target.value)} /></div>
                <div><Label>Tempo para cozinhar</Label><Input placeholder="ex: pouco, 20min por refeição" value={tempoCozinhar} onChange={(e) => setTempoCozinhar(e.target.value)} /></div>
                <div className="md:col-span-2"><Label>Orçamento mensal para alimentação</Label><Input placeholder="ex: R$ 600, moderado, alto" value={orcamento} onChange={(e) => setOrcamento(e.target.value)} /></div>
              </div>
            </CardContent>
          </Card>


          <Button size="lg" onClick={adaptar} disabled={loading || !canSubmit} className="w-full sm:w-auto">
            {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Adaptando dieta...</> : <><Sparkles className="mr-2 h-4 w-4" /> Adaptar minha dieta</>}
          </Button>

          {(loading || fatalError || steps.some((s) => s.status !== "pending")) && (
            <ProgressStepper steps={steps} fatalError={fatalError} onRetry={() => { resetSteps(); }} />
          )}

          {result && !editing && (
            <AdaptedResultView
              result={result}
              storageKey={dietKey ? `dieta-${dietKey}` : "dieta-atual"}
              onSalvar={salvar}
              saving={saving}
              scoreColor={scoreColor}
              onEditar={() => setEditing(true)}
              onConverter={converterEmCardapio}
              converting={converting}
              onAdicionarAoCardapio={adicionarAoMeuCardapio}
              adding={adding}
            />
          )}
          {result && editing && (
            <AdaptedDietEditor
              result={result}
              onCancel={() => setEditing(false)}
              onApply={(updated) => { setResult(updated); setEditing(false); toast({ title: "Ajustes aplicados." }); }}
            />
          )}
        </TabsContent>

        <TabsContent value="salvas" className="space-y-4 mt-4">
          {saved.length === 0 && (
            <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Você ainda não salvou nenhuma dieta adaptada.</CardContent></Card>
          )}
          {saved.map((s) => (
            <Card key={s.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{s.titulo}</CardTitle>
                    <CardDescription>{new Date(s.created_at).toLocaleDateString("pt-BR")} · Compatibilidade {s.compatibilidade ?? "-"}%</CardDescription>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => excluirSalva(s.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </CardHeader>
              <CardContent>
                <Button size="sm" variant="outline" onClick={() => { setResult(s.resultado); setDietKey(s.id); setTab("nova"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  Ver dieta adaptada
                </Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AdaptedResultView({ result, onSalvar, saving, scoreColor, onEditar, onConverter, converting, onAdicionarAoCardapio, adding, storageKey }: {
  result: AdaptedResult; onSalvar: () => void; saving: boolean; scoreColor: (n?: number) => string;
  onEditar: () => void; onConverter: () => void; converting: boolean;
  onAdicionarAoCardapio: (semanas: number) => void; adding: boolean;
  /** isola as marcações de compras desta dieta das demais */
  storageKey: string;
}) {
  const comp = result.compatibilidade;
  const pdfLimit = usePdfLimit();
  const [pdfLimitOpen, setPdfLimitOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [shoppingPortions, setShoppingPortions] = useState(1);
  useEffect(() => { setShoppingPortions(1); }, [storageKey]);
  const downloadShoppingPDF = async () => {
    if (pdfLimit.loading || exporting || !result.lista_compras) return;
    if (!pdfLimit.canDownload) { setPdfLimitOpen(true); return; }
    setExporting(true);
    try {
      exportAdaptedShoppingPDF(result.lista_compras, checked, shoppingPortions, CATEGORIA_LABELS);
      await pdfLimit.registerDownload("lista_compras_dieta_adaptada");
      toast({ title: "PDF da lista de compras gerado!" });
    } catch {
      toast({ title: "Não foi possível gerar o PDF", description: "Tente novamente.", variant: "destructive" });
    } finally { setExporting(false); }
  };
  const { checked, toggle, markAll, clear } = useCheckedItems(storageKey);
  const semanal = result.lista_compras?.semanal || {};
  const estoque = result.lista_compras?.mensal_estoque || [];
  const comprasKeys = [
    ...Object.entries(semanal).flatMap(([cat, itens]) => (itens || []).map((it) => `${cat}::${it}`)),
    ...estoque.map((it) => `estoque::${it}`),
  ];
  const comprados = comprasKeys.filter((k) => checked[k]).length;
  const [addOpen, setAddOpen] = useState(false);
  const [semanas, setSemanas] = useState("1");
  return (
    <div className="space-y-6 animate-in fade-in-0 slide-in-from-bottom-4 duration-500">
      {/* Compatibilidade */}
      {comp && (
        <Card className="border-primary/40">
          <CardContent className="pt-6 flex flex-col sm:flex-row items-center gap-5">
            <div className={`text-5xl font-bold ${scoreColor(comp.pontuacao)}`}>{comp.pontuacao}%</div>
            <div className="flex-1 text-center sm:text-left">
              <p className="font-semibold text-foreground">Compatibilidade com sua rotina</p>
              <p className="text-sm text-muted-foreground mt-1">{comp.justificativa}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ações principais - Revisar / Salvar / Transformar / Adicionar */}
      <Card className="bg-muted/30">
        <CardContent className="pt-6 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
          <div className="text-sm text-muted-foreground">
            Revise, salve, ou transforme direto em uma ou mais semanas do seu cardápio.
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onEditar}>
              <Pencil className="mr-2 h-4 w-4" /> Revisar e ajustar
            </Button>
            <Button variant="secondary" onClick={onSalvar} disabled={saving}>
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando</> : <><Save className="mr-2 h-4 w-4" /> Salvar dieta</>}
            </Button>
            <Button variant="secondary" onClick={onConverter} disabled={converting}>
              {converting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Convertendo</> : <><CalendarPlus className="mr-2 h-4 w-4" /> Transformar em cardápio</>}
            </Button>
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button disabled={adding}>
                  {adding ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Adicionando</> : <><CalendarDays className="mr-2 h-4 w-4" /> Adicionar ao meu cardápio</>}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Adicionar ao meu cardápio</DialogTitle>
                  <DialogDescription>
                    As refeições serão posicionadas nos dias da semana e nos horários com base em cada refeição adaptada.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-2">
                  <Label className="text-sm">Quantas semanas deseja adicionar?</Label>
                  <Select value={semanas} onValueChange={setSemanas}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4].map((n) => (
                        <SelectItem key={n} value={String(n)}>{n} {n === 1 ? "semana" : "semanas"}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Cada semana cria uma entrada em Meu Cardápio com os 7 dias já preenchidos.
                  </p>
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancelar</Button>
                  <Button onClick={() => { setAddOpen(false); onAdicionarAoCardapio(parseInt(semanas, 10)); }}>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Confirmar
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>


      {/* Comparação Original x Adaptado */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Plano original</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {result.plano_original?.resumo && <p className="text-muted-foreground">{result.plano_original.resumo}</p>}
            {result.plano_original?.objetivos && result.plano_original.objetivos.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {result.plano_original.objetivos.map((o, i) => <Badge key={i} variant="secondary">{o}</Badge>)}
              </div>
            )}
            {result.plano_original?.refeicoes?.map((r, i) => (
              <div key={i} className="border-t pt-2">
                <p className="font-medium">{r.nome} {r.horario_original && <span className="text-xs text-muted-foreground">· {r.horario_original}</span>}</p>
                <ul className="mt-1 text-xs text-muted-foreground list-disc pl-4">
                  {r.itens?.map((it, j) => <li key={j}>{it.alimento} — {it.quantidade}</li>)}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-primary/30">
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> Plano adaptado</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {result.plano_adaptado?.resumo && <p className="text-muted-foreground">{result.plano_adaptado.resumo}</p>}
            {result.plano_adaptado?.refeicoes?.map((r, i) => (
              <div key={i} className="border-t pt-2">
                <p className="font-medium">{r.nome} {r.horario && <span className="text-xs text-muted-foreground">· {r.horario}</span>}</p>
                <ul className="mt-1 text-xs text-foreground list-disc pl-4">
                  {r.itens?.map((it, j) => <li key={j}>{it.alimento} — {it.quantidade}</li>)}
                </ul>
                {r.substituicoes_feitas && r.substituicoes_feitas.length > 0 && (
                  <div className="mt-1 text-xs text-primary/80">
                    {r.substituicoes_feitas.map((s, j) => <p key={j}>✎ {s}</p>)}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Receitas por refeição */}
      {result.plano_adaptado?.refeicoes?.some((r) => r.receita) && (
        <Card>
          <CardHeader><CardTitle className="text-lg flex items-center gap-2"><ChefHat className="h-5 w-5 text-primary" /> Receitas sugeridas</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            {result.plano_adaptado.refeicoes.filter((r) => r.receita).map((r, i) => {
              const rec = r.receita!;
              return (
                <Card key={i} className="border-muted">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs uppercase text-muted-foreground">{r.nome}</p>
                        <CardTitle className="text-base">{rec.nome}</CardTitle>
                      </div>
                      <FavoriteButton
                        recipe={{
                          nome: rec.nome,
                          descricao: rec.beneficios || "",
                          tempo_preparo: rec.tempo_preparo || "",
                          porcoes: "",
                          dificuldade: rec.dificuldade,
                          ingredientes: rec.ingredientes || [],
                          modo_preparo: rec.modo_preparo || [],
                          dicas: rec.beneficios,
                        }}
                        origem="analisador_prato"
                        size="sm"
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {rec.tempo_preparo && <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {rec.tempo_preparo}</span>}
                      {rec.dificuldade && <Badge variant="secondary" className="text-xs">{rec.dificuldade}</Badge>}
                    </div>
                    {rec.ingredientes && rec.ingredientes.length > 0 && (
                      <div>
                        <p className="font-medium text-xs">Ingredientes</p>
                        <ul className="text-xs text-muted-foreground list-disc pl-4">{rec.ingredientes.map((x, j) => <li key={j}>{x}</li>)}</ul>
                      </div>
                    )}
                    {rec.modo_preparo && rec.modo_preparo.length > 0 && (
                      <div>
                        <div className="flex items-center justify-between gap-2"><p className="font-medium text-xs">Modo de preparo</p><CookingModeButton steps={rec.modo_preparo} title={rec.nome} ingredientes={rec.ingredientes} /></div>
                        <ol className="text-xs text-muted-foreground list-decimal pl-4 space-y-0.5">{rec.modo_preparo.map((x, j) => <li key={j}>{x}</li>)}</ol>
                      </div>
                    )}
                    {rec.beneficios && <p className="text-xs text-primary/80">✦ {rec.beneficios}</p>}
                  </CardContent>
                </Card>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Lista de compras */}
      {result.lista_compras && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle className="text-lg flex items-center gap-2"><ShoppingBasket className="h-5 w-5 text-primary" /> Lista de compras</CardTitle>
              <CardDescription>Marque o que você já comprou — {comprados} de {comprasKeys.length} itens.</CardDescription>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" onClick={downloadShoppingPDF} disabled={pdfLimit.loading || exporting || comprasKeys.length === 0}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> PDF
              </Button>
              <Button size="sm" variant="outline" onClick={() => markAll(comprasKeys)}>
                <CheckCheck className="mr-1.5 h-3.5 w-3.5" /> Marcar todos
              </Button>
              <Button size="sm" variant="outline" onClick={clear}>
                <Eraser className="mr-1.5 h-3.5 w-3.5" /> Limpar
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium">Porções</span>
              <div className="flex items-center gap-2">
                <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Diminuir porções da lista" disabled={shoppingPortions <= 1} onClick={() => setShoppingPortions((n) => Math.max(1, n - 1))}><Minus className="h-4 w-4" /></Button>
                <span className="min-w-20 text-center text-sm" aria-live="polite">{shoppingPortions} {shoppingPortions === 1 ? "porção" : "porções"}</span>
                <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Aumentar porções da lista" onClick={() => setShoppingPortions((n) => n + 1)}><Plus className="h-4 w-4" /></Button>
              </div>
              <span className="text-xs text-muted-foreground">Base: 1 porção corresponde às quantidades da lista original.</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${comprasKeys.length ? Math.round((comprados / comprasKeys.length) * 100) : 0}%` }}
              />
            </div>
            {result.lista_compras.semanal && (
              <div>
                <p className="font-medium text-sm mb-2">Semanal</p>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {Object.entries(result.lista_compras.semanal).map(([cat, itens]) => (
                    itens && itens.length > 0 && (
                      <div key={cat} className="rounded-md border bg-muted/30 p-3">
                        <p className="text-xs font-semibold text-foreground mb-1">{CATEGORIA_LABELS[cat] || cat}</p>
                        <ul className="text-xs space-y-1">
                          {itens.map((it, i) => {
                            const itemKey = `${cat}::${it}`;
                            const isChecked = !!checked[itemKey];
                            const id = `${storageKey}-${cat}-${i}`;
                            return (
                              <li key={i} className="flex items-start gap-2">
                                <Checkbox id={id} checked={isChecked} onCheckedChange={() => toggle(itemKey)} className="mt-0.5" />
                                <label htmlFor={id} className={cn("flex-1 cursor-pointer leading-snug", isChecked ? "line-through text-muted-foreground/60" : "text-foreground")}>
                                  {scaleIngredient(it, shoppingPortions)}
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )
                  ))}
                </div>
              </div>
            )}
            {result.lista_compras.mensal_estoque && result.lista_compras.mensal_estoque.length > 0 && (
              <div>
                <p className="font-medium text-sm mb-2">Estoque mensal</p>
                <div className="grid gap-1.5 sm:grid-cols-2 md:grid-cols-3">
                  {result.lista_compras.mensal_estoque.map((it, i) => {
                    const itemKey = `estoque::${it}`;
                    const isChecked = !!checked[itemKey];
                    const id = `${storageKey}-estoque-${i}`;
                    return (
                      <div key={i} className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2">
                        <Checkbox id={id} checked={isChecked} onCheckedChange={() => toggle(itemKey)} />
                        <label htmlFor={id} className={cn("text-xs cursor-pointer flex-1", isChecked ? "line-through text-muted-foreground/60" : "text-foreground")}>
                          {scaleIngredient(it, shoppingPortions)}
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <PdfLimitModal open={pdfLimitOpen} onOpenChange={setPdfLimitOpen} used={pdfLimit.used} limit={pdfLimit.limit} planLabel={pdfLimit.plan} />
      {/* Dificuldades identificadas */}
      {result.dificuldades_originais && result.dificuldades_originais.length > 0 && (
        <Card className="border-yellow-500/30">
          <CardHeader><CardTitle className="text-lg flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-yellow-500" /> Pontos difíceis do plano original</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {result.dificuldades_originais.map((d, i) => (
              <div key={i} className="text-sm border-l-2 border-yellow-500/60 pl-3">
                <p className="font-medium">{d.ponto}</p>
                <p className="text-muted-foreground text-xs mt-0.5">✓ {d.solucao}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function AdaptedDietEditor({ result, onCancel, onApply }: {
  result: AdaptedResult;
  onCancel: () => void;
  onApply: (updated: AdaptedResult) => void;
}) {
  const [draft, setDraft] = useState<AdaptedResult>(() => JSON.parse(JSON.stringify(result)));
  const refeicoes = draft.plano_adaptado?.refeicoes || [];

  const updateMeal = (idx: number, patch: any) => {
    setDraft((d) => {
      const next = { ...d, plano_adaptado: { ...d.plano_adaptado, refeicoes: [...(d.plano_adaptado?.refeicoes || [])] } };
      next.plano_adaptado!.refeicoes![idx] = { ...next.plano_adaptado!.refeicoes![idx], ...patch };
      return next;
    });
  };
  const updateItem = (mIdx: number, iIdx: number, patch: any) => {
    const itens = [...(refeicoes[mIdx].itens || [])];
    itens[iIdx] = { ...itens[iIdx], ...patch };
    updateMeal(mIdx, { itens });
  };
  const addItem = (mIdx: number) => updateMeal(mIdx, { itens: [...(refeicoes[mIdx].itens || []), { alimento: "", quantidade: "" }] });
  const removeItem = (mIdx: number, iIdx: number) => updateMeal(mIdx, { itens: (refeicoes[mIdx].itens || []).filter((_, i) => i !== iIdx) });
  const updateSub = (mIdx: number, sIdx: number, val: string) => {
    const subs = [...(refeicoes[mIdx].substituicoes_feitas || [])];
    subs[sIdx] = val;
    updateMeal(mIdx, { substituicoes_feitas: subs });
  };
  const addSub = (mIdx: number) => updateMeal(mIdx, { substituicoes_feitas: [...(refeicoes[mIdx].substituicoes_feitas || []), ""] });
  const removeSub = (mIdx: number, sIdx: number) => updateMeal(mIdx, { substituicoes_feitas: (refeicoes[mIdx].substituicoes_feitas || []).filter((_, i) => i !== sIdx) });
  const addMeal = () => setDraft((d) => ({
    ...d,
    plano_adaptado: {
      ...d.plano_adaptado,
      refeicoes: [...(d.plano_adaptado?.refeicoes || []), { nome: "Nova refeição", horario: "", itens: [], substituicoes_feitas: [] }],
    },
  }));
  const removeMeal = (idx: number) => setDraft((d) => ({
    ...d,
    plano_adaptado: { ...d.plano_adaptado, refeicoes: (d.plano_adaptado?.refeicoes || []).filter((_, i) => i !== idx) },
  }));

  return (
    <div className="space-y-4 animate-in fade-in-0 slide-in-from-bottom-4 duration-300">
      <Card className="border-primary/40">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-lg flex items-center gap-2"><Pencil className="h-5 w-5 text-primary" /> Revisar e ajustar</CardTitle>
            <CardDescription>Ajuste horários, quantidades e substituições. Clique em "Aplicar ajustes" para confirmar.</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onCancel}><ArrowLeft className="mr-2 h-4 w-4" /> Cancelar</Button>
            <Button onClick={() => onApply(draft)}><CheckCircle2 className="mr-2 h-4 w-4" /> Aplicar ajustes</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label className="text-xs">Resumo do plano adaptado</Label>
          <Textarea
            value={draft.plano_adaptado?.resumo || ""}
            onChange={(e) => setDraft((d) => ({ ...d, plano_adaptado: { ...d.plano_adaptado, resumo: e.target.value } }))}
            rows={2}
          />
        </CardContent>
      </Card>

      <div className="space-y-3">
        {refeicoes.map((r, mIdx) => (
          <Card key={mIdx}>
            <CardHeader className="pb-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_140px_auto] items-end">
                <div>
                  <Label className="text-xs">Nome da refeição</Label>
                  <Input value={r.nome || ""} onChange={(e) => updateMeal(mIdx, { nome: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Horário</Label>
                  <Input placeholder="07:30" value={r.horario || ""} onChange={(e) => updateMeal(mIdx, { horario: e.target.value })} />
                </div>
                <Button size="sm" variant="ghost" onClick={() => removeMeal(mIdx)} className="text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Itens (alimento · quantidade)</Label>
                  <Button size="sm" variant="outline" onClick={() => addItem(mIdx)}><Plus className="mr-1 h-3 w-3" /> Item</Button>
                </div>
                {(r.itens || []).map((it, iIdx) => (
                  <div key={iIdx} className="grid gap-2 grid-cols-[1fr_120px_auto]">
                    <Input placeholder="Alimento" value={it.alimento} onChange={(e) => updateItem(mIdx, iIdx, { alimento: e.target.value })} />
                    <Input placeholder="Qtd" value={it.quantidade} onChange={(e) => updateItem(mIdx, iIdx, { quantidade: e.target.value })} />
                    <Button size="sm" variant="ghost" onClick={() => removeItem(mIdx, iIdx)} className="text-destructive"><X className="h-4 w-4" /></Button>
                  </div>
                ))}
                {(!r.itens || r.itens.length === 0) && <p className="text-xs text-muted-foreground">Nenhum item.</p>}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Substituições feitas</Label>
                  <Button size="sm" variant="outline" onClick={() => addSub(mIdx)}><Plus className="mr-1 h-3 w-3" /> Substituição</Button>
                </div>
                {(r.substituicoes_feitas || []).map((s, sIdx) => (
                  <div key={sIdx} className="flex gap-2">
                    <Input value={s} onChange={(e) => updateSub(mIdx, sIdx, e.target.value)} placeholder="ex: troquei aveia por tapioca" />
                    <Button size="sm" variant="ghost" onClick={() => removeSub(mIdx, sIdx)} className="text-destructive"><X className="h-4 w-4" /></Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
        <Button variant="outline" onClick={addMeal} className="w-full"><Plus className="mr-2 h-4 w-4" /> Adicionar refeição</Button>
      </div>

      <div className="flex justify-end gap-2 pb-4">
        <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button onClick={() => onApply(draft)}><CheckCircle2 className="mr-2 h-4 w-4" /> Aplicar ajustes</Button>
      </div>
    </div>
  );
}

function ProgressStepper({
  steps,
  fatalError,
  onRetry,
}: {
  steps: { key: string; label: string; icon: any; status: "pending" | "active" | "done" | "error"; detail?: string }[];
  fatalError: string | null;
  onRetry: () => void;
}) {
  const done = steps.filter((s) => s.status === "done").length;
  const total = steps.length;
  const pct = Math.round((done / total) * 100);

  return (
    <Card className="border-primary/30 animate-in fade-in-0 slide-in-from-bottom-2 duration-300">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" /> Progresso da adaptação
            </CardTitle>
            <CardDescription>{done} de {total} etapas concluídas</CardDescription>
          </div>
          <div className="text-2xl font-bold text-primary tabular-nums">{pct}%</div>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
          <div className="h-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {steps.map((s) => {
          const Icon = s.icon;
          const color =
            s.status === "done" ? "text-green-600 border-green-500/40 bg-green-500/5"
            : s.status === "active" ? "text-primary border-primary/50 bg-primary/5"
            : s.status === "error" ? "text-destructive border-destructive/50 bg-destructive/5"
            : "text-muted-foreground border-muted bg-muted/20";
          return (
            <div key={s.key} className={`flex items-start gap-3 rounded-md border p-2.5 ${color}`}>
              <div className="mt-0.5">
                {s.status === "active" ? <Loader2 className="h-4 w-4 animate-spin" />
                  : s.status === "done" ? <CheckCircle2 className="h-4 w-4" />
                  : s.status === "error" ? <AlertTriangle className="h-4 w-4" />
                  : <Icon className="h-4 w-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium leading-tight">{s.label}</p>
                {s.detail && <p className="text-xs opacity-80 mt-0.5">{s.detail}</p>}
              </div>
            </div>
          );
        })}

        {fatalError && (
          <div className="mt-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <p className="font-semibold text-destructive flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Não foi possível concluir</p>
            <p className="text-xs text-muted-foreground mt-1">{fatalError}</p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="outline" onClick={onRetry}>Limpar e tentar de novo</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
