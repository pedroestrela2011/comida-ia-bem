- [x] Auditar rotas, chamadas diretas e funções do servidor contra novas telas brancas por configuração ausente.
- [x] Validar os endereços públicos (36/36 sem erro) e 13/14 funções do servidor.
- [x] Configurar o aviso automático do Stripe no modo de teste e confirmar que o segredo é reconhecido; pagamentos reais não foram testados.
- [x] Corrigir a tela branca da publicação garantindo a configuração pública de conexão.
- [x] Validar a inicialização e publicar a correção no domínio principal.
- [x] Adicionar Acompanhamento Alimentar ao Meu Progresso com cardápio semanal, refeições e substituições por texto/foto.
- [x] Integrar visão/resumo semanal, Início, conquistas opcionais e lembrete das 21h.
- [x] Verificar cálculos e bloqueios do acompanhamento.
- [x] Unificar os preços e benefícios exibidos na escolha de planos, cadastro, página inicial e configurações.
- [x] Verificar os preços e benefícios na escolha do cadastro e página de planos, sem alterar a cobrança no Stripe.
- [x] Deixar a lista de compras interativa.
- [x] Remover exigências de composição e medidor de força das telas de senha, preservando proteções essenciais.
- [x] Verificar cadastro real com seis letras, sem números, símbolos ou maiúsculas: aprovado e encaminhado ao onboarding.
- [x] Exibir comafacil.suporte@gmail.com no suporte, rodapé e contatos legais.
- [x] Testar o envio e o armazenamento de uma mensagem de suporte, removendo apenas o registro de teste.
- [x] Confirmar que avisos automáticos ao Gmail dependem da configuração e verificação do domínio de envio.
- [x] Painel do menu mobile com Como Funciona, Benefícios, Suporte e Termos de Serviço; Suporte e Termos também no cabeçalho desktop.
- [ ] Informar o número de WhatsApp do suporte (aguardando o usuário).

- [x] Atualizar os identificadores de cobrança do Stripe e preservar reconhecimento de assinaturas anteriores.
- [x] Testar os três planos (checkout criado sem pagamento) e implantar checkout, checkout do responsável, confirmação e webhook.

- [x] Tratar bloqueio de checkout por idade nas configurações, escolha de plano e verificação de e-mail, preservando a contratação pelo responsável.
- [x] Verificar com conta adolescente que o clique abre o fluxo do responsável sem chamar o checkout direto.


- [x] Aplicar as correções selecionadas de autorização, pontos, conquistas, chat e consentimento.
- [ ] Verificação independente de idade para os alertas de data de nascimento auto-declarada (aguardando provedor/decisão do usuário).

- [x] Corrigir leitura de dietas por plano, remetente de receitas, datas de PDFs e repetição de retirada de consentimento.
- [ ] Impedir recompensas por PDFs não verificáveis (aguardando autorização para suspender essas recompensas ou transferir a geração ao servidor).
