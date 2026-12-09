# Infraestrutura comercial e requisitos legais

Estado: investigação de 9 de dezembro de 2026. Nada está contratado nem ativo. Isto não é aconselhamento jurídico: deve ser validado por um contabilista ou jurista antes de qualquer venda.

## Arquitetura proposta

- Contas e organizações: tabelas `organizations`, `users`, `memberships` (papéis owner, admin, technician, viewer) e `devices`. Isolamento entre clientes com `org_id` em todas as linhas e políticas RLS no Postgres.
- Dispositivos: inscrição por código de uso único. Cada dispositivo tem a sua chave, e o cliente envia apenas estado e resumos de análise, nunca ficheiros.
- Subscrições e faturação: Stripe (só em modo de teste até haver autorização), com webhooks idempotentes. A fatura legal é emitida em software certificado pela AT.
- Portal de clientes: dispositivos, relatórios, faturas e pedidos de suporte.
- Dashboard empresarial: estado agregado, alertas e políticas por grupo.
- Relatórios profissionais: PDF gerado a partir do relatório local existente.
- Suporte: tickets com SLA por edição.
- Desenvolvimento só local (Postgres em Docker, Stripe test mode, email de teste) e sem dados reais.

## Portugal e União Europeia

- RGPD: base legal por finalidade, registo de atividades, DPA com subcontratantes, minimização (sem conteúdo de ficheiros), exportação e eliminação de conta, e DPIA se houver monitorização de dispositivos de trabalhadores. Contacto com a CNPD se necessário.
- Cyber Resilience Act (Regulamento (UE) 2024/2847): as obrigações de reporte de vulnerabilidades exploradas aplicam-se desde setembro de 2026 e as restantes desde dezembro de 2027. Uma edição vendida é atividade comercial e exige avaliação de conformidade, gestão de vulnerabilidades, SBOM e suporte durante o período definido. O núcleo open source mantido sem monetização tem um regime mais leve. Estas datas e enquadramentos devem ser confirmados no texto oficial.
- Fiscal: atividade aberta nas Finanças (CAE de software), faturação certificada, IVA (regime de isenção do art. 53.º do CIVA até ao limite em vigor) e IVA OSS para vendas digitais a consumidores noutros Estados-membros.
- Consumidores: direito de livre resolução de 14 dias em conteúdos digitais (com exceção mediante consentimento expresso), termos e condições, e livro de reclamações eletrónico.
- Menores: se a edição Education tratar dados de alunos, aplicam-se regras de consentimento parental.

## Decisões que cabem ao mantenedor

Abertura de atividade, escolha do processador de pagamentos, contratação de alojamento e domínio, e validação jurídica.
