# Checkpoint de desenvolvimento — 9 de dezembro de 2026

Este documento fecha a sessão de 9/12 e é o ponto de partida para a seguinte. Não contém credenciais.

Para cada item, distingue-se:

- **implementado**: o código existe;
- **compilado**: passa o build ou o typecheck;
- **testado**: passa testes automáticos com dados sintéticos;
- **comprovado**: foi observado em execução real, no laboratório ou no runner da CI.

## 1. Estado geral

- **Windows Stable:** continua NO-GO.
- **Releases e website:** nenhuma release e nenhum website publicados nesta sessão.
- **Pagamentos:** não foi ativado nenhum pagamento.
- **Matrix Code:** não existe qualquer integração.
- **PR #34:** o trabalho do dia está todo neste PR (branch `codex/anti-stealer-event-sources`), à espera de revisão humana. Não foi integrado.
- **CI do PR #34:**
  - O último commit, `215b2b8`, tem a CI a decorrer.
  - A CI de `eb69bd8` provou a captura ETW real.
  - Essa mesma CI falhou noutro teste: as sugestões do assistente para o Network Shield não tinham resposta conhecida. O erro foi corrigido em `215b2b8`.

## 2. PRs

### Integrados a 9/12

| PR | Conteúdo |
|---|---|
| #29 | Tracker e handoff |
| #30 | Script Analyzer |
| #31 | Developer Shield |
| #32 | Site Orbital (sem publicação) |
| #33 | Núcleo do Anti-Stealer |

### Abertos

| PR | Conteúdo | Estado |
|---|---|---|
| #34 | Anti-Stealer: monitores ETW e fanotify, mais Network Shield passivo | À espera de revisão |
| #4 | Documentação de downloads | Anterior a esta sessão; não mexido |

## 3. Commits do PR #34 nesta sessão (por ordem)

| Commit | O que fez |
|---|---|
| `9b86956` | Empacotamento dos monitores, cache de execuções no Linux, script ETW, benchmark, correções de UI |
| `915f3f2` | Tabelas de medição em `docs/anti-stealer/FONTES-DE-EVENTOS.md` |
| `915a55f` | Ultra Lite: deduplicação sob pressão e avaliação antecipada |
| `d632dfa` | Passo de captura ETW real no runner Windows da CI |
| `df5d5bf` | Contrato de empacotamento com 6 recursos |
| `1ce77a9` | Núcleo do Network Shield |
| `2c32b0e` | Leitura de DNS e proxy WinHTTP no Windows e de `resolv.conf` no Linux |
| `ee56d5d` | Script ETW: espera compatível com pwsh 7 |
| `9fa28d9` | Runtime do Network Shield no serviço |
| `3708806` | Ligação ao serviço e canal IPC só de leitura |
| `27fd006` | Página do Network Shield |
| `bb4aaba` | stdout do monitor ETW sem buffer |
| `3e1fe66` | Tracker e handoff |
| `eb69bd8` | Fragmento de caminho do ensaio ETW sem barra final |
| `215b2b8` | Respostas do assistente sobre o Network Shield |
| — | Este checkpoint |

## 4. Anti-Stealer

### Monitores nativos

- **ETW (Windows) e fanotify (Linux):** ligados ao serviço. Só registam metadados (processo, caminho, hora) e nunca leem o conteúdo dos ficheiros. Estado: implementados, compilados e testados.

### Empacotamento

- Os monitores vão nos instaladores Windows e Linux, com verificação de bytes.
- O contrato de empacotamento tem 6 `extraResources`.
- Estado: implementado e testado. A instalação e a remoção por um instalador real não foram repetidas nesta sessão.

### ETW: prova real

Comprovado no runner Windows da CI (máquina descartável, com Defender em tempo real desligado pela própria imagem), com dados sintéticos:

- 200 leitores sintéticos;
- 1064 aberturas captadas, contra um mínimo esperado de 241;
- 1063 vistas pelo monitor;
- 0 eventos perdidos;
- executável identificado em 464 eventos;
- memória privada do monitor de 4,27 MB.

Falta validar no PC real, onde o Defender está ativo.

### Correções que permitiram a prova

1. **stdout sem buffer.** No CRT da Microsoft, `_IOLBF` equivale a buffer completo: as linhas ficavam retidas e perdiam-se ao terminar o processo.
2. **Fragmento de caminho sem barra final.** Um argumento a terminar em `\"` era lido como aspa escapada, por isso o filtro nunca coincidia.
3. **Espera dos leitores.** `Wait-Process` falha no pwsh 7 e foi substituído por `WaitForExit`.

### Identificação de processos no Linux

- A identidade é `pid@start`: um PID reutilizado nunca herda eventos de outro processo.
- A cache de execuções está limitada a 4096 entradas.
- Teste de atribuição: 1001 de 1001 eventos, 0 atribuições erradas.

### Teste de 20 minutos no Linux

Comprovado no laboratório Arch, com fixtures sintéticas:

- 1170 acessos abertos e 1170 detetados, nenhum perdido;
- memória RSS estável em 4,3 MB do início ao fim;
- 1 processo de vida muito curta ficou sem executável identificado. Fica marcado como desconhecido e não é atribuído a outro processo.

Medições anteriores: 50 execuções/s durante 60 s gastaram 170 ms de CPU; 200 execuções/s durante 30 s gastaram 290 ms.

### Filas do Ultra Lite

- **Funcionamento:**
  - a fila é limitada;
  - quando passa de metade, os duplicados (mesmo processo e mesmo caminho) são contados à parte;
  - a avaliação é antecipada no máximo uma vez por segundo;
  - o excesso conta como perdido e marca a cobertura como parcial, por isso a perda nunca é silenciosa.
- **Estado:** implementado e testado. O resultado abaixo vem de uma simulação de 10 minutos e não de uso real.

| Carga | CPU (10 min) | Latência p95 | Perdidos |
|---|---|---|---|
| 50/s | 110 ms | 3,7 ms | 0 |
| 200/s | 374 ms | 4,1 ms | 0 |
| 200/s, todos processos distintos | 2063 ms | 37 ms | 0 |

### Interface, histórico, notificações e exportação

- **Funcionalidades:**
  - página com estados observado, inferido, suspeita e confirmado;
  - filtros acessíveis;
  - histórico limitado;
  - notificações configuráveis;
  - exportação anonimizada.
- **Estado:** implementado e testado. Foi verificado visualmente com uma conta de teste e dados fictícios.

### Validações pendentes

- ETW no PC real, com o Defender ativo. Exige autorização para execução privilegiada.
- Impacto durante jogos reais.
- Reinício do serviço e mudança de perfil durante uma captura.
- Comportamento durante análises dos outros motores.

## 5. Network Shield passivo

### Implementação

- **Núcleo** (`core/src/network-shield.ts`):
  - diferenças de firewall, DNS e proxy entre leituras;
  - nenhuma alteração é registada quando um dos lados está indisponível;
  - correlação com processos sinalizados só quando PID, executável e hora coincidem;
  - histórico com até 500 entradas, 30 dias, deduplicado por hora.
- **Serviço** (`service/src/network-shield-runtime.ts`):
  - leitura a cada 60 s (Equilibrado), 180 s (Económico) ou 300 s (Ultra Lite);
  - a primeira leitura serve só de referência;
  - histórico em `network-shield-history.json`, escrito com permissões 0600;
  - regista o custo de cada recolha.
- **IPC:** um único comando só de leitura, `networkshield.getState`, nas listas de leitura permitidas. O renderer não tem privilégios.
- **Interface:** página Network Shield com cobertura, estado atual, alterações e limites. Tem entrada na navegação e respostas no assistente.

### Estado

- Implementado, compilado e testado:
  - 10 testes no núcleo e nativo;
  - 6 testes no runtime;
  - 3 testes de UI;
  - assistente e barra lateral incluídos nos 51 testes da última corrida.
- Ainda não foi aberto na app em execução.
- Ainda não foi medido numa máquina real.

### Fontes suportadas

- **Windows:** firewall por perfil, DNS (`Get-DnsClientServerAddress`), proxy WinHTTP e ligações.
- **Linux:** DNS (`/etc/resolv.conf`) e proxy pelas variáveis de ambiente.

### Limitações e trabalho pendente

- **Proxy por utilizador no Windows (WinINET):** o serviço não o consegue ler; precisa de um leitor do lado do utilizador.
- **Firewall no Linux:** sem fonte; a cobertura aparece como parcial.
- **Notificações:** ainda não existem.
- **Validação gráfica na app real:** pendente.
- **Consumo de CPU e memória em execução real:** por medir. Os campos de custo já existem.

## 6. Problemas e correções da sessão

| Problema | Correção |
|---|---|
| O contrato de empacotamento esperava 5 recursos | Passou a 6 (`df5d5bf`) |
| `Wait-Process` falhava no pwsh 7 | `WaitForExit` (`ee56d5d`) |
| ETW captava 0 eventos | stdout sem buffer (`bb4aaba`) e fragmento sem barra final (`eb69bd8`) |
| Sugestões do assistente sem resposta | Intenção `network-shield` (`215b2b8`) |
| O soak bloqueava à espera do próprio monitor | Passou a esperar só pelos PIDs dos leitores; script com LF |

## 7. Decisões técnicas

- O Network Shield só lê configurações. Não interceta tráfego, não sonda equipamentos externos e não altera definições.
- O DNS e o proxy do Windows são lidos por consultas fixas, independentes da língua do sistema, sem interpretar texto do `netsh`.
- Não há exceções absolutas por nome ou assinatura. Um PID reutilizado nunca herda eventos.
- Nada é enviado automaticamente para fora do computador.
- A prova ETW fica no runner da CI, para não tocar no PC principal sem autorização.

## 8. Artefactos e evidências

| O quê | Onde |
|---|---|
| Benchmarks Ultra Lite | `output/anti-stealer-perf/runtime-windows.json` e `runtime-windows-v2.json`, no worktree `anti-stealer`; ficheiros locais, fora do Git |
| Medições documentadas | `docs/anti-stealer/FONTES-DE-EVENTOS.md` |
| Prova ETW | Registo da run 48359604275 da CI (passo "Anti-Stealer — captura ETW real com dados sintéticos"). Os registos da CI expiram; os números estão copiados na secção 4. |
| Script ETW | `scripts/anti-stealer/validate-etw.ps1` |
| Benchmark | `scripts/anti-stealer/bench-runtime.mjs` |

## 9. Bloqueios externos e autorizações necessárias

- **ETW no PC principal:** autorização para execução privilegiada, com o Defender ativo e sem contornar o UAC.
- **Revisão humana do PR #34:** obrigatória antes do merge.
- **Assinatura:** SignPath Foundation e Authenticode à espera de aprovação externa.
- **Windows Stable:** fica NO-GO até haver assinatura e validação real.

## 10. Ordem para a próxima sessão

**P0 — concluir a proteção atual**

1. Confirmar a CI de `215b2b8` (ou do último commit).
2. Resolver eventuais falhas do ETW.
3. Concluir a revisão do PR #34.
4. Validar o Network Shield na app.
5. Completar o Network Shield: notificações, proxy por utilizador, firewall no Linux.
6. Medir o desempenho dos novos módulos.

**P1 — expansão da proteção**

7. Centro avançado de investigação.
8. MATRIX avançado.
9. Proteção antes da execução.
10. Integração geral dos módulos.
11. Otimização avançada.
12. Testes em computadores fracos.
13. Validação Windows e Linux.

**P2 — preparação comercial (em ambiente de teste)**

14. GitHub Sponsors.
15. CyberSafe Supporter.
16. Donativos.
17. Serviços profissionais.
18. CyberSafe Education.
19. CyberSafe Business.
20. Portal de clientes.
21. Contas, organizações e permissões.
22. Gestão de dispositivos.
23. Subscrições e pagamentos.

A proteção base continua gratuita e de código aberto.

**Em paralelo:**

- SignPath e Authenticode;
- licenciamento;
- compilações reproduzíveis;
- atualizador seguro;
- NigorOS Preview 4 e feedback do Higor;
- website Orbital em PT e EN, sem publicação;
- distribuição Windows Stable, que continua NO-GO.
