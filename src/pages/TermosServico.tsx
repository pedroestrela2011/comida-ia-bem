import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import LegalPage, { LegalSection } from "@/components/legal/LegalPage";
import { Button } from "@/components/ui/button";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/data/contact";

const sections: [string, string][] = [
  ["1. Aceitação dos termos", "Ao criar uma conta ou utilizar o ComaFacil, você declara que leu e concorda com estes Termos de Serviço. Se não concordar, não utilize a plataforma."],
  ["2. Descrição do serviço", "O ComaFacil é uma plataforma digital que usa inteligência artificial para sugerir cardápios, receitas, listas de compras, análises de pratos e acompanhamento da alimentação."],
  ["3. Cadastro e conta do usuário", "Para usar o serviço, é preciso criar uma conta com informações verdadeiras. Você é responsável por manter sua senha em segurança e por todas as atividades realizadas na sua conta."],
  ["4. Planos e pagamentos", "O ComaFacil oferece planos de assinatura com recursos diferentes. Os valores e condições são apresentados antes da contratação, e os pagamentos são processados por um provedor externo seguro."],
  ["5. Cancelamento", "Você pode cancelar sua assinatura a qualquer momento. O cancelamento interrompe as próximas cobranças, e o acesso continua disponível até o fim do período já pago, respeitado o direito de arrependimento previsto em lei."],
  ["6. Uso adequado", "Não é permitido usar a plataforma para fins ilegais, compartilhar sua conta, tentar burlar limites de uso ou acessar sistemas e informações sem autorização."],
  ["7. Limitação de responsabilidade", "Buscamos manter o serviço disponível e preciso, mas podem ocorrer falhas, interrupções ou imprecisões nas sugestões geradas. Esta cláusula não limita direitos garantidos pela legislação do consumidor."],
  ["8. Aviso de saúde", "O conteúdo da plataforma é informativo e não substitui a orientação de um nutricionista, médico ou outro profissional de saúde. Consulte um profissional antes de mudanças importantes na alimentação."],
  ["9. Alterações nos termos", "Estes termos podem ser atualizados. Mudanças relevantes serão comunicadas na plataforma ou por e-mail, e a versão mais recente ficará sempre disponível nesta página."],
];

const TermosServico = () => {
  const navigate = useNavigate();
  return (
    <LegalPage title="Termos de Serviço" updatedAt="1 de dezembro de 2026">
      <Button variant="outline" onClick={() => navigate(-1)} className="gap-2">
        <ArrowLeft size={16} /> Voltar
      </Button>
      {sections.map(([t, p]) => (
        <LegalSection key={t} title={t}><p>{p}</p></LegalSection>
      ))}
      <LegalSection title="10. Contato">
        <p>
          Dúvidas sobre estes termos? Escreva para{" "}
          <a href={SUPPORT_MAILTO} className="text-primary underline break-all">{SUPPORT_EMAIL}</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
};

export default TermosServico;
