import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, HelpCircle, Loader2, Send, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type HelpRecipe = { nome?: string; ingredientes?: string[]; modo_preparo?: string[]; porcoes?: string | number };
type Msg = { role: "user" | "assistant"; content: string };

const LIMIT = 10;
const store = new Map<string, Msg[]>();

export function RecipeHelpButton({ recipe, className = "" }: { recipe: HelpRecipe; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!recipe?.nome && !recipe?.modo_preparo?.length) return null;
  return (
    <>
      <button
        type="button"
        aria-label="Tirar dúvidas sobre esta receita"
        title="Tirar dúvidas sobre esta receita"
        onClick={() => setOpen(true)}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 transition-colors ${className}`}
      >
        <HelpCircle className="h-4 w-4" />
      </button>
      {createPortal(
        <AnimatePresence>{open && <Panel recipe={recipe} onClose={() => setOpen(false)} />}</AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function Panel({ recipe, onClose }: { recipe: HelpRecipe; onClose: () => void }) {
  const key = JSON.stringify([recipe.nome, recipe.ingredientes, recipe.modo_preparo]);
  const [messages, setMessages] = useState<Msg[]>(() => store.get(key) ?? []);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [used, setUsed] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const payload = { nome: recipe.nome, ingredientes: recipe.ingredientes ?? [], modo_preparo: recipe.modo_preparo ?? [], porcoes: recipe.porcoes ?? "" };

  useEffect(() => { store.set(key, messages); endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, key]);
  useEffect(() => {
    supabase.functions.invoke("recipe-assistant", { body: { mode: "status", recipe: payload } })
      .then(({ data }) => { if (typeof data?.used === "number") setUsed(data.used); });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remaining = used === null ? null : Math.max(0, LIMIT - used);
  const blocked = remaining === 0;

  const send = async () => {
    const q = input.trim();
    if (!q || loading || blocked) return;
    const next = [...messages, { role: "user" as const, content: q }];
    setMessages(next); setInput(""); setLoading(true);
    const { data, error } = await supabase.functions.invoke("recipe-assistant", { body: { recipe: payload, messages: next } });
    setLoading(false);
    let errMsg: string | null = null;
    if (error) {
      try { const b = await (error as any).context?.json?.(); errMsg = b?.error; if (typeof b?.used === "number") setUsed(b.used); } catch { /* ignore */ }
      errMsg = errMsg || "Não foi possível responder agora. Tente novamente.";
    }
    if (errMsg || !data?.reply) {
      setMessages([...next, { role: "assistant", content: errMsg || data?.error || "Não foi possível responder agora." }]);
      return;
    }
    setUsed(data.used);
    setMessages([...next, { role: "assistant", content: data.reply }]);
  };

  return (
    <motion.div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/40 p-3"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label="Dúvidas sobre a receita"
        className="flex h-[560px] max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white text-slate-800 shadow-2xl"
        initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: "linear-gradient(135deg,#1a4731,#2d6a4f)" }}>
          <Bot className="h-5 w-5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Assistente da receita</p>
            <p className="truncate text-xs opacity-80">{recipe.nome}</p>
          </div>
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">{remaining === null ? "…" : `${remaining}/${LIMIT}`} perguntas</span>
          <button type="button" aria-label="Fechar" onClick={onClose} className="rounded p-1 hover:bg-white/20"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && (
            <p className="rounded-xl bg-slate-100 p-3 text-sm">Olá! Pergunte o que quiser sobre esta receita: substituições, tempo de preparo, técnicas, conservação ou nutrição. Você pode fazer até {LIMIT} perguntas por receita.</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role === "user" ? "bg-[#2d6a4f] text-white" : "bg-slate-100"}`}>{m.content}</div>
            </div>
          ))}
          {loading && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Pensando…</div>}
          <div ref={endRef} />
        </div>
        <form className="flex gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <Input value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} disabled={blocked || loading}
            placeholder={blocked ? "Limite de perguntas desta receita atingido" : "Digite sua dúvida…"} className="bg-white text-slate-800" />
          <Button type="submit" size="icon" disabled={!input.trim() || blocked || loading} className="bg-[#2d6a4f] hover:bg-[#1a4731]" aria-label="Enviar">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </motion.div>
    </motion.div>
  );
}
