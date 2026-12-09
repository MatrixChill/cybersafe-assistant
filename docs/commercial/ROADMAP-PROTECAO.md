# Roadmap de proteção

Estado: 9 de dezembro de 2026. A referência pedida, `github.com/RyanNXZ9/OpenNexus`, devolve 404 na API do GitHub (é privada ou foi removida), por isso não serviu de base. Este roadmap parte do que o CyberSafe já tem. Não há nenhuma integração com o Matrix Code.

| Área | O que já existe | O que falta, reutilizando o existente |
|---|---|---|
| Anti-Stealer | Monitor de processos (`service/process-monitor.ts`), YARA, scoring com evidência forte | Regras YARA e heurísticas para acesso a perfis de browser, carteiras e tokens (Discord, Telegram) por processos sem assinatura. Corre no monitor de processos atual, sem motor novo. |
| Developer Shield | Análise de ficheiros e exclusões | Inspeção de `postinstall`/`preinstall` em `package.json`, de `setup.py` e de scripts de build em pastas de projeto, como verificação a pedido. |
| Archive Inspector | `archive-limits.ts`, `clamav-archive-coverage.ts`, estado inconclusivo para RAR/ZIP | Lista de entradas, profundidade, taxas de compressão (bombas) e nomes com extensão dupla, tudo apresentado no relatório. |
| Script Analyzer | Camada PowerShell em `native-windows`, YARA | Análise estática de `.ps1`, `.vbs`, `.js`, `.bat` e `.sh` (ofuscação, download-and-execute, AMSI bypass) como regras e fatores de scoring. |
| Network Shield passivo | `core/network.ts`, estado da firewall, `wfp-filter` | Inventário passivo de ligações por processo, com reputação local e sem interceção. Fica dentro de `network.ts`. |
| Motor nativo C++ | `packages/native-engine` (PE parser, entropia, hash, scanner) | Mais parsers (ELF, scripts) e uso em lote a partir de `native-engine-bridge.ts`. |
| Correlação multimotor | `core/scoring.ts` combina hash DB, YARA, ClamAV e reexecução | Linha temporal por ficheiro e processo, ligando eventos de USB, rede e tempo real. |
| Centro de investigação | Histórico de análises, relatórios, quarentena | Vista por incidente (artefacto, processo pai, ligações, ações) com exportação JSON e PDF. |
| MATRIX | 162 ficheiros MATRIX (assistente e conhecimento local) | Explicar incidentes da correlação. Sem dependências de serviços externos. |
| Prevenção antes da execução | Tempo real (`realtime-file-queue`), bloqueio de reexecução, guarda USB | Análise de novos executáveis em Downloads e USB antes da primeira abertura, com aviso. O bloqueio forçado fica fora até haver um driver assinado. |
| Computadores fracos | Controlador de recursos, GameMode, adiamento do ClamAV por memória | Perfil "Leve": YARA e hash primeiro, ClamAV a pedido, e medição de RSS em idle no CI. |

Ordem proposta: Archive Inspector, Script Analyzer, Anti-Stealer, Developer Shield, perfil Leve, correlação com o centro de investigação, Network Shield passivo, prevenção antes da execução, alargamento do motor nativo. Cada item entra por PR, com testes, sem motores duplicados.
