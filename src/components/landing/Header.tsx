import logoSimbolo from "@/assets/logo-simbolo.png.asset.json";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Menu, X, Lightbulb, Sparkles, LifeBuoy, FileText, ChevronRight } from "lucide-react";
import SupportDialog from "./SupportDialog";
import { Link, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

const navLinks = [
  { id: "precos", label: "Preços" },
  { id: "como-funciona", label: "Como Funciona" },
  { id: "beneficios", label: "Benefícios" },
];

type ActiveInfo = { id: string; top: number };

const Header = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();

  // Destaca o link da seção que está sendo vista enquanto a pessoa rola a página.
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);

      const marker = window.innerHeight * 0.35;
      let closest: ActiveInfo | null = null;
      navLinks.forEach(({ id }) => {
        const el = document.getElementById(id);
        if (!el) return;
        const top = el.getBoundingClientRect().top;
        if (top <= marker && (!closest || top > closest.top)) closest = { id, top };
      });
      setActiveId(closest ? closest.id : null);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
    setActiveId(id);
  };

  const closeAnd = (fn: () => void) => () => {
    setIsMobileMenuOpen(false);
    fn();
  };
  const mobileItems = [
    { label: "Como Funciona", icon: Lightbulb, action: closeAnd(() => scrollToSection("como-funciona")) },
    { label: "Benefícios", icon: Sparkles, action: closeAnd(() => scrollToSection("beneficios")) },
    { label: "Suporte", icon: LifeBuoy, action: closeAnd(() => setSupportOpen(true)) },
    { label: "Termos de Serviço", icon: FileText, action: closeAnd(() => navigate("/termos-de-servico")) },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? "bg-background/95 backdrop-blur-md shadow-md"
          : "bg-transparent"
      }`}
    >
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16 md:h-20">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2">
            <img src={logoSimbolo.url} alt="ComaFacil" className="w-10 h-10 object-contain" />
            <span className="font-display font-bold text-xl text-foreground">
              ComaFacil
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-8">
            {navLinks.map((link) => {
              const active = activeId === link.id;
              return (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(link.id);
                  }}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "relative py-1 font-medium transition-colors",
                    active ? "text-primary" : "text-foreground/80 hover:text-primary"
                  )}
                >
                  {link.label}
                  {active && (
                    <motion.span
                      layoutId="nav-underline"
                      className="absolute left-0 right-0 -bottom-1 h-[3px] rounded-full bg-primary"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                </a>
              );
            })}
            <button onClick={() => setSupportOpen(true)} className="py-1 font-medium text-foreground/80 hover:text-primary transition-colors">
              Suporte
            </button>
            <Link to="/termos-de-servico" className="py-1 font-medium text-foreground/80 hover:text-primary transition-colors">
              Termos
            </Link>
          </nav>

          {/* CTA Button */}
          <div className="hidden md:block">
            <Link to="/cadastro">
              <Button size="lg" className="font-semibold shadow-lg hover:shadow-xl transition-shadow">
                Comece Já
              </Button>
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            className="md:hidden p-2 text-foreground"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu size={24} />
          </button>
        </div>

      </div>

      {/* Mobile Menu Panel */}
      {createPortal(<AnimatePresence>
        {isMobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-[60]">
            <motion.div
              className="absolute inset-0 bg-black/40"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <motion.div
              role="dialog" aria-modal="true" aria-label="Menu"
              className="absolute top-0 left-0 right-0 m-2 rounded-2xl bg-white shadow-xl p-4"
              initial={reduceMotion ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-display font-bold text-lg text-foreground">Menu</span>
                <button onClick={() => setIsMobileMenuOpen(false)} aria-label="Fechar menu" className="p-2 rounded-full hover:bg-secondary text-foreground">
                  <X size={22} />
                </button>
              </div>
              <nav className="flex flex-col">
                {mobileItems.map(({ label, icon: Icon, action }) => (
                  <button
                    key={label}
                    onClick={action}
                    className="flex items-center gap-3 py-4 px-2 border-b border-border last:border-0 text-left text-base font-medium text-foreground hover:text-primary"
                  >
                    <Icon size={20} className="text-primary shrink-0" />
                    <span className="flex-1">{label}</span>
                    <ChevronRight size={18} className="text-muted-foreground/60" />
                  </button>
                ))}
              </nav>
              <Link to="/cadastro" onClick={() => setIsMobileMenuOpen(false)}>
                <Button className="w-full mt-4 h-12 font-semibold">Comece Já</Button>
              </Link>
            </motion.div>
          </div>
        )}
      </AnimatePresence>, document.body)}
      <SupportDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </header>
  );
};

export default Header;
