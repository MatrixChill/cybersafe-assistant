# Roadmap comercial

Estado: proposta de 9 de dezembro de 2026, independente da distribuição Stable (que continua NO-GO). Os preços são hipóteses para validar. Não houve nenhuma contratação, cobrança ou recolha de dados.

## Princípio

O núcleo continua open source (MIT). A receita vem de serviços, de infraestrutura e de conveniência. Não vem de fechar a proteção básica.

## Edições

| Edição | Para quem | Conteúdo | Preço indicativo |
|---|---|---|---|
| Community | Todos | Núcleo completo, local, sem conta | Grátis |
| Supporter | Quem quer apoiar | O mesmo binário da Community, mais um selo, acesso antecipado a previews e voto no roadmap | 3 a 5 €/mês (doação recorrente) |
| Research | Investigação não comercial | Community mais o adaptador VirusTotal público, com a chave do próprio utilizador | Grátis, só depois de confirmar os termos do VirusTotal |
| Professional | Técnicos e freelancers | Relatórios profissionais, perfis de cliente, reputação com licença comercial, suporte por email | 30 a 60 €/ano por técnico |
| Business | PME | Consola web, gestão de dispositivos, políticas, relatórios agregados | 2 a 4 €/dispositivo/mês |
| Education | Escolas | Business com desconto e o simulador de formação | Gratuito ou simbólico para escolas públicas |

## Outras receitas

- Suporte técnico pago: instalação, limpeza e relatório por incidente.
- Parcerias com lojas de informática: instalação e relatório de saúde como serviço da loja, com comissão ou licença Business.
- GitHub Sponsors, donativos (Open Collective ou Liberapay) e patrocínios com logótipo no site.

## Custos operacionais (a orçamentar)

Domínio e alojamento, base de dados gerida, email transacional, backups, faturação certificada (AT), contabilista, seguro de responsabilidade, licença comercial de reputação e tempo de suporte. Os custos variáveis dependem do número de dispositivos Business.

## Concorrência

Microsoft Defender (gratuito e integrado), Malwarebytes, ESET, Bitdefender e ClamAV/ClamWin. O diferencial do CyberSafe: é open source e transparente, funciona localmente, tem interface em PT-PT, MATRIX explicativo e foco em ensino e em lojas locais. Os preços dos concorrentes ficam por recolher de fontes oficiais.

## Compatibilidade de licenças

- MIT: permite edições pagas e serviços.
- ClamAV (GPLv2): pode ser distribuído em edições pagas, cumprindo a obrigação de fonte correspondente. O ClamAV corre como processo separado.
- UnRAR: a licença proíbe recriar o algoritmo RAR e não proíbe a venda. Falta confirmar com a SignPath.
- VirusTotal público: fica excluído de qualquer edição paga ou com fim comercial (ver `ARQUITETURA-EDICOES-VIRUSTOTAL.md`).
- SignPath Foundation: só assina projetos open source. A edição Professional/Business, se tiver código fechado, precisa de outro certificado. Se for o mesmo código aberto com serviços pagos à parte, está na pergunta à SignPath. Isto fica por confirmar na resposta deles.

## Fases

1. Agora: GitHub Sponsors, página de donativos e site com edições "em breve".
2. Depois da Stable assinada: Supporter e suporte pago.
3. Com um piloto de 1 a 2 lojas: Professional.
4. Com a infraestrutura validada em testes: Business e Education.
