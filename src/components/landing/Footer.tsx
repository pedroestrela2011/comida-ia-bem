import logoSimbolo from "@/assets/logo-simbolo.png.asset.json";
import { Link } from "react-router-dom";
import { Instagram, Facebook, Twitter, Mail } from "lucide-react";
import { SUPPORT_MAILTO } from "@/data/contact";

const Footer = () => {
  const currentYear = new Date().getFullYear();

  const links = {
    produto: [
      { label: "Como Funciona", href: "#como-funciona" },
      { label: "Benefícios", href: "#beneficios" },
      { label: "Preços", href: "#precos" },
    ],
    suporte: [
      { label: "Central de Ajuda", href: "/suporte" },
      { label: "Contato", href: "/suporte" },
      { label: "FAQ", href: "#" },
    ],
  };

  const legalLinks = [
    { label: "Termos de Uso", to: "/termos" },
    { label: "Política de Privacidade", to: "/privacidade" },
    { label: "Aviso de Saúde", to: "/aviso-medico" },
  ];

  const socials = [
    { icon: Instagram, href: "#", label: "Instagram" },
    { icon: Facebook, href: "#", label: "Facebook" },
    { icon: Twitter, href: "#", label: "Twitter" },
    { icon: Mail, href: SUPPORT_MAILTO, label: "Enviar e-mail para o suporte" },
  ];

  return (
    <footer className="bg-card border-t border-border">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-5 gap-6 md:gap-8 mb-8">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-2">
            <Link to="/" className="flex items-center gap-2 mb-4">
              <img src={logoSimbolo.url} alt="ComaFacil" className="w-10 h-10 object-contain" />
              <span className="font-display font-bold text-xl text-foreground">
                ComaFacil
              </span>
            </Link>
            <p className="text-muted-foreground mb-4 max-w-xs">
              Alimentação saudável, gostosa e sem complicação. Transforme sua vida com a ajuda da inteligência artificial.
            </p>
            {/* Social Links */}
            <div className="flex gap-3">
              {socials.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  aria-label={social.label}
                  className="w-10 h-10 bg-muted rounded-full flex items-center justify-center text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
                >
                  <social.icon size={18} />
                </a>
              ))}
            </div>
          </div>

          {/* Links */}
          <div>
            <h4 className="font-semibold text-foreground mb-4">Produto</h4>
            <ul className="space-y-2">
              {links.produto.map((link) => (
                <li key={link.label}>
                  <a href={link.href} className="text-muted-foreground hover:text-primary transition-colors">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-foreground mb-4">Suporte</h4>
            <ul className="space-y-2">
              {links.suporte.map((link) => (
                <li key={link.label}>
                  {link.href.startsWith("/") ? (
                    <Link to={link.href} className="text-muted-foreground hover:text-primary transition-colors">
                      {link.label}
                    </Link>
                  ) : (
                    <a href={link.href} className="text-muted-foreground hover:text-primary transition-colors">
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-foreground mb-4">Legal</h4>
            <ul className="space-y-2">
              {legalLinks.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} className="text-muted-foreground hover:text-primary transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Aviso de saúde */}
        <div className="rounded-xl border border-border bg-muted/50 p-4 md:p-5 mb-8">
          <p className="text-xs leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Aviso importante:</strong> o ComaFacil tem finalidade
            informativa e educativa e não substitui a consulta ou o acompanhamento de nutricionista,
            médico ou outro profissional de saúde habilitado. Os conteúdos são gerados por
            inteligência artificial e os valores nutricionais são estimativas. Pessoas com diabetes,
            hipertensão, alergias, restrições alimentares, gestantes e lactantes devem consultar um
            profissional antes de seguir qualquer sugestão.{" "}
            <Link to="/aviso-medico" className="text-primary underline">
              Leia o aviso completo
            </Link>
            .
          </p>
        </div>

        {/* Bottom */}
        <div className="pt-8 border-t border-border text-center text-sm text-muted-foreground">
          <p>© {currentYear} ComaFacil. Todos os direitos reservados.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
