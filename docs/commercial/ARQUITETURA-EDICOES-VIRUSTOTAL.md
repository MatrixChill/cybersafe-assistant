# Edições e isolamento do VirusTotal

Estado: proposta técnica, 9 de dezembro de 2026. Nada disto altera ainda os builds.

## O que diz o VirusTotal

- A API pública não pode ser usada em produtos ou serviços comerciais. Quem não cumprir pode ser banido de forma permanente ([Public vs Premium API](https://docs.virustotal.com/reference/public-vs-premium-api), [Getting started](https://docs.virustotal.com/reference/getting-started)).
- Os usos previstos são não comerciais ou académicos. O uso comercial exige a API Premium ([diferenças](https://docs.virustotal.com/docs/difference-public-private)).
- O VirusTotal não pode substituir um antivírus ([API Overview](https://docs.virustotal.com/docs/api-overview)). Isto aplica-se a todas as edições, incluindo a Community.
- O software livre sem benefício comercial pode pedir uma chave partilhada ([artigo de suporte](https://support.virustotal.com/hc/en-us/articles/115002091329)).
- Falta ler os Termos de Serviço completos em vigor antes de distribuir a Research.

## Onde o VirusTotal está ligado hoje

- `packages/core/src/virustotal.ts`, exportado por `core/src/index.ts`.
- `packages/service/src/engine.ts`: `new VirusTotalClient()`, contributo para o score (linha ~3543) e `analyze_process` (~3727).
- `packages/desktop/src/reputation.ts`: chave, consentimento e quotas.
- UI: `ReputationSection.tsx` e `TaskManagerPage.tsx`.

## Proposta

1. Interface `ReputationProvider` em `core`, com um `NullReputationProvider` por omissão. O motor só conhece a interface.
2. O adaptador VirusTotal muda para um pacote próprio, `@cybersafe/reputation-virustotal`, carregado por registo explícito.
3. Edição definida em build com `CYBERSAFE_EDITION=community|research|professional`, escrita em `product-edition.json` e incluída no manifesto do artefacto.
4. Professional: o bundler não inclui o pacote. Um teste de CI falha se `virustotal.com` ou `VirusTotalClient` aparecerem no asar ou nos bundles.
5. Community e Research: consulta opcional por hash, com consentimento, chave do próprio utilizador guardada no cofre do sistema (safeStorage), quotas de 4 pedidos por minuto e 500 por dia, e nenhum envio de ficheiros.
6. Professional: reputação só através de um fornecedor com licença comercial (VirusTotal Premium ou outro com contrato), ligado à mesma interface.

## Limites

- A separação serve para cumprir os termos. Não é uma forma de os contornar. Uma edição paga, ou com receitas que dependam dela, não usa a API pública.
- A edição Research só é distribuída depois de os Termos de Serviço em vigor serem confirmados.
- Nenhuma credencial exposta anteriormente é reutilizada.
