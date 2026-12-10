# Transferência de contexto: CyberSafe Assistant

Para retomar o trabalho mais recente, consultar o [handoff de 10 de dezembro](docs/development/HANDOFF-CODEX.md).

## Produto e expansão · 9 de dezembro

- SignPath: consulta enviada pelo mantenedor a 9 de dezembro. Aguarda resposta.
- Recursos visuais: inventário no PR #22 (merged). O mantenedor confirmou que gerou o logótipo no ChatGPT. Os ícones da bandeja passaram a ser gerados pelo projeto.
- Nigor Preview 4 (`0.2.6rc1-9`, fonte `2445603`): pacote compilado no laboratório, 124 testes `check()` passaram, SHA-256 `a7989d2d…ded938`. Publicada como pré-release experimental (instalação manual, hashes verificados após o download). O canal de atualizações só aceita versões `X.Y.Z`, por isso esta release não tem manifesto assinado (decisão do mantenedor). Ver `docs/nigor-handoff/PREVIEW-4.md`.
- Edições e VirusTotal: [PR #24](https://github.com/MatrixChill/cybersafe-assistant/pull/24) (merged). `CYBERSAFE_EDITION` escolhe community, research ou professional no build. A Professional não leva o adaptador, o endpoint, a configuração da chave nem os canais IPC de reputação. O job de CI `edition-split` compila community e professional e verifica os artefactos. O cliente do serviço, que não tinha chave e estava sempre desativado, foi substituído por um fornecedor desativado. A edição Research só é distribuída depois de confirmada a elegibilidade.
- Roadmap de proteção:
  1. Correlação multimotor: [PR #25](https://github.com/MatrixChill/cybersafe-assistant/pull/25) (merged). Mede a concordância entre motores e agrupa eventos em incidentes. Não altera o veredicto.
  2. Motor nativo: [PR #27](https://github.com/MatrixChill/cybersafe-assistant/pull/27) (merged). Corrige uma leitura fora dos limites na tabela de secções e reporta o overlay do PE, com peso baixo. Teve 3 de 3 testes no laboratório Arch, também com ASan.
  3. Archive Inspector: [PR #28](https://github.com/MatrixChill/cybersafe-assistant/pull/28) (merged). Achados a partir dos metadados ZIP, sem extração. Suíte core local: 1248 testes passam e nenhum falha.
  4. Script Analyzer: [PR #30](https://github.com/MatrixChill/cybersafe-assistant/pull/30) (merged).
  5. Developer Shield: [PR #31](https://github.com/MatrixChill/cybersafe-assistant/pull/31) (merged).
  6. Anti-Stealer: [PR #33](https://github.com/MatrixChill/cybersafe-assistant/pull/33) integrado a 9 de dezembro. [PR #34](https://github.com/MatrixChill/cybersafe-assistant/pull/34) aberto, à espera de revisão: monitores ETW (Windows) e fanotify (Linux) ligados ao serviço, empacotados nos instaladores com verificação de bytes, página com estados, filtros, notificações e exportação anonimizada (validada visualmente com conta de teste e dados fictícios). Linux: 1001/1001 eventos, 0 atribuições erradas, 4,3 MB em 20 min a 50 execuções/s. Ultra Lite sem perdas até 200 eventos/s em simulação (fila limitada com avaliação antecipada). **ETW:** os primeiros ensaios na CI captaram 0 eventos; as causas foram o buffer do stdout (corrigido em `bb4aaba`) e o fragmento de caminho mal citado, corrigido em `eb69bd8`. Prova real no runner da CI: 1064 aberturas captadas (mínimo esperado 241), 0 perdidas, 4,27 MB. Falta repetir no PC real com o Defender ativo. **Falta:** captura ETW real com prova, impacto durante jogos reais, revisão humana do PR. Estado público: Planeado.
  7. Network Shield passivo (no mesmo PR #34): núcleo de alterações de firewall, DNS e proxy, correlação com processos sinalizados (PID, executável e hora têm de coincidir), runtime no serviço, canal IPC só de leitura e página. Só lê configuração; não interceta tráfego nem altera definições. A 10/12: proxy da conta no Windows (lido pela app, `reg.exe`, 30 ms), firewall no Linux pelo systemd, notificações configuráveis, validação visual na app com conta de teste e dados fictícios (corrigiu o breadcrumb vazio) e custo medido: 1,5 s por recolha (mediana, quase tudo arranque do PowerShell), até 77 ms de CPU no Node. Documentação em [docs/network-shield/NETWORK-SHIELD.md](docs/network-shield/NETWORK-SHIELD.md). Ainda a 10/12 (segunda parte): alertas para mudanças do proxy da conta (`8fd0da6`); firewall, DNS e WinHTTP numa só consulta PowerShell, com 4031 ms → 2328 ms de CPU por recolha, -42% (`70e676d`); correção: o firewall do Linux nunca era lido pelo runtime, agora é, marcado como "serviço ativo; regras não verificadas sem privilégios" depois de confirmar no laboratório que sem root as regras não são legíveis (`a8de85c`); Linux medido no laboratório, cerca de 5 ms e 2 ms de CPU por recolha. CI: corrida do `final-security-bridge` corrigida (`96ee642`); teste OpenSSL do atualizador com chave EC P-256 e diagnóstico do sinal (`82bf332`), causa raiz não confirmada (localmente a RSA demora só 123 ms). Ensaio ETW passa a exigir correspondência por leitor, por ficheiro sintético e pelo leitor vivo, não só a contagem (`2eac5ac`; resultado na próxima CI). **Falta:** ler DNS e firewall por APIs nativas sem PowerShell (estudado, não feito), pico de memória do PowerShell, Linux em hardware real, ETW no PC real (precisa de autorização), revisão humana do PR #34.
  - Checkpoint completo da sessão de 9/12, com a ordem P0/P1/P2 para a próxima: [docs/development/CHECKPOINT-2026-12-09.md](docs/development/CHECKPOINT-2026-12-09.md).
  - Seguem-se o Network Shield passivo, o centro de investigação, o MATRIX e a proteção antes da execução.
- Roadmap comercial, infraestrutura e requisitos legais: `docs/commercial/`. O repositório OpenNexus deu 404.
- Website Orbital: [PR #32](https://github.com/MatrixChill/cybersafe-assistant/pull/32) (merged). 17 páginas em português e 17 em inglês (`website/en/`), seletor de idioma e `hreflang`. Sistema de design em `website/DESIGN.md`; testes e métricas em `docs/website-orbital-20261209/RELATORIO.md`. Chromium, Firefox e WebKit sem erros, axe sem violações, Lighthouse mobile 100 nas quatro categorias (servidor local). CPU em repouso na página inicial: 1,4 % (era 3,9 %). O repositório não tem GitHub Pages nem workflow de publicação. **Não foi publicado**: o mantenedor quer avaliar primeiro. Falta domínio de produção (sitemap, URL canónicos).
- Stable: NO-GO mantido.

## Distribuição estável · 7 de dezembro

- **CI da main reparada.** A integração do PR #19 (`02e5d3e`) falhou na CI Linux num único teste. O `rmSync` da limpeza de `s4-pipe-auth` deu `ENOTEMPTY`, porque o cliente desligava depois de apagada a pasta. Era uma corrida na limpeza, e não uma regressão, já que a árvore é a mesma que passou no PR. O [PR #20](https://github.com/MatrixChill/cybersafe-assistant/pull/20) foi integrado em `295e903`. A CI da main passou ([run 47857589491](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47857589491)).
- **Divergências do executável principal e do ASAR.** A CI Windows grava o SHA-256 de `packages/app/dist` e `packages/desktop/dist` (`scripts/build-output-digest.mjs`). Duas compilações de `295e903`, uma no runner do GitHub e outra local, deram renderer `668d92f3…` e desktop `50a04939…`. O mesmo aconteceu em `43c4a3a`. Ficam assim excluídas as duas causas históricas: a hora do build no renderer e o digest do ASAR gravado no PE. O run de PR compila o merge commit, que é outro commit e por isso dá outro valor.
- **Cifrados e truncados.** Voltaram a passar na main 202 testes de cobertura de arquivos, mais os de verdade do scanner. Um RAR truncado, um ZIP sem diretório central e uma entrada cifrada ficam inconclusivos mesmo com OK do ClamAV, e uma deteção real é preservada. O RAR mantém-se.
- **SignPath.** A consulta única em inglês cobre UnRAR, Microsoft, NSIS/StdUtils/nsis7z/WinShell/UAC, simulador e diagnóstico, recursos e datasets, qualificação e reprodutibilidade, e âmbito de assinatura. Está em `SIGNPATH-DRAFT/FOUNDATION-QUESTIONS-EN.md`. As intervenções do mantenedor estão em `SIGNPATH-DRAFT/INTERVENCAO-MANTENEDOR.md`: agora é preciso enviar a consulta e confirmar os direitos dos recursos próprios. Nada foi enviado nem aceite.
- **Exigido pela SignPath vs. objetivo do projeto.** A SignPath exige origem verificável do build (GitHub Actions), revisão e aprovação manual da assinatura. A igualdade bit a bit de duas compilações completas do Setup é um controlo próprio do CyberSafe, e a consulta pergunta se a Fundação também a exige.
- **Bloqueio do Setup no Actions.** O empacotamento exige o manifesto de freeze aprovado da árvore, e o vendor ClamAV não está no repositório. As duas compilações integrais no Actions dependem por isso do novo freeze, que só se pede com a composição fechada, ou seja, depois da resposta sobre UnRAR, WinShell e redistribuíveis Microsoft.
- **NO-GO Stable.** Sem nova candidata, sem freeze e sem publicação.

## Distribuição estável · seguimento de 6 de dezembro

- A CI Windows e Linux passou em `0e8e88a`. O código passou as suites locais Core, Serviço e API. O ensaio ArchLab com a mesma fonte passou 28 testes, além de cinco casos com clamd real e uma base sintética. [Run do código](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47652987943)
- O ClamAV mantém UnRAR e sinaliza arquivos cifrados. A cobertura incompleta deixa de parecer deteção e preserva as assinaturas válidas do mesmo ficheiro. Um RAR só com o marcador obrigatório fica inconclusivo. Remover os DLL UnRAR de uma cópia isolada fez perder cinco resultados, incluindo o RAR aninhado e avisos de cifragem. O libarchive leu os exemplos básicos e não demonstrou cobertura equivalente.
- O NSIS deixou de incorporar as datas de modificação das entradas temporárias. Seis ensaios de compilação passaram. O comparador de Setups extrai e compara hashes sem executar o instalador. Identificou exatamente as duas divergências históricas. O preflight atual aceita ClamAV, YARA e launcher e requer manifesto aprovado desta árvore antes de gerar o Setup.
- SBOM CycloneDX validado pelo esquema, com 739 entradas para a RC1 de referência. Os recursos ainda dependem da confirmação de direitos. A tentativa de diminuir o audit de 10 para 8 com ASAR 4 e Universal 3 ficou isolada porque os consumidores continuam a declarar versões incompatíveis. A cadeia fixada tem zero avisos npm de produção.
- O dossiê local `stable-distribution-followup-20261205-evidence` contém perguntas em inglês sobre UnRAR, fontes Talos, Microsoft, Electron e NSIS, e o protocolo de hardware para o NigorOS. A candidatura, nova aceitação instalada e A→B assinado continuam pendentes. **NO-GO Stable**.

## Distribuição estável · revisão de 5 de dezembro

- A instalação de referência é a 0.2.6-rc.1 interna de `d993091`. O instalador congelado conserva o SHA-256 `c8b6223bba2ca311021c7c1259de429910b1dcc8310512c6ab6d309afc15dbe3`. O `app.asar` instalado conserva `362c7d998c16b829686f25fffb52f864ff8a7f895dff794bb67bc143e64388fa`. A aceitação anterior está em `WINDOWS-026-RC1-d993091/ACEITACAO-026-RC1.md` na pasta privada de evidências.
- O HEAD de código `bdad942` do ramo `codex/stable-distribution-remediation` passou nos dois jobs de [CI Windows e Linux](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47532056742). O ramo substitui os efeitos React Bits por CSS próprio e acrescenta privacidade e consentimento no Orbital B. Instalações novas têm verificação de atualizações da app desativada por predefinição.
- A build fixa a identidade do renderer e o lock do staging Windows. Dois checkouts limpos coincidiram nos 4 394 ficheiros de staging, no ASAR de ensaio e nos três binários nativos. A diferença histórica do executável principal é o recurso `INTEGRITY/ELECTRONASAR`: o hash corresponde ao cabeçalho do ASAR de cada build, que divergia com a data gravada no renderer. Os templates NSIS passaram com datas de entrada estabilizadas. Falta comparar dois Setups integrais do mesmo freeze aprovado. O dossiê conserva `PE-ASAR-HISTORICAL-ROOT-CAUSE.json` e a consulta única à SignPath.
- A auditoria npm conserva 10 entradas de compilação moderadas e zero entradas de produção. Neste ramo saíram a entrada alta e uma moderada. O inventário inclui SBOM do staging, redistribuíveis Microsoft e UnRAR. A licença de UnRAR requer decisão SignPath sobre elegibilidade. O suporte RAR conserva-se até essa decisão ou prova de alternativa.
- App 3 099/3 099, desktop 789 aprovados e três skips, assinatura de teste 16/16. O ArchLab validou os oito workspaces e 22 testes dirigidos do HEAD de código como utilizador comum. Inclui inspeção de identidade de executáveis, caminhos que diferem em maiúsculas e minúsculas, edição do feed, GameMode, staging privado e integridade de atualização. Wine e prevenção no launcher real, polkit e Nigor em hardware permanecem pendentes. A 1 GiB a cobertura ClamAV continua limitada.
- Os quatro motores do payload RC1 passaram em ensaios isolados anteriores. Os 30 s de libertação do renderer foram comprovados com relógio controlado. A observação da máquina física só mediu a janela visível e a validação comparável da janela oculta permanece pendente. Preservar as preferências atuais e obter autorização antes de um reinício.
- Evidências e dossiê SignPath em `stable-distribution-remediation-20261205-evidence`. Decisão **NO-GO Stable**. Fechar a proveniência e a elegibilidade dos componentes, qualificar a cadeia de build residual e repetir o Setup NSIS integral. Após aprovação do freeze e assinatura, validar instalação e A→B. O feed e a instalação de referência conservam-se.


## Registo anterior · 2026-12-04

### Retoma da aceitação Windows

- O equipamento pessoal está em 0.2.5 do freeze `56d8ae3`. Instalação Orbital B, payload 438/438, continuidade de serviço em segundo plano e preservação de dados confirmados. O autostart está desativado pelo Windows desde 08/11 e a monitorização pessoal está desativada por preferência. Não alterar estas preferências nem reiniciar sem consentimento.
- `codex/windows-025-acceptance-followup` prepara a 0.2.6-rc.1. Distingue Win32 225/226, erros genéricos e deteção própria. O renderer conserva o prazo antecipado quando o nível alivia. O log regista o tempo efetivo. As duas libertações históricas foram aos 69,87 e 29,11 s após a primeira amostra oculta; o disparo original não está registado. Confirmar o commit de integração e o novo inventário antes de qualquer freeze.
- Defender preservado. Ensaios de motores e tempo real foram feitos em perfil descartável. VirusTotal validado por contrato com respostas controladas, sem credencial real no perfil. A avaliação Windows da interface decorre dentro dos limites da ferramenta de controlo. Comparar a RAM gráfica Windows apenas com perfis equivalentes.
- PR #17 integrado na main em `cefbcf4` após CI verde. Pacotes e procedimentos Higor em `LINUX-025-LAB-e6e43fb`, no diretório privado de evidências. O GameMode foi exercitado com um jogo em laboratório anterior. Os bytes selados do PE foram confirmados com Nigor `0.2.5-9`. Ficam por validar em hardware o launcher Wine, polkit e USB. A 1 GiB, o ClamAV tem capacidade limitada.
- Consultar `WINDOWS-025-56d8ae3/ACEITACAO-INSTALADA.md` e o relatório de seguimento. Não ativar instalação automática. A eventual publicação Stable exige aprovação final e evidência da confiança do editor, da assinatura do manifesto e da atualização instalada.

- **Código integrado.** O [PR #16](https://github.com/MatrixChill/cybersafe-assistant/pull/16) entrou na `main` em `db369bc8e9ff33ee7a4bfd4cdf82b989da1d8329`. Inclui o PR #15, a correção de memória ClamAV, a recuperação do GameMode/perfil e a identidade dos alertas Nigor. O Setup público RC4 continua ligado a `35feeb5`. O freeze de distribuição da 0.2.5 ainda precisa da aprovação do HEAD exato.
- **Windows A/B.** Serviços dos Setups oficiais, perfis descartáveis, mesmas definições e 150 ficheiros benignos. RC2/RC4: 71,921/71,524 s, 150/150 analisados em ambas, 0 falhas e inconclusivos. Pico privado 1 282,1/1 285,0 MiB; `clamscan.exe` ~1 211 MiB privados. A série da janela RC2 está recolhida. A janela RC4 ainda depende da saída normal da RC2 de laboratório pela tray. O backup da RC4 pessoal permanece validado.
- **Tempo real Nigor.** Quatro ensaios de 10 min com main contido, sem OOM. A 1 GiB, 72 inconclusivos e alertas apenas nos dois EICAR simples. A 1,5, 2 e 4 GiB, 72 análises benignas conclusivas e seis alertas por cenário, incluindo ZIP e ZIP aninhado. Os alertas apareceram cerca de 3 a 17,2 s após a escrita. A política do laboratório não pôs ficheiros em quarentena. A proteção observada foi pós-gravação.
- **Pacotes Linux.** Nigor, Arch, `.deb` e `.AppImage` de laboratório construídos a partir de `45d5a23`, a árvore de código integrada no PR #16. O Nigor abriu o painel sem conta no destino gerido `/opt`, usando um bind privado em WSL. Os hashes ficam no tracker. A validação instalada e o canal assinado ainda são separados deste ensaio.
- **Wine.** O serviço Nigor inspecionou o PE benigno, devolveu SHA-256 e tamanho e manteve `launchAuthorised: false`. Uma política exclusiva do ensaio executou a cópia selada correspondente via Wine; saída 42. A inspeção imediatamente após o arranque chegou a ser inconclusiva e o procedimento recusou a execução. A execução assistida em produção, bibliotecas e MSI ainda exigem validação.

- **Preparação da 0.2.5.** Retomar pela `main` `3bc33dd`, merge do PR #15 (CI `47345448307`). O encerramento Linux sem SIGTRAP e o adiamento do FreshClam por memória fazem parte desta árvore. O Setup RC4 público vem de `35feeb5`, anterior a essas correções. Confirmar a ancestralidade no próximo freeze.
- **Memória Nigor.** Série de 30 min por teto com `0.2.5rc4.sig2-8`, ClamAV 1.5.5 e seis análises de 24 ficheiros. Sem OOM na unidade. A 1 GiB houve 144 inconclusivos com `memory-budget`; a 1,5, 2 e 4 GiB houve zero inconclusivos. O tempo real estava desligado. Como o processo principal saiu do grupo, os picos descrevem a unidade, não a aplicação inteira. Repetir com bus privado e proteção ligada apenas no perfil descartável.
- **Windows.** A intenção `disabled` foi registada a 13 de novembro e manteve o mesmo SHA-256 na passagem RC2 → RC4. A RC4 saiu normalmente. O backup frio mais recente confere 922 ficheiros e 11 bases SQLite. A RC2 extraída do Setup oficial arrancou com o seu próprio perfil e API. Usar `Measure-ManualAB.ps1` da pasta privada `ab-rc2-rc4` para a RC4 após a saída da RC2. As duas variantes devem usar as mesmas definições, corpus e condições. A interação com os controlos é manual.
- **RC4 publicada e instalada.** Pré-release [`v0.2.5-rc.4`](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.5-rc.4) com o freeze `fe3a30d7…` e binários nativos reproduzíveis. Os PRs #12 a #15 entraram depois da árvore congelada. O Setup mantém o SHA-256 `0d0c92defd06f0a0014552e8bdf1de662a001b308441fdf7a151f8691fc3249b`.
- **ClamAV residente.** Com ClamAV 1.5.5 e a mesma `daily` 28201, a prova passou de um processo `clamscan` (6 383 ms, pico da unidade 1 941,7 MiB) para uma análise pelo daemon (24 ms, 988,8 MiB). Uma execução por variante com cgroup de 4 GiB. Os picos incluem o daemon e a infraestrutura de ensaio. A carga local continua a exigir memória para a base completa.
- PR #9 integrado na `main` pelo commit `b93ac5b5518488ae17b478ed75d9522c17325972`. CI Windows e Linux aprovada na execução `47289619410`. A secção mais recente do [tracker](docs/development/MASTER-IMPLEMENTATION-TRACKER.md) prevalece sobre o registo histórico abaixo.
- Windows [`0.2.5-rc.3`](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.5-rc.3) publicado como pré-release manual a partir do freeze `windows-025-rc3-b93ac5b`. Setup online com 216 672 017 bytes, SHA-256 `73e2b9abd620545d470dfed3b12f521cb76d58a6b2f25bf6eae473718f336066`, 439 ficheiros conferidos no payload, sem Authenticode. Download anónimo e `SHA256SUMS.txt` verificados. A versão Latest continua `v0.2.4`; a RC3 acompanha apenas o Setup e as somas.
- Recuperação Windows: Setup da RC2 preservado com SHA-256 verificado. O ensaio comparativo confirma o PID do listener da API em cada amostra. A unidade Linux de ensaio usa uma rede privada para evitar conflito com a porta 4000 do Windows.
- Linux: a série corrigida em WSLg conteve o processo principal no cgroup sem swap. A 1 GiB ocorreu OOM aos 26,61 s antes da análise, com `freshclam` a cerca de 623 MiB USS na amostra anterior. A 1,5, 2 e 4 GiB completaram-se cerca de 652 s e três análises de 24 ficheiros por teto, sem falhas nem inconclusivos. A unidade de 1,5 GiB atingiu o teto. `Clamscan` atingiu 962–963 MiB USS. Os dois pacotes Arch/Nigor RC3 são de laboratório. O tracker contém a matriz e o contexto de medição.
- A RC3 Nigor instalada no laboratório libertou o renderer aos 600,5 s e reabriu com outro renderer, preservando a API e o serviço. Durante a ausência da interface, concluiu um lote benigno de 24 ficheiros e publicou três deteções EICAR. O `clamd` isolado confirmou os três formatos e a quarentena num ensaio separado. O serviço sem interface terminou por OOM a 1 GiB.
- Prevenção: o kernel WSL demonstrou autorizar e recusar um executável ELF benigno marcado com `FAN_OPEN_EXEC_PERM`, numa prova privilegiada restrita ao ficheiro. Wine 11.21 executou um PE benigno com saída 42 sem gerar esse evento para o PE. O lançador assistido e a validação Nigor OS real permanecem em aberto.
- O ajuste do verificador NSIS e o temporizador adaptativo entraram na `main` pelo PR #10, depois do freeze da RC3 pública no commit `b93ac5b`.

## Registo histórico · 2026-12-03

## 1. Onde está o código

- Repositório: `MatrixChill/cybersafe-assistant` (GitHub). Ramo por omissão: `main`.
- Worktree de trabalho: `%USERPROFILE%\.cybersafe-integration\cross-platform-20261203`.
- Ramo ativo: `codex/weak-pc-memory`. Árvore limpa e tudo enviado para a origem.
- Commits do ramo, por cima da `main` (`1129046`):
  - `2bd7059` perf(desktop): liberta o renderer da janela escondida
  - `593c659` fix(linux): só exige o app-builder-bin quando o app-builder-lib o declara
  - `994ffb6` fix(linux): usa os prebuilds N-API do better-sqlite3 13
  - `69c3310` fix(optimize): ignora partições de sistema com menos de 4 GB
  - (+ o commit deste handoff)
- PR aberto: **#9**, em rascunho ("perf: weak-PC memory … for rc.3"). A CI ainda não foi confirmada no head final.
- PR #4 (documentação bilingue) está aberto e não foi tocado nesta sessão.
- PRs integrados hoje: #6 (cross-platform, merge `1ac544e`), #7 (7zip-bin, merge `bafb474`), #8 (docs e correções de empacotamento, merge `1129046`).

## 2. Estado das versões

| Edição | Versão | Estado |
|---|---|---|
| Windows estável | 0.2.4 | Publicada (`v0.2.4`), com update-manifest |
| Windows candidata | **0.2.5-rc.2** | Prerelease `v0.2.5-rc.2` publicada, **sem** update-manifest (não chega pela atualização automática). Setup SHA-256 `1187d5bd6c02528bd2955314ebd2e9024421901d57ae9ee794206e6ac4d9d0af`, 216 671 237 bytes, sem Authenticode. Freeze `windows-025-rc2-bafb474`: 2170 ficheiros, digest `5fcf2bd75eaa235927e9ca42d3c8aa9bfe0bc55263ce574273c99889407e6ee6`, CI run 47197283325 verde |
| Instalada no PC do utilizador | 0.2.5-rc.2 | Instalada por utilizador (`/S`). Backup prévio em `%LOCALAPPDATA%\CyberSafe-Backups\pre-0.2.5-rc.2-20261203-204020` (perfil/quarentena: 94 ficheiros; programa: 426) |
| Arch / Nigor / Linux Lite | 0.2.4-11 / 0.2.4-8 / 0.2.4 | Publicadas. A 0.2.5 só se publica com versão estável (o `prepare-recipe.sh` recusa rc, de propósito) |

Rollback no PC: reinstalar o Setup `v0.2.4` e repor `%APPDATA%\CyberSafe Assistant` a partir do backup.

## 3. O que foi implementado e validado

- **Controlador de recursos ligado ao serviço:** `resources.setLevel`; lotes agendados de 32, 16 ou 8. Testado.
- **Modo de jogo automático:**
  - Windows: `scan-engine.exe --focus-state` (QUNS). Validado em execução real: estado 2 com a partilha de ecrã do Zoom, e o painel mostrou "ativo automaticamente".
  - Linux: Feral GameMode via `busctl`. Testado em unidades; validado no laboratório.
- **Smart Optimization:** análise ordenada por benefício e risco, otimização automática com histórico e reversão. Na app instalada: a análise corre e os cartões aparecem.
- **Dependências:** os avisos passaram de 40 para 10. Os que restam são só de build/dev (`docs/security/DEPENDENCY-ADVISORIES-2026-12.md`).
- **Base de dados:** a API instalada responde em `/health` com `databaseReady: true`. Os índices e o histórico limitado à conta (da rc.1) estão incluídos.
- **VirusTotal:** consulta por SHA-256, a pedido e com a chave pessoal do utilizador. Testado com mocks. Não há envio automático de ficheiros.
- **Suites (última execução completa):**
  - core 1243
  - app 3096
  - desktop 771
  - service 1027+12
  - api 439
  - native-windows 149+6
  - scripts 532 (mais 3 novos de Linux)
  - teste de integração de hardware 2/2
  - Linux Lite 56/56

## 4. Medições

- **rc.2 em repouso:** 6 processos, cerca de 430 MB privados (709 MB de working set somado), CPU médio de 0,16 % de um núcleo.
- **Por papel (privada/WS, MB):**

  | Papel | Privada | WS |
  |---|---|---|
  | GPU | 170 | 123 |
  | main | 90 | 118 |
  | serviço | 76 | 96 |
  | renderer | 48 | 100 |
  | API | 35 | 103 |
  | rede | 12 | 54 |

- **Janela escondida na tray:** igual à visível. Foi isto que motivou o `2bd7059`, cujo efeito ainda está por medir.
- **Nigor no laboratório com `MemoryMax=1G`:** o OOM killer matou a aplicação ao fim de 12 s (pico de 1 GB). Causa por identificar.
- **Scripts de medição no Windows:** `Measure-CyberSafeWindowsStartup.ps1` e `Measure-CyberSafeWindowsMemory.ps1`, na pasta privada de evidências indicada no `CHECKPOINT-PR9.md`.

## 5. Ambientes e artefactos

- **Laboratório Linux:** distro WSL `CyberSafeArchLab` (Arch, systemd, WSLg/Wayland). Utilizador sem privilégios: `csbuild` (o makepkg não corre como root).
  - No Git Bash usa `MSYS_NO_PATHCONV=1 wsl -d CyberSafeArchLab -u csbuild -- bash <script em /mnt/c/...>`.
  - Instalado no laboratório: `cybersafe-assistant-nigor 0.2.5rc2-8` (ensaio).
  - Pacotes de ensaio: `/home/csbuild/cybersafe-arch-025rc2-test/` e `/home/csbuild/cybersafe-nigor-025rc2-test/`.
  - SHA-256: Arch `5f73ca773cbf9975ff5eb713f3db8e3bad15c83f8572716019d15975b9ba6088`; Nigor `fa43c538dd02d19bcd751034e4bd7d319d4633735cc65c5389f053edc628295f`. Não publicar: a versão `0.2.5rc2` é só de ensaio.
- **Instalador rc.2:** `packages/desktop/release/CyberSafe Assistant-0.2.5-rc.2-setup.exe`.
- **Aprovações do proprietário:** `%USERPROFILE%\.cybersafe-integration\cybersafe-approvals` (`approvers.json`, `windows-025-rc2-*.json`). O manifesto `scripts/source-freeze.approved.json` está no gitignore.

## 6. Problemas encontrados e decisões

| Problema | Decisão / solução |
|---|---|
| O electron-builder 26 deixou de trazer o `7zip-bin` | Declarado como devDependency 5.2.0 (PR #7) |
| No Windows, o npm apaga as entradas `@emnapi` do lock | Repor a partir do HEAD e validar com `npm ci --ignore-scripts --dry-run` no laboratório |
| O `npm ci` às vezes não corre o postinstall do Electron | `node node_modules/electron/install.js` |
| O launcher tem de ser idêntico byte a byte a uma recompilação | CMake com `/Brepro`, configurado a partir do PowerShell (o Git Bash estraga `/O2`) |
| Ficava um marcador antigo `LAUNCHER-VERIFICATION-FAILED.json` | Passa a ser arquivado em `stale-markers/` (PR #8) |
| O teste de higiene esperava o `build/Release` do better-sqlite3 | Aceita `prebuilds/win32-x64.node` (PR #8) |
| O README só aceita um download por edição | A rc.2 fica numa nota por baixo da tabela |
| A rc.2 não vai no update-manifest | Decisão: as candidatas não chegam por atualização automática |
| Desligar a aceleração por GPU | NÃO foi feito sem medição: pode trocar RAM por CPU nos efeitos de desfoque |
| Sandbox dos testes de janela | Os helpers novos chamados em `createWindow` têm guarda `typeof fn === "function"` |

## 7. Pendente, por ordem exata

1. **CI do PR #9.** `gh pr checks 9`. Se algo falhar, corrigir no ramo `codex/weak-pc-memory`.
   - Concluído quando os 4 checks estão verdes no head.
2. **Investigar o OOM com 1 GB no Linux.**
   - Correr a aplicação Nigor no laboratório sem limite.
   - Medir o RSS por processo de 5 em 5 s durante 60 s (`/proc/<pid>/status`, cgroup da unidade `systemd-run --user --unit=cs-mem`).
   - Hipóteses a separar: o processo GPU a falhar sob WSLg em ciclo; o ClamAV ou o serviço a carregar a base de assinaturas na memória; o renderer.
   - Corrigir a causa e repetir com `MemoryMax=1G`.
   - Concluído quando a aplicação fica estável 5 min com 1 GB, ou quando o mínimo real ficar medido e documentado.
3. **Medir os perfis no Windows.**
   - Medir em Ultra Lite, Económico e Equilibrado, com a janela visível e com a janela escondida há mais de 30 s/2 min/10 min. Só é possível depois de instalar a rc.3.
   - Avaliar `--disable-gpu` com uma medição de CPU e de RAM antes de decidir.
   - Concluído quando houver uma tabela com números reais em `docs/` e no tracker.
4. **Candidata rc.3** (nunca reutilizar ids de candidata):
   - Subir a versão para `0.2.5-rc.3` no `product-version.json`, nos testes de coerência (`scripts/test/product-version-coherence.test.mjs`, `scripts/app-version.test.mjs`) e no `CHANGELOG.md`.
   - Recompilar o native-engine com `/Brepro` (o launcher inclui a versão).
   - PR e CI verde.
   - Merge na main.
   - Aprovação nova `windows-025-rc3-<head>`: copiar a estrutura da rc.2; o `scope` cita a CI do head exato.
   - Correr `source-freeze --write`, `--verify` e `npm run dist`.
   - Calcular o SHA-256.
   - Publicar a prerelease `v0.2.5-rc.3` sem update-manifest.
   - Descarregar e verificar com `sha256sum -c`.
   - Fazer backup e instalar com `/S`.
   - Medir.
   - Validar no ecrã: o utilizador inicia sessão; nunca escrever a palavra-passe dele.
5. **Atualizar o README/notas** com a rc.3 e o tracker.
6. **Linux 0.2.5:** só quando houver 0.2.5 estável. Gerar com `prepare-recipe.sh` (Arch e `--nigor`) e `makepkg` como `csbuild`. Testar a atualização e o `cybersafe-nigor-status` com a app aberta. Seguir `docs/nigor-handoff/VALIDACAO-RECURSOS-E-MODO-DE-JOGO.md`.
7. **Ainda por fazer:**
   - prevenção antes da execução e integração com Wine (não começado nesta sessão);
   - modo de jogo com um jogo real (FPS);
   - NigorOS real (o Higor corre o guia de validação);
   - medições num PC realmente fraco.

## 8. Comandos de validação

```bash
# testes (a partir da raiz do worktree)
(cd packages/core && npm test); (cd packages/app && npm test)
(cd packages/desktop && node --import tsx --test test/*.test.mjs)
(cd packages/service && npm test); (cd packages/api && npm test)
npm run test:scripts
npm run typecheck
CYBERSAFE_HW_INTEGRATION=1 npm run test:hw --workspace packages/core
node scripts/check-readme-downloads.mjs
# lock em Linux
wsl -d CyberSafeArchLab --cd ((Get-Location).Path) -- npm ci --ignore-scripts --dry-run
```

```powershell
# freeze e Setup (Windows)
$env:CYBERSAFE_APPROVERS_FILE=Join-Path $env:USERPROFILE '.cybersafe-integration/cybersafe-approvals/approvers.json'
node scripts/source-freeze.mjs --verify --json
node scripts/source-freeze.mjs --write --approval <ficheiro-de-aprovação>
cd packages/desktop; npm run dist
```

## 9. Autorizações do proprietário (válidas, não voltar a pedir)

- Commits, push, PRs, merge na main e releases elegíveis no GitHub. Proibido: force push, apagar histórico, substituir artefactos antigos em silêncio.
- Preparar source freezes e registar a aprovação do proprietário, só com CI verde e a árvore exata validada. A aprovação é do proprietário, não de um revisor independente: nunca a apresentar como revisão independente nem inventar revisores ou assinaturas.
- Instalar no PC do utilizador builds validadas, com verificação de integridade, backup e rollback. Preservar dados, configuração e quarentena. Nunca reiniciar o computador. Nunca instalar componentes privilegiados experimentais (drivers, mecanismos de bloqueio).
- Acesso visual (computer-use) à aplicação CyberSafe Assistant para validação.
- Instalar dependências de desenvolvimento verificadas nos ambientes de teste.

**Restrições permanentes:**
- Não desligar o Defender, a firewall nem o Windows Update.
- Não matar processos desconhecidos.
- Não mudar programas de arranque, planos de energia ou ficheiros pessoais só para demonstrar.
- Sem comandos arbitrários a partir da UI e sem alterações aleatórias ao registo.
- Não enfraquecer os testes de segurança do IPC.
- Não reutilizar ids de candidata.
- Não publicar um manifesto de atualização inseguro.
- Não editar o repositório do NigorOS/Higor.
- Sem APK Android.
- VirusTotal: sem envio automático de amostras e sem evasão.
- A chave VirusTotal que o utilizador mostrou no chat não pode ser escrita em ficheiros. Recomendar que a rode.
- Não inventar testes, medições nem funcionalidades.

## 10. Ferramentas usadas

- Node 24, npm workspaces, tsx, `node:test`.
- CMake com Visual Studio 18 2026.
- electron-builder 26.18 e Electron 45.6.1.
- gh CLI.
- WSL (Arch) com makepkg e systemd-run.
- PowerShell (medições).
- `ai-quiet -- <cmd>` para comandos com muita saída.
- computer-use para a validação visual.

Textos em português de Portugal, sem inventar dados.

## 11. Prompt para o ChatGPT (copiar tal como está)

```text
Vais continuar o projeto CyberSafe Assistant (repositório MatrixChill/cybersafe-assistant) no ponto exato onde outro agente parou.

1. Lê a secção «Estado atual» deste ficheiro e a entrada mais recente de docs/development/MASTER-IMPLEMENTATION-TRACKER.md. Os dados datados de 3 de dezembro são históricos.
2. Confirma a árvore, os PRs, a CI, a release e a instalação existentes antes de agir. Usa os relatórios guardados para evitar repetir ensaios que continuam válidos.
3. Executa as ações pendentes da entrada mais recente do tracker. Se uma depender do proprietário ou de um ambiente indisponível, regista a causa e continua o trabalho independente.
4. Verifica as autorizações nas mensagens do proprietário. Preserva a correspondência exata entre CI, commit, manifesto e instalador. A chave VirusTotal anteriormente exposta está excluída dos testes. Evita publicar segredos e mantém a pré-release fora do canal estável.
5. Distingue sempre o que foi escrito, compilado, testado e validado em execução real. Não inventes medições nem resultados.
6. Escreve em português de Portugal. Atualiza o tracker no fim de cada passo, com a próxima ação exata.
7. Trabalha de forma autónoma até ao fim da secção 7. Não termines depois de um único commit nem me perguntes o que fazer a seguir.
```

## Missão comercial permanente (2026-12-10)

Além do produto, cada sessão revê patrocínios, financiamento, parcerias e clientes-piloto. Os dados comerciais ficam **fora deste repositório público** (pasta privada `business/` do mantenedor). Regras: a proteção essencial continua gratuita e open source; não se vendem dados; contactos, publicações, contas, candidaturas e pagamentos reais só com autorização explícita; propostas não contam como receita. Centro de Investigação: página integrada (3f5f6cc, dc167c1); falta reconfirmar na interface o PUT de estados.

### Revisão da estratégia comercial (2026-12-10)

Prioridade: financiar o desenvolvimento (patrocínios, fundos, créditos, desenvolvimento patrocinado). Venda direta, pilotos em clientes e programa de lojas ficam **adiados** até haver validação do produto. Patrocinadores nunca influenciam veredictos.
