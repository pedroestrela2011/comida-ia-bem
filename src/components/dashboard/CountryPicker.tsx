import { useMemo, useState } from "react";
import { Check, Globe, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { COUNTRIES } from "@/data/countries";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function CountryPicker({ value, onChange, max }: { value: string[]; onChange: (v: string[]) => void; max: number }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => COUNTRIES.filter((c) => norm(c).includes(norm(q.trim()))), [q]);
  const toggle = (c: string) => {
    if (value.includes(c)) return onChange(value.filter((v) => v !== c));
    if (max === 1) return onChange([c]);
    if (value.length >= max) return;
    onChange([...value, c]);
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
        <Globe className="h-3.5 w-3.5" />
        {max === 1 ? "Escolha 1 país (opcional)" : `Escolha até ${max} países (opcional) — ${value.length}/${max}`}
      </p>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((c) => (
            <button key={c} type="button" onClick={() => toggle(c)} className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs text-primary-foreground">
              {c} <X className="h-3 w-3" />
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar país..." className="pl-9" aria-label="Pesquisar país" />
      </div>
      <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border p-2">
        {list.length === 0 && <p className="text-xs text-muted-foreground p-1">Nenhum país encontrado.</p>}
        {list.map((c) => {
          const on = value.includes(c);
          const disabled = !on && max > 1 && value.length >= max;
          return (
            <button key={c} type="button" disabled={disabled} onClick={() => toggle(c)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"} disabled:opacity-40`}>
              {on && <Check className="h-3 w-3" />}{c}
            </button>
          );
        })}
      </div>
    </div>
  );
}
