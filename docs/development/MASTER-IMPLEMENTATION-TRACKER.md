# Master implementation tracker

Fonte de verdade para continuar o trabalho entre sessões. Atualizar depois de cada etapa.
A `main` inclui o PR #37. A pré-release pública do Windows é a `v0.2.5-rc.4`. A versão estável publicada continua `v0.2.4`.

Estados: Pendente · Em investigação · Em implementação · Implementado · Compilado · Testado ·
Validado em execução · Bloqueado · Não aplicável · Concluído.
«Testado» = testes automáticos verdes. «Validado em execução» = observado na app real.

## Seguimento · 10 de dezembro

- **#34.** A atualização para a `main` em `f8ad3ad` preservou na CI os ensaios Linux de inspeção, os testes dos monitores e os testes da API e da exportação. No [ensaio ETW de `c0ab33b`](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/48545251868), o runner Windows captou 653 aberturas, associou 200/200 leitores aos executáveis esperados e observou 20/20 ficheiros sintéticos, sem atribuições incorretas. Aguarda revisão humana independente e aceitação instalada em Windows.
- **API do Centro de Investigação.** O servidor valida o bearer, a conta, a origem, o tamanho do JSON e o limite de pedidos. A exportação minimizada está limitada a campos estruturados e evita texto livre, caminhos e nomes. Passaram 448 testes da API e oito do núcleo. A auditoria retirou referências ao ambiente de ensaio nas novas versões dos ficheiros. As versões históricas continuam acessíveis.
- **#36.** Explicações locais no Centro de Investigação, Anti-Stealer e Network Shield, com evidência por módulo, estado de cobertura e contagens. O Scanner sugere perguntas sobre Archive Inspector, Script Analyzer e Developer Shield. Build concluído, 3123 testes da aplicação e 61 dos percursos dirigidos aprovados. Os quatro percursos de interface passaram em Chromium a 390, 768 e 1440 px com teclado, dados sintéticos e sem pedidos externos. Alterar a base apenas após integração aprovada do #34.
- Benchmark repetido três vezes por versão, com ordem intercalada e 48 cenários por versão. Ultra Lite com 200 eventos distintos/s teve mediana do p95 de 60,0 para 43,7 ms, com intervalos de 40,1–60,6 e 43,4–67,4 ms. A mediana do CPU do processo Node desceu de 3703 para 2579 ms por dez minutos simulados. Zero perdas e descartes nas duas versões. As faixas sobrepostas limitam a conclusão. Falta medir a aplicação completa com limites reais de memória.
- **#37 integrado.** A `main` recebeu `02587bf`. [CI da main](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/48546120058) aprovada. Cinco ensaios passaram no ArchLab sem privilégios, incluindo o socket autenticado e a revalidação da identidade e do SHA-256 da cópia. O resultado continua a ser inspeção local, com `launchAuthorised: false`. A prevenção e a carga de dependências pelo Wine requerem prova própria.
- **Memória da aplicação.** Quatro passagens curtas da edição Nigor Preview 4 em cada limite de 1, 1,5, 2, 4 e 8 GiB no ArchLab, com duas passagens de arranque e duas com análises. Zero OOM kills. Os 30 pedidos de análise devolveram oito inconclusivos cada. YARA degradado no laboratório e ClamAV degradado a 1 GiB com motivo `memory-budget`. O PSS do ClamAV chegou a 966 MiB. O pico do cgroup foi aproximadamente 1,45 GiB. A evidência da versão publicada e os dados brutos estão na pasta privada do ensaio.
- **Prevenção ELF.** Em ArchLab, um grupo fanotify privilegiado permitiu a execução do descritor validado e recusou um segundo ELF sintético com EPERM. A sonda sem privilégios recebeu EPERM ao criar o grupo. A proteção distribuída permanece pós-gravação.
- Documentação e links públicos integrados pelo PR #35 em `997deaa`. O PR #36 depende da aprovação e integração do #34.
- Website bilingue medido de novo no Lighthouse. Desempenho 99–100, acessibilidade e boas práticas 100 e SEO 92. Faltam o domínio e os URLs absolutos para corrigir o `hreflang`.
- Consultar o [handoff de 10 de dezembro](HANDOFF-CODEX.md) para os resultados, as limitações e os bloqueios de distribuição.

## Produto e expansão · 9 de dezembro

- SignPath: envio de 9 de dezembro NÃO confirmado (sem ecrã de confirmação nem número de pedido). Follow-up preparado, por enviar.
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

- O instalador foi fixado ao NSIS 3.12 através do toolset 1.2.1, após os seis contratos Orbital passarem com o compilador verificado. A CVE-2025-43715 fica fora da faixa do novo NSIS. O freeze antigo continua a corresponder ao instalador de referência. Os DLL UAC, WinShell e nsis7z coincidem com os originais. WinShell permanece em revisão de direitos e elegibilidade. [Aviso NSIS](https://nvd.nist.gov/vuln/detail/cve-2025-43715) · [Avisos e origem](../../assets/licenses/nsis/README.md)
- O [PR #19](https://github.com/MatrixChill/cybersafe-assistant/pull/19) inclui o diagnóstico de ZIP truncado ou com entradas declaradas cifradas. O scanner mantém um ZIP válido elegível para veredicto seguro e preserva as deteções independentes. A regres­são cobre os dois casos em que os motores devolveram OK.
- As duas compilações históricas de `d993091` gravaram a hora do build no renderer. A inspeção dos PE mostrou uma única diferença de recurso, `INTEGRITY/ELECTRONASAR`. O digest de cada recurso coincide com o cabeçalho do ASAR correspondente. O ramo já deriva a data do commit. A igualdade de duas builds completas continua por demonstrar pelo percurso de freeze e packaging aprovado. O dossiê guarda `PE-ASAR-HISTORICAL-ROOT-CAUSE.json`.
- A CI Windows e Linux passou em `0e8e88a`. O código passou as suites locais Core, Serviço e API. O ensaio ArchLab com a mesma fonte passou 28 testes, além de cinco casos com clamd real e uma base sintética. [Run do código](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47652987943)
- O ClamAV mantém UnRAR e sinaliza arquivos cifrados. A cobertura incompleta deixa de parecer deteção e preserva as assinaturas válidas do mesmo ficheiro. Um RAR só com o marcador obrigatório fica inconclusivo. Remover os DLL UnRAR de uma cópia isolada fez perder cinco resultados, incluindo o RAR aninhado e avisos de cifragem. O libarchive leu os exemplos básicos e não demonstrou cobertura equivalente.
- O NSIS deixou de incorporar as datas de modificação das entradas temporárias. Seis ensaios de compilação passaram. O comparador de Setups extrai e compara hashes sem executar o instalador. Identificou exatamente as duas divergências históricas. O preflight atual aceita ClamAV, YARA e launcher e requer manifesto aprovado desta árvore antes de gerar o Setup.
- SBOM CycloneDX validado pelo esquema, com 755 entradas para a RC1 de referência, incluindo os ficheiros da camada NSIS e do desinstalador. Os recursos ainda dependem da confirmação de direitos. A tentativa de diminuir o audit de 10 para 8 com ASAR 4 e Universal 3 ficou isolada porque os consumidores continuam a declarar versões incompatíveis. A cadeia fixada tem zero avisos npm de produção.
- O dossiê local `stable-distribution-followup-20261205-evidence` contém perguntas em inglês sobre UnRAR, fontes Talos, Microsoft, Electron e NSIS, e o protocolo de hardware para o NigorOS. A candidatura, nova aceitação instalada e A→B assinado continuam pendentes. **NO-GO Stable**.

## Distribuição estável · revisão de 5 de dezembro

- A instalação de referência é a 0.2.6-rc.1 interna de `d993091`. O instalador congelado conserva o SHA-256 `c8b6223bba2ca311021c7c1259de429910b1dcc8310512c6ab6d309afc15dbe3`. O `app.asar` instalado conserva `362c7d998c16b829686f25fffb52f864ff8a7f895dff794bb67bc143e64388fa`. A aceitação anterior está em `WINDOWS-026-RC1-d993091/ACEITACAO-026-RC1.md` na pasta privada de evidências.
- O HEAD de código `bdad942` do ramo `codex/stable-distribution-remediation` passou nos dois jobs de [CI Windows e Linux](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47532056742). O ramo substitui os efeitos React Bits por CSS próprio e acrescenta privacidade e consentimento no Orbital B. Instalações novas têm verificação de atualizações da app desativada por predefinição.
- A build fixa a identidade do renderer e o lock do staging Windows. Dois checkouts limpos coincidiram nos 4 394 ficheiros de staging, no ASAR de ensaio e nos três binários nativos. Os templates NSIS de utilizador, todos os utilizadores e gerador do desinstalador produziram bytes iguais quando foram estabilizadas as datas dos ficheiros incorporados e o caminho de saída interno do gerador. Falta repetir o Setup oficial completo com inputs aprovados.
- A auditoria npm conserva 10 entradas de compilação moderadas e zero entradas de produção. Neste ramo saíram a entrada alta e uma moderada. O inventário inclui SBOM do staging, redistribuíveis Microsoft e UnRAR. A licença de UnRAR requer decisão SignPath sobre elegibilidade. O suporte RAR conserva-se até essa decisão ou prova de alternativa.
- App 3 099/3 099, desktop 789 aprovados e três skips, assinatura de teste 16/16. O ArchLab validou os oito workspaces e 22 testes dirigidos do HEAD de código como utilizador comum. Inclui inspeção de identidade de executáveis, caminhos que diferem em maiúsculas e minúsculas, edição do feed, GameMode, staging privado e integridade de atualização. Wine e prevenção no launcher real, polkit e Nigor em hardware permanecem pendentes. A 1 GiB a cobertura ClamAV continua limitada.
- Os quatro motores do payload RC1 passaram em ensaios isolados anteriores. Os 30 s de libertação do renderer foram comprovados com relógio controlado. A observação da máquina física só mediu a janela visível e a validação comparável da janela oculta permanece pendente. Preservar as preferências atuais e obter autorização antes de um reinício.
- Evidências e dossiê SignPath em `stable-distribution-remediation-20261205-evidence`. Decisão **NO-GO Stable**. Fechar a proveniência e a elegibilidade dos componentes, qualificar a cadeia de build residual e repetir o Setup NSIS integral. Após aprovação do freeze e assinatura, validar instalação e A→B. O feed e a instalação de referência conservam-se.


## Próxima ação exata

### Aceitação instalada e candidata 0.2.6-rc.1

- A instalação pessoal 0.2.5 veio do freeze `56d8ae3`. Orbital B concluiu, os 438 ficheiros conferem, a base SQLite está íntegra e a API local está ativa. Não houve nova instalação nem publicação. O autostart está desativado pelo Windows desde 8 de novembro, antes da instalação. O próximo reinício exige autorização e deve respeitar essa preferência.
- Na 0.2.5, o Defender bloqueou a leitura do EICAR com Win32 225, sem alterar a proteção. O parser devolveu erro de acesso. Esta candidata distingue 225 (bloqueado) e 226 (remoção reportada pelo Windows) por caminho exato, separadamente de `FOUND` e de problemas genéricos de leitura. A suíte cobre também o código 225 num caminho UTF-8 dividido entre blocos do stderr e o erro de I/O genérico com o ClamAV saudável.
- ClamAV, YARA e HashDB acertaram nos controlos sintéticos positivo e negativo. O motor nativo devolveu o SHA-256 correto para ambos. No perfil isolado Windows, o watcher real detetou a assinatura sintética conhecida, recuperou os seis ficheiros do teste de saturação e confirmou o encerramento. Os testes preservaram a monitorização pessoal. Passaram 49 testes dirigidos de otimização, modo de jogo, perfis, histórico, reversão, arranque e VirusTotal. A consulta real do VirusTotal requer chave configurada e consentimento.
- Cruzamento do log com as amostras Windows. A destruição da janela ocorreu 69,87 s e 29,11 s após a primeira amostra oculta de dois ciclos. Os 71,01 s eram a primeira amostra sem renderer do primeiro ciclo. A versão instalada só registava o último nível e o atraso nominal. É possível reproduzir uma entrada tardia em `minimal`, mas os dados históricos não provam essa transição. O código novo inicializa o controlador de imediato e conserva o prazo mais cedo já armado para a janela oculta. O temporizador real do processo principal foi exercitado com relógio controlado. A janela minimizada mantém-se disponível para restauro.
- O [PR Linux #17](https://github.com/MatrixChill/cybersafe-assistant/pull/17) foi integrado na main em `cefbcf4` após CI Windows e Linux. Os quatro pacotes de laboratório, produzidos de `e6e43fb`, continuam identificados com esse commit. Em Nigor `0.2.5-9` o EXE benigno foi inspecionado e executado pelo Wine a partir de bytes selados. O MSI teve inspeção estática; a DLL foi inconclusiva. As respostas mantiveram `launchAuthorised:false` e `preventionConfirmed:false`. O guia do Higor separa a evidência de laboratório da aceitação em hardware.
- **Gates de Stable.** Exigir integridade e reversão, cobertura reportada com precisão, aceitação instalada das operações suportadas, Authenticode confiável, manifesto Ed25519 e prova instalada para ativar o updater. O Nigor/Arch permanece experimental, assim como a prevenção pré-execução e o suporte do carregador Wine. Não anunciar essas garantias a partir de inspeção ou deteção pós-gravação.
- **Sequência da candidata.** Concluir revisão, suites e CI da mesma 0.2.6-rc.1. Fechar os binários reproduzíveis e calcular o inventário depois da integração. Preservar a 0.2.5 existente. Um novo identificador de versão só é necessário após distribuir a candidata ou se o contrato o exigir.

Para retomar, consultar as secções finais de 4 de dezembro e o [handoff](../../HANDOFF-CHATGPT.md). As tabelas iniciais e as secções anteriores conservam o estado de cada auditoria.

## Candidata 0.2.5 e seguimento Linux · 4 de dezembro

- **Windows.** A CI `47375567138` passou. O freeze oficial `windows-stable-025-56d8ae3` confirmou a árvore `c0024554780c552498a38f9c2eabded293300537`, 2178 entradas e digest `a8b5cc287e751465e141426eeab7d120303692b87d7d1f27cf33e850a35ce177`. Launcher e motor nativo coincidiram com compilações independentes. O NSIS tem 216 565 762 bytes e SHA-256 `a8b0c4c4724b67a8421385a257135a57c9030454df738380e5fb1a6c1ef355aa`. O Windows reportou `NotSigned`. O empacotamento usou a via online do contrato, com o ClamAV 1.5.5 e o YARA 4.6.0. Uma instalação sem definições requer o provisionamento inicial. Confirmaram-se as migrações em cópias da RC4 e de uma base anterior, por duas aberturas para cada cópia. Instalação NSIS pessoal, atualização instalada e passagem a Stable continuam por validar.
- **Scanner Windows.** Nove passagens intercaladas, três por versão, sobre o mesmo corpus benigno de 150 ficheiros. Todas terminaram sem falhas nem inconclusivos. Medianas de RC2, RC4 e 0.2.5 de 70,375 s, 71,710 s e 63,641 s. Pico privado mediano de 1282,2, 1282,4 e 1282,2 MiB. Medições de CPU e memória registadas por processo. O tamanho da amostra e a carga concorrente limitam as conclusões. Lab gráfico separado da instalação pessoal. A preferência de monitorização existente permaneceu desativada.
- **Linux.** `fa2bb7c` usa os textos reais da área analisada e elimina o interruptor de arranque exclusivo do Windows. O pacote Arch `0.2.5-12`, o Nigor `0.2.5-9`, o `.deb` e o AppImage de laboratório provêm de `e6e43fb`, com quatro checksums verificados. O Nigor atualizou de `0.2.5-8` para `0.2.5-9` no Arch WSL, 245/245 ficheiros íntegros. A aplicação abriu em X11 e foram verificadas as páginas corrigidas. O manifesto Experimental atual foi aceite criptograficamente e a versão anterior 0.2.4-8 foi recusada como downgrade. Ensaio em hardware Nigor, remoção de USB físico e autorização polkit continuam pendentes.
- **Proteção e RAM.** O daemon completo chegou a 1024 MiB sozinho num cgroup de 1 GiB, com e sem limite de uma arena glibc. A ligação e o probe passaram sem OOM. Isto confirma falta de margem para a interface e para outras aplicações. A deteção pós-gravação em orçamento de 1 GiB continua limitada. Inspeção real de MSI benigno confirmou SHA e tamanho, `no-indicator`, 5,259 s. A DLL devolveu `inconclusive/invalid-target`. Ambos mantiveram `launchAuthorised:false`. O teste em laboratório dos guards Linux passou (4/4). A cobertura do loader Wine e a prevenção no Nigor OS real permanecem por validar.
- **Dependências e regressão.** `caa08dd` corrige `glob` no `cacache` da cadeia do `node-gyp`. Auditoria 7 entradas (seis moderadas e uma alta), 0 com `--omit=dev`. Instalação limpa de dependências e ciclo da cache passaram. Build Windows de 8 workspaces, grelha dirigida de credenciais, IPC, controlador, otimização, GameMode e assinatura 55/55. Quarentena e workflow 21 passaram no Windows, com 2 provas Linux intencionalmente ignoradas nesse sistema e executadas em WSL. O freeze publicado na main não incorpora a alteração de dependência.

## Otimização (ordem 1–8)

| # | Funcionalidade | Plataforma | Estado | Commits | Evidência / testes | Bloqueio / próxima ação |
|---|---|---|---|---|---|---|
| 1 | Perfis de telemetria (Equilibrado/Automático/Económico/Ultra Lite) | Todas | Testado | `454a3b9` | app 3086, desktop 721 | Só controla a cadência do PC Center; perfis completos em #6 |
| 2 | Limpeza de temporários antigos → Reciclagem | Windows (Electron `trashItem`; Linux usa o lixo do ambiente) | Testado | `410be4a` | testes de links, alterados, em uso, caminho fora da raiz; leitura real: 2000 elegíveis / 1,7 GB em 4,6 s | Execução real só em VM/dados de teste |
| 3 | Programas de arranque (StartupApproved) | Windows | Testado | `f58e01d` | leitura real: 16 entradas, 331 ms | Alternância real só em VM |
| 4 | Planos de energia (powercfg, GUID, repor, aviso de temperatura ≥ 90 °C) | Windows | Testado | `977c1b7` + ver registo | leitura real: 6 planos, 76 ms | Mudança real só em VM |
| 5 | Diagnóstico de processos, memória e disco (só leitura) | Windows/Linux | Testado | ver registo | `optimization-engine.test.ts` (4); app 3091, desktop 735 | Validar na app instalada |
| 6 | Adaptador Linux/NigorOS (temporários, autostart XDG, perfis de energia `powerprofilesctl`) | Linux | Testado | ver registo | `linux-optimize.ts`; 11 testes; /tmp só ficheiros do próprio uid; ficheiros de sistema nunca editados (cópia do utilizador com `Hidden=true`, marcada e removida ao reativar) | Execução real pendente: WSL de laboratório sem Node nem power-profiles-daemon; validar em NigorOS/Arch real |
| 7 | Motor central «Analisar / Otimizar agora / Automático» | Todas | Testado | ver registo | `auto-optimize.ts` no main: política validada (3 booleanos), temporários ≤ 1×/dia só com PC parado ≥ 5 min, plano Equilibrado em bateria e reposição na corrente (respeita mudança manual), histórico de 30 execuções; desativado na fronteira só-leitura; 10 testes | Validar na app instalada; execução real só em VM |
| 8 | Perfis completos + controlador de recursos (histerese, PCs fracos) | Todas | Testado | ver registo | `resource-controller.ts`: entra com 3 amostras quentes (CPU ≥ 85 % ou RAM livre ≤ 10 %), sai com 5 calmas; PC fraco ≤ 4 GB ou ≤ 2 CPUs; nível → prioridade SO do serviço/API (normal/abaixo/baixa); 8 testes | Lotes do scanner ainda fixos (32 no agendado): ligar ao nível exige RPC novo no serviço → próxima iteração |
| 9 | Consumo do próprio CyberSafe (auditoria) | Todas | Testado | ver registo | `app.getAppMetrics()` + serviço/API pelo pid na lista de processos; sem número inventado quando não medido | Medir na app instalada |
| 10 | Modo de jogo | Win/Linux | Testado (manual) | ver registo | Manual, 1–4 h, termina sozinho; adia manutenção automática e baixa prioridade do serviço; proteção mantém-se | Deteção automática de ecrã inteiro (QUNS / GameMode Linux) pendente: exige ponte nativa leve, PowerShell por sondagem custaria mais do que poupa |

## Segurança e motores (ordem 9–12)

| # | Funcionalidade | Estado | Notas |
|---|---|---|---|
| 11 | ClamAV: base carregada vs. disco, bases privadas antigas (Higor), lote/daemon | Implementado (base) · Bloqueado (Higor) | `ClamavDatabaseStatus` já distingue `diskVersion`/`loadedVersion`/`reloadPending` (serviço + apresentação na app); lote Linux `1b36b8c`. Bases privadas do Higor: exige acesso ao NigorOS real → patch preparado só com autorização |
| 12 | VirusTotal: chave por utilizador, SHA-256, quota, cache | Testado (simulado) · Bloqueado (real) | Revisto: só `GET /api/v3/files/{sha256}`, exige consentimento explícito, hash validado `^[0-9a-f]{64}$`, chave cifrada com `safeStorage`; sem envio de ficheiros. Validação real bloqueada: sem chave de teste autorizada |
| 13 | Prevenção antes da execução | Bloqueado no produto | Só demonstrada em pasta de laboratório; `preventionConfirmed=false`; testes privilegiados exigem VM |
| 14 | Wine / `nigor-exe` | Bloqueado | Sem acesso ao NigorOS real; WSL de laboratório sem Wine nem Node. Não se altera o repositório do Higor sem autorização |

## Base de dados, dependências, plataformas, distribuição (ordem 13–23)

| # | Item | Estado | Notas |
|---|---|---|---|
| 15 | SOGBD: 61 ensaios, índices de eventos recentes, histórico por conta | Testado | `a756af9`, `438a82f`; evidência em `.cybersafe-integration/auditoria-global-20261203` |
| 16 | Dependências vulneráveis (Electron, `tar`) | Testado (sem pacote) | Correções sem major `0b17b8d` (40 → 24); Electron 33.4.11 → 45.6.1 + electron-builder 26 + better-sqlite3 13.2.0 `cc72ad8` (24 → 14; Electron sem avisos). better-sqlite3 12.x não compila contra o V8 do Electron 45 (verificado), 13.2.0 recompilado para ABI 150 e carregado com ELECTRON_RUN_AS_NODE. Restam: `tar`/`glob`/`minimatch` só no electron-builder (build), Prisma CLI só dev e excluído do instalador, esbuild dev. Pacote não gerado: freeze sem registo de aprovadores |
| 17 | Android | Não aplicável | Confirmado: não existe edição Android; README e `docs/distribution-channels.md` já o dizem. Nada a anunciar |
| 18 | Windows 0.2.5-rc.1 (e nova candidata) | Compilado (interno) · nova candidata **Bloqueada** | freeze `07b07bc`, Setup SHA-256 `b50bad0b…3a55`, sem Authenticode; **não contém** o Smart Optimization → nova candidata necessária |
| 19 | Instalação no PC do utilizador | Bloqueado | Depende da nova candidata: o `package-windows.mjs` recusa construir sem `CYBERSAFE_APPROVERS_FILE` (registo de aprovadores fora do repo, com o dono) e sem `.approved.json` assinado por um aprovador desse registo. Não se fabrica aprovação. O rc.1 não serve: não tem o Smart Optimization |

## Bloqueios registados no início da auditoria
1. **Integração na main**: PR #6 com CI verde (`78a8544`: verify + Linux), mas sem revisão independente. A main não tem proteção de ramo; não se faz merge sem aprovação.
2. **Nova candidata Windows**: criar o registo de aprovadores fora do repositório (`CYBERSAFE_APPROVERS_FILE`, schema em `scripts/source-freeze.mjs`) e aprovar o freeze (`node scripts/source-freeze.mjs --write --approval <ficheiro>`). Só depois: empacotar, SHA-256, instalar e validar.
3. **VirusTotal real**: chave de teste fornecida pelo utilizador.
4. **NigorOS real / VM**: acesso para validar Linux, Wine, bases privadas do ClamAV e prevenção.

## Próxima ação prevista no início da auditoria
Com o freeze aprovado: `npm run dist --workspace packages/desktop` → verificar SHA-256 → instalar por cima da 0.2.4 com cópia de `%APPDATA%/CyberSafe*` → validar página Otimizar em modo só leitura.

## Regras fixas
- Nada de ações que alteram o sistema no PC principal só para demonstrar; ensaios em VM ou dados de teste.
- O renderer nunca envia caminhos nem comandos: o main cria o plano, o renderer confirma por id, o main volta a verificar.
- Não declarar ganhos sem medição; não declarar `preventionConfirmed=true` sem prova.

## Registo de sessões
- 2026-12-03: commits `454a3b9`, `410be4a`, `f58e01d`, `977c1b7` na branch de integração; tracker criado.
- 2026-12-03: motor de análise (`optimizationEngine.ts`) + painel «Analisar o computador» + aviso de plano com CPU quente.
- 2026-12-03: «Otimizar agora» + modo automático decididos no main (`auto-optimize.ts`), canais `optimization-policy-get/-set/-run/-runs`, painel `OptimizeNowPanel`.
- 2026-12-03: adaptador Linux (XDG autostart, power-profiles-daemon, /tmp por uid) ligado aos mesmos canais e ao modo automático.
- 2026-12-03: controlador de recursos com histerese, consumo próprio e modo de jogo manual (`app:optimization-resources`, `app:optimization-game-mode`).
- 2026-12-03: lock com entradas opcionais `@emnapi/*` repostas (o npm do Windows removia-as e o `npm ci` do Linux falhava); validado com `npm ci --dry-run` no Arch de laboratório sem alterar a sua política `allow-remote`.
- Teste instável conhecido: `core/test/hardware-disk-first-read.test.js` excede o tempo com a máquina sob carga; passa isolado.
- 2026-12-03: CI verde em `78a8544`. Parado nos bloqueios 1–4 acima; todo o trabalho viável sem eles está feito e enviado.

### 2026-12-03 — teste instável do disco e VirusTotal real
- `hardware-disk-first-read`: causa medida. O teste chamava o `fsSize` real (PowerShell) contra o prazo de 4 s do produto e falhava com a máquina carregada. Agora a fonte dos volumes (`lerVolumesWindows`) e o prazo (`diskFirstReadTimeoutMs`) são seams. O teste determinístico cobre a leitura no prazo e a leitura tardia (primeiro snapshot `unavailable` com motivo, depois `ok`, sem leitura duplicada). O teste com o SO real passou para `hardware-disk-first-read.integration.js` (`npm run test:hw --workspace packages/core`, com `CYBERSAFE_HW_INTEGRATION=1`). Os prazos não foram aumentados. Core: 1243 aprovados, 0 falhas.
- VirusTotal validado com a chave real do dono, passada só por variável de ambiente e não guardada. Resultados: hash conhecido 0/56, EICAR 65/67, a repetição veio da cache, hash aleatório `unknown`, pedido sem consentimento recusado, chave inválida `unauthorized`. A chave apareceu no chat, por isso recomenda-se rodá-la.
- Registo de aprovadores encontrado fora do repositório (`.cybersafe-integration/cybersafe-approvals/approvers.json`, dono "Caio Amorim"). O novo freeze fica à espera de CI verde na árvore exata.

### 2026-12-03 — controlador ligado ao scanner, modo de jogo automático, dependências, laboratório Arch
- **Controlador → serviço** (`0f5d527`): nova RPC `resources.setLevel`. Lote das análises agendadas: 32/16/8 por nível. Com o modo de jogo ativo, as análises agendadas são adiadas, ficam no log e o temporizador volta a tentar. O tempo real não muda (lote 32, cobertura igual). A RPC é recusada na lane read-only. Testes do serviço: 1027 + teste novo.
- **Modo de jogo automático:** no Windows usa `scan-engine --focus-state` (SHQueryUserNotificationState, só leitura). No Linux usa o `ClientCount` do Feral GameMode via busctl. Histerese: entra com 2 leituras, sai com 3. O modo manual mantém-se. Medido nesta máquina: `{"ok":true,"state":5}` (normal). A deteção com um jogo real em ecrã inteiro ficou por medir.
- **Smart Optimization** (`45537d7`): achados ordenados por benefício e risco. A limpeza automática de temporários recua (1/2/4/8 dias) quando encontra pouco e volta a 1 dia depois de uma limpeza útil.
- **Dependências** (`513d7ce`): o Prisma, que não era usado, saiu da API; avisos 14 → 10. Os 10 restantes são de build ou desenvolvimento e estão justificados em `docs/security/DEPENDENCY-ADVISORIES-2026-12.md`.
- **Laboratório Arch (CyberSafeArchLab, Node 24.22.3)**, num HOME descartável:
  - XDG: as entradas protegidas (at-spi, gnome-keyring) ficam bloqueadas. Desligar uma entrada cria a cópia do utilizador com `Hidden=true`; repor apaga essa cópia. `/etc/xdg/autostart` ficou intacto.
  - Energia: instalado o `power-profiles-daemon` 0.30-1 (pacote oficial do Arch) e o `python-gobject`. Leitura `balanced`; mudança para `power-saver` e reposição de `balanced`, ambas verificadas.
  - Temporários: só o ficheiro antigo do próprio utilizador ficou elegível.
  - Testes Linux Lite: 56/56.
- Ficaram por fazer: medição com hardware fraco real, FPS com um jogo real, validação no NigorOS real (a cargo do Higor).

### 2026-12-03, empacotamento rc.2

- PR #6 integrado na main (merge `1ac544e`). CI verde em `7b04f0e` (run 47194172725).
- O `npm run dist` falhou no passo 7/8: o electron-builder 26 deixou de trazer o `7zip-bin`. Corrigido no PR #7 (`089a5f2`, devDependency 5.2.0, lock validado no laboratório Arch).
- O freeze aprovado para `7b04f0e` deixa de servir, porque a árvore mudou.
- **Próxima ação exata:** CI verde no PR #7, merge, recompilar os executáveis nativos com `/Brepro`, novo ficheiro de aprovação para o novo head (`windows-025-rc2-<head>`), `source-freeze --write` e `--verify`, `npm run dist`, SHA-256 do instalador.
- Ainda por fazer: instalação neste PC com backup, validação visual, medições, prerelease no GitHub, pacotes Linux, prevenção/Wine, medições em PC fraco.

### 2026-12-03, rc.2 publicada e instalada

- PR #7 integrado (main `bafb474`, CI run 47197283325 verde). Freeze aprovado pelo proprietário `windows-025-rc2-bafb474`, 2170 ficheiros, digest `5fcf2bd7…`, `--verify` conforme.
- `npm run dist` concluído (8/8, provas do launcher passaram). Setup `1187d5bd6c02528bd2955314ebd2e9024421901d57ae9ee794206e6ac4d9d0af`, 216 671 237 bytes, sem Authenticode.
- Prerelease `v0.2.5-rc.2` publicada sem `update-manifest.json` (não é oferecida pela atualização automática). O download foi verificado com `sha256sum -c`.
- Instalada neste PC por cima da 0.2.4 (`/S`, por utilizador, código 0). Backup prévio em `%LOCALAPPDATA%\CyberSafe-Backups\pre-0.2.5-rc.2-20261203-204020` (perfil e quarentena: 94 ficheiros; programa: 426). Rollback: reinstalar `v0.2.4` e repor a pasta Roaming a partir do backup. Os 94 ficheiros do perfil continuam presentes.
- Medido depois de instalar (24 núcleos lógicos, em repouso): 6 processos, 709 MB de working set no total, CPU médio de 0,16 % de um núcleo em 30 s.
- Defeito encontrado: `scripts/package-windows.mjs` não apaga um `LAUNCHER-VERIFICATION-FAILED.json` de uma execução anterior quando a nova passa. Arquivei-o manualmente no backup. Corrigir antes da próxima candidata.
- **Pendente:** validação visual (o pedido de acesso de computer-use expirou sem resposta), medições num PC fraco, modo de jogo com um jogo real, NigorOS real, prevenção/Wine, pacotes Linux 0.2.5.
- **Próxima ação exata:** com acesso de computer-use, abrir Otimizar > Recursos na app instalada e confirmar o painel do modo de jogo; depois corrigir o marcador obsoleto do empacotamento (com teste) e preparar os pacotes Linux 0.2.5.

### 2026-12-03 (noite), validação da rc.2 instalada e trabalho para a rc.3 — pausa para transferência

Estado do Git: ramo `codex/weak-pc-memory`, head `69c3310`, PR #9 em rascunho, CI ainda não confirmada nos dois últimos commits. A main está em `1129046`. Transferência completa em `HANDOFF-CHATGPT.md`.

Validado em execução real (rc.2 instalada neste PC, com sessão iniciada pelo utilizador):
- O Painel mostra os 4 motores (YARA, HashDB, ClamAV, Native C++) como "Ativo".
- Otimizar: a análise funciona e os cartões aparecem (análise, otimização automática, recursos, Smart Optimization, temporários, programas de arranque).
- O modo de jogo automático ativou-se com um sinal real: `scan-engine.exe --focus-state` devolveu 2 (QUNS_BUSY) com a partilha de ecrã do Zoom ativa.
- Defeito encontrado e corrigido (`69c3310`): a partição "Reservado pelo Sistema" (D:, 50 MB) gerava "Pouco espaço". Os volumes com menos de 4 GB passam a ser ignorados.

Memória medida (rc.2, Windows, 24 núcleos, 31,9 GB):
- Interface visível: 6 processos, cerca de 430 MB privados. Por papel (privada/WS): GPU 170/123, main 90/118, serviço 76/96, renderer 48/100, API 35/103, rede 12/54.
- Janela fechada para a tray (60 s): igual, 430 MB. Corrigido em `2bd7059`: a janela escondida é destruída ao fim de 30 s, 2 min ou 10 min (mínimo, reduzido, normal) e recriada quando é pedida. Esta poupança AINDA NÃO FOI MEDIDA numa build instalada.
- Por medir: os perfis (Ultra Lite e Económico) e `--disable-gpu`.

Linux (laboratório CyberSafeArchLab, utilizador `csbuild`, receitas de ensaio NÃO publicadas):
- Dois bloqueios de build corrigidos: `593c659` (preflight do app-builder-bin) e `994ffb6` (prebuilds N-API do better-sqlite3 13).
- Arch `0.2.5rc2-11`: makepkg OK, SHA-256 `5f73ca77…6088`.
- Nigor `0.2.5rc2-8`: makepkg OK, SHA-256 `fa43c538…295f`. Atualização a partir de 0.2.4-2 aplicada no laboratório. ABI_OK no Electron 45.6.1 (ABI 150).
- **Problema aberto:** com `systemd-run --user -p MemoryMax=1G` o OOM killer matou a aplicação Nigor ao fim de 12 s (pico de 1 GB). A causa ainda não foi identificada.
- A publicação Linux 0.2.5 continua bloqueada de propósito: o `prepare-recipe.sh` só aceita versões estáveis.

### 2026-12-03 — diagnóstico de memória e preparação da rc.3

- Os quatro checks do PR #9 passaram em `e416fb4`.
- O Nigor `0.2.5rc2-8` foi iniciado no Arch WSLg com perfis de teste independentes. Os três ensaios usaram as mesmas definições ClamAV (`main`, `daily` e `bytecode`, verificadas por SHA-256), aceleração gráfica e swap desativada na unidade. A 1 GiB a unidade registou `oom-kill` ao fim de 11,9 s. Sem teto configurado para a unidade, o pico foi de 1,72 GiB, com `clamscan` a cerca de 971 MiB de RSS durante o arranque. A 2 GiB a aplicação ininterrupta completou cinco minutos, com pico de 1,72 GiB e cerca de 0,76 GiB em regime estabilizado. Os erros de GPU na execução de 1 GiB surgiram após o OOM.
- O controlador passa a considerar o limite efetivo do processo em Linux e mostra-o no painel de recursos. Um teste com o Electron empacotado confirmou que o runtime lê o teto de 1 GiB mesmo quando o sistema reporta cerca de 15 GiB de RAM física. A alteração corrige a classificação. O arranque com os motores e as definições ensaiados continua sem suporte demonstrado a 1 GiB.
- Regressões locais com a correção: aplicação 3096 aprovados, desktop 773 aprovados e 3 ignorados, contrato da versão 7 aprovados. A poupança de memória da janela escondida ainda requer medição na rc.3 instalada.
- Versão `0.2.5-rc.3` preparada na branch do PR #9. A sequência é confirmar CI, integrar na main, preparar o inventário no commit de distribuição e obter a aprovação exata de freeze.
- Um quarto ensaio no Arch WSLg, com as mesmas bases ClamAV, completou dois minutos sob um teto de 1,5 GiB. O arranque atingiu o limite sem OOM. A margem para outras cargas a 1,5 GiB continua por validar.
- A janela criada pelo arranque automático com `--hidden` também agenda a libertação do renderer. O teste reproduziu a falta do temporizador quando a janela nasce escondida e confirmou que abrir a janela cancela a libertação.

### 2026-12-04 — RC3 e ensaios prolongados

- **Distribuição Windows.** PR #9 integrado no commit `b93ac5b5518488ae17b478ed75d9522c17325972`; [CI](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47289619410) aprovada. Freeze `windows-025-rc3-b93ac5b`, árvore `999955d9039ff933c3f252e6aee6e5b5dd374e2d`, 2174 entradas, digest `fb2c4f8471baf5f86a82e41bd98a0fcfe003442044719d9f9c7f347ca80ec738`. Setup online de 216 672 017 bytes, SHA-256 `73e2b9abd620545d470dfed3b12f521cb76d58a6b2f25bf6eae473718f336066`, 439 ficheiros extraídos iguais ao payload montado. A variante offline contém as bases e é interna. A [RC3 pública](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.5-rc.3) é uma Preview manual sem Authenticode nem manifesto de atualização. Download anónimo, somas, tag e Latest `v0.2.4` confirmados.
- **Recuperação e medição Windows.** 917 ficheiros no backup frio RC2 com correspondência SHA-256, 11/11 bases SQLite aprovadas e Setup RC2 verificado. Primeira linha de base RC2: janela ao fim de 1,64 s, mediana 401,2 MiB privados nas amostras finais e pico 504,6 MiB. Mais tarde, oito amostras com janela aberta oscilaram entre 381,5 e 382,8 MiB privados. O WSL encaminhava a porta 4000 durante o primeiro ensaio e ambos os lados devolviam o mesmo boot ID. A comparação da prontidão da API depende de medir a instância Windows local.
- **Linux/WSLg.** Em Nigor `0.2.5rc2-8`, com `MemorySwapMax=0`, um perfil novo a 1 GiB terminou por OOM em cerca de 26 s. A 1,5 GiB completou 750 s e três análises de 24 ficheiros benignos, com todos os motores ativos, pico no limite e cerca de 577 MiB de mediana no fim. A proteção em tempo real estava desativada neste perfil novo. Esta execução não prova cobertura defensiva nem um requisito mínimo para hardware.
- **Limite da matriz.** O Chromium transferiu o processo principal para um scope XDG. A 4 GiB, uma observação simultânea mediu cerca de 549 MiB na unidade do ensaio e 45 MiB no scope separado. O processo principal media 186 MiB RSS, 96 MiB PSS e 70 MiB USS. O teto da unidade não equivale a um teto de toda a aplicação ou a RAM mínima de um computador.
- **Série corrigida na RC3.** O bus de laboratório manteve o processo principal no cgroup. A 1 GiB, o primeiro OOM foi registado aos 26,61 s, antes de qualquer pedido de análise. Na amostra anterior, `freshclam` consumia 623 MiB USS. A 1,5 GiB, a unidade completou 651,98 s, com pico de 1 536 MiB e mediana de 589 MiB nos 30 s finais. A 2 GiB, completou 652,45 s, com pico de 1 666 MiB e mediana final de 707 MiB. A 4 GiB, completou 652,33 s, com pico de 1 562 MiB e mediana final de 602 MiB. Em cada ensaio concluído houve três análises de 24 ficheiros, sem falhas nem inconclusivos, com as bases ClamAV `daily` 28201 carregadas e uma instância de XTerm a alojar uma carga de 96 MiB. O `clamscan` atingiu 962–963 MiB USS. Estes ensaios medem o grupo num perfil descartável sem swap, com o tempo real e a libertação do renderer validados separadamente.
- **Ensaios defensivos.** No laboratório com o commit RC3, o `clamd` detetou EICAR individual, em ZIP e em ZIP aninhado e a quarentena confirmou os três. Um ensaio separado do percurso watcher → análise → histórico/quarentena teve 11 veredictos, zero falhas ou inconclusivos, mediana 3,18 s e p95 3,24 s. O ensaio foi feito sem interface e com política de isolamento expressa no perfil descartável.
- **GameMode.** NetHack autenticou-se no GameMode (`ClientCount` 0 → 1). O cliente adiou o pedido enquanto o jogo estava ativo. O serviço ainda respondeu `game-mode` depois de o cliente sair do GameMode, e aceitou uma nova análise agendada após o intervalo do controlador. O ensaio decorreu no WSLg; os FPS e a interação com o ambiente gráfico Nigor continuam por medir.
- **ClamAV A/B.** Mesmos 24 ficheiros e bases do laboratório. Um lote em `clamscan` levou 6,47 s. O `clamd` respondeu em 20 a 190 ms por lote após o arranque, mantendo cerca de 960 MiB residentes. A recarga sequencial fez a análise coincidente esperar cerca de 36 s e atingiu cerca de 983 MiB. A recarga concorrente chegou a 1,88 GiB no daemon e o pedido medido respondeu em 27 ms. O perfil Economia mantém o motor sob procura. O perfil Desempenho usa daemon local, um worker e recarga sequencial. Nenhum ensaio reduziu as bases ou as regras.
- **Arranque sem interface.** O serviço Nigor RC3 empacotado, sozinho e sob 1 GiB sem swap, terminou por OOM em 6,06 s. Na amostra anterior, o `clamscan` usava cerca de 862 MiB USS. Libertar o renderer reduz a carga do desktop; o custo de carregar as bases também limita o modo sem interface.
- **Controlador em revisão.** O relógio de libertação da janela passa a acompanhar a primeira amostra e as mudanças de nível, conservando o tempo que a janela já passou escondida. A interface passa a identificar que o limite observado pertence ao processo principal. Build de oito workspaces, 778 testes desktop aprovados e um ignorado, 3096 testes da aplicação aprovados. Este ajuste segue no PR #10 e a RC3 publicada continua no commit congelado.
- **RC3 Nigor instalada em WSLg.** Um bus de laboratório manteve o processo principal no grupo de 4 GiB durante a prova da janela. A RC3 libertou o renderer aos 600,5 s e voltou a criá-lo por invocação aos 667,7 s. Serviço e API mantiveram os PIDs. Com o renderer ausente, o serviço concluiu 24/24 ficheiros benignos, sem falhas ou inconclusivos, e publicou três deteções EICAR em Downloads. A proteção estava ativa em estado Degradado. O renderer tinha 76 MiB USS na amostra anterior. As amostras do grupo foram 525 MiB antes e 462 MiB depois. A captura confirma o ecrã de arranque da janela recriada no WSLg.
- **Amostras individuais.** O scanner YARA do laboratório atingiu 14,25 MiB de RSS num lote benigno de 24 ficheiros. O motor nativo RC3 atingiu 8,68 MiB de RSS a inspecionar um PE benigno. São execuções isoladas, com valores RSS por processo. HashDB faz parte do serviço e permanece nas métricas desse processo. A API de inspeção devolveu `no-indicator` com `launchAuthorised:false`.
- **Arch e Nigor.** `makepkg` gerou os pacotes internos RC3. Nigor `0.2.5rc3-8` SHA-256 `697e2ec45a32cc8258edd13bb91efd6ab0df66f85a27e9a9c6053d97af27adb7`. Arch `0.2.5rc3-11` SHA-256 `bfe755efea410a6acfec41768fce9df704c0a8d07926322a15d00cf90b14a5ea`. A receita de distribuição pública continua a exigir uma versão estável.
- **Execução e Wine.** `FAN_OPEN_EXEC_PERM` devolveu `EPERM` sem privilégios. No laboratório privilegiado, o kernel recusou e depois permitiu a execução de um ELF benigno marcado, conforme a decisão. O Wine 11.21, obtido de um pacote Arch com assinatura válida, executou um PE benigno com código 42 e zero eventos `FAN_OPEN_EXEC_PERM` para esse ficheiro. A integração Wine precisa de uma decisão própria para o ficheiro efetivamente aberto pelo launcher. O teste não instalou qualquer mecanismo residente de bloqueio.
- **Próximas ações.** No Windows, a RC2 continua aberta. Sair pela tray, verificar um backup frio atualizado, instalar a RC3 e medir as duas versões sob o mesmo corpus, com o serviço e a API locais confirmados. No Linux, repetir com hardware Nigor OS real e medir os períodos de arranque e carga. Validar o launcher Wine e a prevenção no ambiente isolado de integração. A validação VirusTotal fica dependente de uma chave nova aprovada.

- **Retorno de Nigor OS real.** Higor confirmou serviço automático, assinatura experimental e deteção e isolamento EICAR em cerca de cinco segundos no Nigor `0.2.4-8`. O estado mantém-se pós-gravação, com `preventionConfirmed: false`. A versão publicada usa Electron `33.4.11`. O executável do pacote Nigor RC3 de laboratório confirmou `45.6.1`, com ClamAV `1.5.4-2` do sistema. O próximo pacote depende de um ClamAV corrigido disponível em canal compatível e de uma política de versão efetiva. Os critérios para ensaio conjunto de prevenção, fila, quarentena/restauro USB e atualização após reinício estão no [guia Nigor](../nigor-handoff/VALIDACAO-RECURSOS-E-MODO-DE-JOGO.md#aceitação-conjunta-no-nigor-os).

### 2026-12-04 — integração do PR #10 e próxima Preview

- PR #10 integrado em `fa8a0a6f6540b04d4cb1f9f21cdd60aa7af1386c` com [CI Windows e Linux aprovada](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47312774591). O Setup RC3 publicado conserva o freeze e o commit anteriores.
- A RC4 usa o limite Linux efetivo para recusar novas cargas locais de ClamAV e FreshClam até 1 GiB. Os veredictos que dependiam do ClamAV ficam incompletos e o estado apresenta `memory-budget`. A recusa é reavaliada nas verificações normais. Os limites de concorrência e a recarga sequencial do daemon mantêm-se. Esta regra cobre o caso medido de um teto de 1 GiB. Pressão transitória acima desse teto e mínimos em hardware real continuam por validar.
- O scanner Linux e a admissão do daemon verificam a versão do executável nas séries 1.4 e 1.5. No Nigor, o estado apresenta a versão observada em `clamscan` separadamente das revisões das assinaturas. Um ClamAV real `1.5.4` foi recusado com `unsupported-version` e um `1.5.5` assinado pela Talos completou o probe a 2 e 4 GiB em WSLg. A 1 GiB não houve OOM e o probe terminou com `memory-budget`. Estes foram ensaios dirigidos do motor, sem a duração da matriz RC3.
- O bundle Windows `1.5.5` foi obtido pelo procedimento Talos original e preserva a fonte e a assinatura correspondente. A execução relocalizada e uma análise benigna com 3 628 216 assinaturas passaram. A RC4 tem identidade própria e precisa do seu freeze aprovado antes de gerar Setup.
- O preflight físico continua a encontrar a RC2 aberta. A atualização autorizada depende da saída normal pela tray, da nova cópia fria com quick_check e da verificação de versão e payload após instalar. A validação visual no Windows depende de interação manual.

### 2026-12-04 — RC4 publicada e instalada

- **Freeze.** A primeira aprovação (`ebc117…`) incluía binários nativos que não coincidiam com uma compilação limpa, e o `--write` recusou-os. O launcher e o `scan-engine` foram recompilados com `/Brepro` em dois worktrees independentes e deram hashes iguais (`477f2aed…` e `ee40397f…`). O proprietário aprovou o novo digest `fe3a30d7456985c36188c7a4dd9bdd059fabd6f335508006643754037d725b4a` (HEAD `35feeb5`, árvore `bb145373`, 2175 entradas). O registo de aprovação é `windows-025-rc4-35feeb5-fe3a30d.json`. Estado: Concluído.
- **Distribuição.** Setup de 325 716 363 bytes, SHA-256 `0d0c92defd06f0a0014552e8bdf1de662a001b308441fdf7a151f8691fc3249b`, sem Authenticode. O payload tem 443 ficheiros e foi conferido: launcher e motor iguais aos reproduzíveis, ClamAV 1.5.5, prebuild SQLite win32-x64 e bases iniciais ClamAV. Publicado como [pré-release `v0.2.5-rc.4`](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.5-rc.4), sem manifesto de atualização automática. O download publicado foi verificado contra o `SHA256SUMS.txt`. PR #11 integrado (`686442b`). Estado: Concluído.
- **Instalação no PC.** A RC2 estava fechada (0 processos, serviço parado). Backup frio novo `before-windows-025rc4-20261204-114140`: 917 ficheiros com SHA-256 conferido e 12/12 bases SQLite com `integrity_check` ok. O instalador de reversão da RC2 está guardado e verificado. A instalação silenciosa terminou com saída 0, versão `0.2.5-rc.4` e `app.asar` igual ao payload. Dos 477 ficheiros de dados, nenhum ficou em falta. A janela abriu em 0,9 s, com os quatro motores ativos no Windows e a conta e a quarentena preservadas. Estado: Validado em execução.
- **Memória Windows RC4.** Interface aberta: 464 MB privados (788 MB de working set). Janela escondida há 20 s: 475 MB. Janela escondida há 10 min, com o renderer libertado (5 processos): 374 MB privados e 575 MB de working set. A base RC2 do tracker (381–401 MiB com a janela aberta) foi medida noutro momento e com outro método. A comparação direta continua pendente.
- **ClamAV `unsupported-version`.** O diagnóstico está correto: a 1.5.4 tem 10 vulnerabilidades corrigidas na 1.5.5 e na 1.4.7 (18-11-2026). O Arch `extra` ainda distribui a 1.5.4-2. A receita oficial `1.5.5-1` foi compilada no laboratório, com a assinatura Talos `Passed`. Receita para o Higor em `docs/nigor/CLAMAV-1.5.5-NIGOR.md`. A política de versões aceita automaticamente qualquer versão corrigida mais recente.
- **Defeito encontrado e corrigido (PR #13).** Um adiamento do FreshClam por memória com 1 GiB ficava registado como falha, com backoff de 6 h. Os arranques seguintes, mesmo com 4 GiB, mostravam `definitions-stale`. A correção dá código próprio ao adiamento e volta a tentar ao fim de 15 min. Suite de serviço: 1029 + 12, 0 falhas.
- **Matriz Nigor RC4 com ClamAV 1.5.5 a funcionar** (WSL, 240 s por teto, sem swap):

  | Teto | ClamAV | Pico |
  |---|---|---|
  | 1 GiB | `memory-budget` | 336 MiB |
  | 1,5 GiB | ativo | 1279 MiB |
  | 2 GiB | ativo | 1462 MiB |
  | 4 GiB | ativo | 1280 MiB |

  Não houve OOM em nenhum teto. As linhas `status=5/TRAP` aparecem só no `systemctl stop`: o processo termina mal com SIGTERM, o que fica por investigar. Faltam ensaios com análises reais e em hardware Nigor OS.
- **dev-canary (PR #12, integrado).** O ENOENT era consequência de um timeout de 10 s: o hook apagava a pasta com o scan ainda a decorrer. O teste passa a cancelar a análise e a esperar pelo estado terminal antes da limpeza, com um limite de 60 s. Não houve indícios de interferência do Defender.
- **Próximas ações.**
  1. Integrar o PR #13 depois da CI.
  2. Medir a RC2 e a RC4 com o mesmo método: perfis, análises, modo de jogo e Smart Optimization.
  3. Investigar o TRAP no SIGTERM.
  4. Fazer ensaios prolongados com análises a 1,5 GiB.
  5. Validar o launcher Wine e a prevenção.
  6. Testar em hardware Nigor real.
  7. Preparar a 0.2.5 estável.

  O VirusTotal continua dependente de uma chave nova; não usar a que foi exposta.

### 2026-12-04 (tarde) — preparação da 0.2.5 estável

Política: não se publica nova candidata para uma correção isolada. As melhorias juntam-se numa candidata, salvo correção urgente de segurança.

- **Versão instalada no PC.** `0.2.5-rc.4`, por utilizador, com 5 processos ativos. A atualização autorizada está concluída.
- **TRAP no SIGTERM (Linux). Validado em execução.**
  - *Causa.* O `systemctl stop` e o fim de sessão enviam SIGTERM a todo o cgroup. Foi isolada por eliminação, processo a processo e depois aos pares, no laboratório Nigor RC4. Nenhum filho sozinho derruba o principal. O par zygote + GPU derruba-o 47 ms depois: o Chromium não consegue relançar a GPU e aborta de propósito (SIGTRAP).
  - *Defeito secundário.* A recarga da janela em `render-process-gone` não tinha limite. Com o zygote morto, entrava num ciclo de `launch-failed`.
  - *Correções* (`10ac6ae`, `f8400bb`):
    - política `renderer-recovery.ts`: atraso crescente e no máximo 3 recargas por minuto;
    - em Linux, `disable-gpu-process-crash-limit` só a partir do `before-quit` ou de um sinal (em uso normal, o recurso ao modo por software não muda);
    - o serviço trata SIGTERM, SIGINT e SIGHUP em POSIX com `shutdown()` e um prazo de 2,5 s.
  - *Prova.* Pacote de laboratório `0.2.5rc4.sig2-8`. Três `systemctl stop` e um SIGTERM direto ao processo principal terminaram `success`, com a base SQLite `integrity_check ok` e 0 processos restantes no cgroup. Antes, os três cenários davam `status=5/TRAP`. O switch passado na linha de comandos tinha sido confirmado antes como causa (A/B: base TRAP, switch OK, base TRAP).
  - *Testes.* 6 novos testes. Desktop: 781 aprovados, 0 falhas, 3 ignorados. Serviço: 1029 + 12, 0 falhas.
  - *Notas.* O registo `signal` do handler Node não aparece no `exit.log`: o Chromium trata o SIGTERM primeiro e chama o `before-quit`, que agora cobre o caso. Os 2 testes desktop e os 7 de serviço que falharam num worktree novo deviam-se à falta de `native-engine/build/Release`. Com o motor compilado, passaram.
- **Comparação RC2 vs RC4 no Windows. Preparada, mas não executada.**
  - *Banco de ensaio.* `auditoria-global-20261203/ab-rc2-rc4/` (`ab-run.mjs` e `sample.ps1`). Cada versão corre a partir do payload extraído do seu Setup (RC2: 439 ficheiros; RC4: 443 ficheiros, `app.asar` `918d0ca2…`, igual ao publicado). Usa `USERPROFILE` e `--user-data-dir` isolados, as mesmas bases ClamAV, YARA e HashDB copiadas do perfil, e o mesmo corpus de 150 DLL do sistema.
  - *Fases.* Arranque até à janela; interface aberta (12 × 5 s); 3 análises com amostragem; janela escondida aos 30 s e aos 11 min; saída por `Browser.close`, com tempo e processos restantes.
  - *Bloqueio.* O pipe e a porta 4000 são partilhados, por isso a RC4 instalada tem de sair primeiro pela tray. O ecrã do PC estava bloqueado e a saída pela tray não foi possível. Não se termina a app à força.
- **Próxima ação exata.**
  1. Com o PC desbloqueado: sair pela tray, correr `node ab-run.mjs rc2` e depois `node ab-run.mjs rc4`, e reabrir a RC4 instalada.
  2. Ensaios Nigor prolongados (30–120 min) a 1, 1,5, 2 e 4 GiB, com análises, atualização de assinaturas e validação do PR #13.
  3. Prevenção e Wine no laboratório isolado.
  4. Pacotes NigorOS com o ClamAV 1.5.5 e o relatório para o Higor.
  5. Auditoria das funcionalidades e candidata única da 0.2.5 com freeze reprodutível (`/Brepro` antes do digest).

### 2026-12-04 — PR #15 na main e série Nigor de 30 minutos

- **Base de distribuição.** `main` em `3bc33ddf8905dfd5a269ce2d7964db31407b495c`, merge do [PR #15](https://github.com/MatrixChill/cybersafe-assistant/pull/15), com [CI Windows e Linux aprovada](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47345448307). A RC4 pública aponta para `35feeb5`. Os PRs #12 a #15 entraram depois desse commit. Uma nova distribuição tem de congelar uma descendente da `main` que inclua essas correções.
- **Série Nigor `0.2.5rc4.sig2-8`.** ClamAV 1.5.5, base `daily` 28201, sem swap na unidade. Cada execução durou cerca de 1 800 s e completou seis análises de 24 ficheiros. A 1 GiB, `memory-budget`, 144/144 inconclusivos e pico de 462 MiB. A 1,5, 2 e 4 GiB, zero inconclusivos por teto e picos respetivos de 1 502, 1 505 e 1 560 MiB. Nenhuma unidade registou OOM e o encerramento terminou normalmente.
- **Âmbito da série.** O tempo real estava desativado pelo perfil do laboratório. O registo `mainInUnit` confirma que o processo principal saiu do grupo em todos os tetos quase logo após a primeira amostra. Os picos descrevem a unidade medida. Para medir a aplicação toda, repetir com bus privado, validar todos os PIDs e ativar o tempo real expressamente no perfil descartável. O cenário de 1 GiB tem cobertura ClamAV limitada e os tetos não estabelecem requisitos mínimos do computador.
- **Windows instalado.** A intenção do serviço está em `disabled` desde 13 de novembro de 2026, acompanhada por um evento `protection.changed`. A cópia fria feita antes da RC4 tem o mesmo SHA-256 do ficheiro atual. A atualização preservou esta preferência, que o serviço mapeia para `off_manual`. A RC4 saiu normalmente. O novo backup confirmou 922 ficheiros e SQLite 11/11. A RC2 extraída do Setup oficial arrancou num perfil descartável e confirmou o listener da sua API. A comparação mantém as interações com o antivírus manuais.
- **ClamAV residente.** A prova de disponibilidade analisa um ficheiro benigno pelo daemon quando este confirma o diretório e a versão das assinaturas selecionadas. O scanner usa a mesma vaga, o mesmo cancelamento e a mesma lease da base. A comparação real com ClamAV 1.5.5 e a base 28201 confirmou `clamscan` 1 → 0, 6 383 → 24 ms e pico da unidade 1 941,7 → 988,8 MiB. Uma execução por variante, teto 4 GiB, sem OOM. A unidade inclui o daemon. [Gestão da memória de clamd e FreshClam](https://docs.clamav.net/manual/Installing/Docker.html).
- **1 GiB com tempo real ativo.** Cgroup de laboratório com rede e D-Bus privados, processo principal contido durante 600,8 s e pico de 438,6 MiB, sem OOM. Os 72 ficheiros das três análises manuais ficaram inconclusivos devido à indisponibilidade do ClamAV. O limite da unidade não representa um requisito de RAM do computador.

### 2026-12-04 — comparação Windows, tempo real Nigor e preparação da distribuição

- **Integração.** [PR #16](https://github.com/MatrixChill/cybersafe-assistant/pull/16) integrado em `db369bc8e9ff33ee7a4bfd4cdf82b989da1d8329`. O [PR passou a CI](https://github.com/MatrixChill/cybersafe-assistant/actions/runs/47373757925). Contém as correções posteriores ao Setup RC4. O launcher e o motor C++ para Windows coincidiram com compilações limpas independentes usando `/Brepro`. O preflight confirmou os inputs, ClamAV 1.5.5 (44 ficheiros), YARA 4.6.0 e licenças. O manifesto de freeze da nova 0.2.5 ainda está por aprovar.
- **Windows A/B, scanner.** Serviços dos Setups oficiais, ambos com perfil vazio, as mesmas definições, 150 ficheiros benignos e a mesma sonda de processos, com proteção contínua desativada em ambos. RC2 / RC4: 71,921 / 71,524 s, 150 ficheiros analisados e zero falhas ou inconclusivos. Pico privado 1 282,1 / 1 285,0 MiB, working set somado 1 301,1 / 1 304,9 MiB. `clamscan.exe` atingiu cerca de 1 211 MiB privados em ambas. Uma passagem por variante permite localizar o maior custo, com resolução insuficiente para atribuir uma melhoria inferior a 1 s à versão. Páginas partilhadas podem aparecer em mais de um processo. A comparação gráfica permanece aberta: RC2 tem amostras de janela aberta e escondida, RC4 aguarda saída normal da RC2 de laboratório.
- **Perfis e modo de jogo.** Três falhas consecutivas da leitura expiram o modo automático, mantendo o modo manual independente. O nível de recursos é reenviado após reconexão do serviço. Regressões cobrem a recuperação da leitura, a sequência de entrada e saída e a reconexão sem duplicar pedidos.
- **Linux com tempo real ativo.** Quatro execuções de cerca de 10 min com a build de laboratório `0.2.5rc4.sig2-8`, sem swap na unidade, com o processo principal contido. Cada execução teve três análises de 24 ficheiros benignos, um processo concorrente de 96 MiB e duas rondas de EICAR simples, ZIP e ZIP aninhado.

| Teto da unidade | Pico da unidade | Inconclusivos nos 72 ficheiros | Alertas EICAR |
|---|---:|---:|---:|
| 1 GiB | 438,6 MiB | 72 | 2/6, só simples |
| 1,5 GiB | 1 385,5 MiB | 0 | 6/6 |
| 2 GiB | 1 387,3 MiB | 0 | 6/6 |
| 4 GiB | 1 413,5 MiB | 0 | 6/6 |

Nenhum OOM. Os alertas publicados apareceram entre 3,02 e 17,21 s depois de escrever os ficheiros. A política de ensaio produziu alertas e conservou os originais. A área monitorizada manteve o modo `post-write` e `preventionConfirmed: false`. A 1 GiB, a cobertura do ClamAV ficou indisponível. O perfil privado arrancou com o corpus inicial YARA limitado e com rede isolada, sem provar uma atualização online de assinaturas. O tempo de fecho da janela no ensaio de memória não ficou confirmado.

- **Wine e prevenção.** Com o pacote Nigor do laboratório e um corpus YARA verificado, a inspeção do PE benigno devolveu `no-indicator`, SHA-256 e tamanho. A cópia selada com o mesmo SHA-256 foi usada pelo Wine e devolveu 42. O contrato devolveu `launchAuthorised: false`; a autorização para o PE benigno foi explícita no ensaio. Uma tentativa inicial durante o arranque devolveu `coverage-incomplete` e não abriu o Wine. O gancho ELF privilegiado foi demonstrado num alvo isolado. A integração de prevenção para os arranques reais do Nigor, DLL e MSI fica por demonstrar.
- **Pacotes Linux de revisão.** Construídos de `45d5a23cceff23905b797b4029a7a3f6467946b8`, depois integrado sem alterações de código. AppImage e `.deb` passaram os verificadores de conteúdo e identidade; os pacotes Arch passaram `makepkg`, testes e inspeção de metadados. O Nigor abriu o painel sem conta em X11, com pacote montado só para leitura no caminho gerido. A máquina real do Higor, polkit gráfico e atualização instalada continuam a precisar de aceitação.

| Pacote de laboratório | SHA-256 |
|---|---|
| Arch 0.2.5-11 | `26c469c6444ae1572cff6a374e6988cd4d4b91fe936e88d568ec2be5c91591b6` |
| Nigor 0.2.5-8 | `654aded25005c6dac6d51cb6f4f36cb8560d6459e50c3d0bb562bdb52bd7e2e0` |
| Linux Lite `.deb` 0.2.5 | `4f836d65558e27ff3f4cbd6a1d34166af2e6a314ebe753b211da9b46ef315850` |
| Linux Lite `.AppImage` 0.2.5 | `abf5da5b455075fdcb200052ecb37b44cfa6662a9a720bebd2ca9b0ab7ad3a7d` |

- **Dependências.** `npm audit` passou de 10 para 8 avisos e `--omit=dev` de 1 para 0. Os 8 avisos restantes atingem ferramentas de build; as alterações e os intervalos que impedem os outros upgrades estão registados no [relatório](../security/DEPENDENCY-ADVISORIES-2026-12.md). O VirusTotal real continua por validar com uma chave nova autorizada.

## Missão comercial permanente (2026-12-10)

Além do produto, cada sessão revê patrocínios, financiamento, parcerias e clientes-piloto. Os dados comerciais ficam **fora deste repositório público** (pasta privada `business/` do mantenedor). Regras: a proteção essencial continua gratuita e open source; não se vendem dados; contactos, publicações, contas, candidaturas e pagamentos reais só com autorização explícita; propostas não contam como receita. Centro de Investigação: página integrada (3f5f6cc, dc167c1); falta reconfirmar na interface o PUT de estados.

### Revisão da estratégia comercial (2026-12-10)

Prioridade: financiar o desenvolvimento (patrocínios, fundos, créditos, desenvolvimento patrocinado). Venda direta, pilotos em clientes e programa de lojas ficam **adiados** até haver validação do produto. Patrocinadores nunca influenciam veredictos.
