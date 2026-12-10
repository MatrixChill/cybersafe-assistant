# PR #34 — guia para a revisão humana independente

Este guia serve para quem fizer a revisão humana independente obrigatória. Não substitui essa revisão. Nenhum agente aprovou este PR, e os testes automáticos não contam como revisão independente.

**Âmbito:** são 70 ficheiros, com cerca de 5200 linhas acrescentadas. Cerca de 1000 são documentação e medições em `output/`.

**Ordem sugerida:** 1 → 2 → 3 → 4 → 5, que concentram o risco de privilégio e privacidade. As restantes áreas podem ser revistas depois.

**Como correr os testes localmente:**
- `npm ci`, depois `npm run build:all`, depois `npm test`;
- os testes de cada área estão listados abaixo.

---

## 1. Monitores nativos C++
- **Ficheiros:**
  - `packages/native-engine/src/access_monitor_linux.cpp`
  - `packages/native-engine/src/access_monitor_windows.cpp`
  - `packages/native-engine/CMakeLists.txt` (novo alvo `cybersafe-access-monitor`)
- **O que muda:** um processo à parte que só emite linhas JSON (`ready`, `open`, `overflow`, `unavailable`, `mark-failed`). Não lê o conteúdo de nenhum ficheiro.
- **Riscos a verificar:**
  - escape de JSON de caminhos com aspas, barras ou bytes não UTF-8;
  - limites de buffer na leitura de `/proc/<pid>/stat` e `/proc/<pid>/exe`;
  - fugas de handles com `OpenProcess`;
  - crescimento da cache PID+arranque, que deve ser limitado;
  - o processo terminar de forma limpa ao receber um sinal.
- **Testes:** o build do alvo no CI (Linux e Windows) e a validação ETW sintética (área 2).
- **Aceitação:**
  - nenhum caminho do código lê o conteúdo de ficheiros;
  - a saída é sempre JSON válido;
  - a cache tem um limite;
  - sem as permissões necessárias, emite `unavailable` e termina sem falhar.

## 2. ETW (Windows)
- **Ficheiros:**
  - `access_monitor_windows.cpp`
  - `scripts/anti-stealer/validate-etw.ps1`
  - o passo novo em `.github/workflows/ci.yml`
- **O que muda:** sessão ETW em tempo real com o fornecedor `Microsoft-Windows-Kernel-File`, evento 12 (Create). Os eventos do próprio processo são ignorados.
- **Riscos a verificar:**
  - a sessão tem de ser parada em todas as saídas (uma sessão órfã continua a consumir recursos);
  - nome de sessão em colisão com outra instância;
  - a exigência de administrador ou do grupo Performance Log Users;
  - perda de eventos com carga alta.
- **Testes:** no CI, `validate-etw.ps1 -Readers 200 -SoakSeconds 20 -MinRatio 0.95`, com dados sintéticos. **A validação na instalação real ainda não foi feita** e precisa de autorização do mantenedor.
- **Aceitação:**
  - a sessão é limpa depois de um kill;
  - pelo menos 95 % dos eventos sintéticos são capturados;
  - nada exige desativar o Defender ou contornar o UAC.

## 3. fanotify (Linux)
- **Ficheiros:**
  - `access_monitor_linux.cpp`
  - `scripts/linux-lite/package-linux.mjs`
  - `scripts/linux-lite/arch/PKGBUILD.in`
- **O que muda:** `FAN_CLASS_NOTIF`, só notificação. Não usa eventos de permissão, por isso **não bloqueia nada**. Marca apenas os diretórios passados como argumento. `FAN_OPEN_EXEC` serve para manter a identidade dos processos curtos.
- **Riscos a verificar:**
  - precisa de `CAP_SYS_ADMIN`: confirmar como o pacote concede essa capacidade e que não concede mais do que isso;
  - `FAN_Q_OVERFLOW` tem de marcar a cobertura como parcial;
  - o interpretador ELF (ld.so) não pode ser atribuído como executável.
- **Aceitação:**
  - não há eventos de permissão;
  - um overflow aparece como cobertura parcial;
  - sem `CAP_SYS_ADMIN`, o estado é "indisponível" e não "protegido".

## 4. IPC
- **Ficheiros:**
  - `packages/desktop/src/preload.ts`, `main.ts` e `electron.d.ts`
  - `packages/service/src/rpc-request-queue.ts` e `engine.ts`
  - os testes `r6-l13-ipc-security`, `final-security-bridge` e `dev-windows-readonly-boundary`
- **O que muda:** novos canais para o estado do Anti-Stealer e do Network Shield e para o proxy do utilizador.
- **Riscos a verificar:**
  - cada canal novo tem de estar na allowlist do preload;
  - nenhum canal pode aceitar caminhos ou comandos arbitrários do renderer;
  - o renderer não pode ganhar privilégios administrativos.
- **Aceitação:**
  - os testes de fronteira IPC passam;
  - o renderer só lê estados;
  - nenhuma ação privilegiada nova fica exposta.

## 5. Processos privilegiados
- **Ficheiros:**
  - `packages/service/src/anti-stealer-runtime.ts`
  - `packages/service/src/network-shield-runtime.ts`
  - `packages/desktop/src/user-proxy.ts`
  - `packages/native-windows/src/powershell.ts`
- **O que muda:**
  - o serviço (LocalSystem ou root) arranca e supervisiona o monitor nativo;
  - o proxy da conta é lido no processo do utilizador com `reg.exe query` (caminho absoluto em `System32`, timeout de 5 s), porque o serviço não vê o HKCU da sessão.
- **Riscos a verificar:**
  - o executável do monitor tem de ser resolvido por caminho fixo e não pelo PATH;
  - argumentos sem interpolação de shell;
  - o reinício não pode entrar em ciclo apertado (ver `restartTimer`);
  - a saída de `reg query` dependente da língua do sistema.
- **Aceitação:**
  - só se usa `execFile` com caminhos absolutos;
  - o reinício tem backoff;
  - um proxy ausente ou inválido dá "sem proxy" e não um erro silencioso.

## 6. Anti-Stealer
- **Ficheiros:**
  - `packages/core/src/access-monitor.ts`, com o teste `packages/core/test/access-monitor.test.js`
  - `packages/service/src/anti-stealer-runtime.ts`, com o teste `packages/service/test/anti-stealer-runtime.test.js`
  - `packages/app/src/pages/AntiStealerPage.tsx`, com o teste `packages/app/test/anti-stealer-ui.test.ts`
- **O que muda:** os caminhos de dados de browsers e carteiras são classificados por `classifyCredentialPath`. A identidade é `pid@start`; sem hora de arranque fica `pid@?#n`, que é sempre única.
- **Riscos a verificar:**
  - **um PID reutilizado nunca pode herdar eventos de outro processo**;
  - os falsos positivos com o próprio browser a ler o seu perfil;
  - **não ler o conteúdo das credenciais**.
- **Aceitação:**
  - os testes de reutilização de PID passam;
  - a UI distingue "observado" de "bloqueado" (o Anti-Stealer não bloqueia).

## 7. Network Shield
- **Ficheiros:**
  - `packages/core/src/network-shield.ts`
  - `packages/service/src/network-shield-runtime.ts`
  - `packages/app/src/pages/NetworkShieldPage.tsx`
  - os resultados em `output/network-shield-perf/*.json`
- **O que muda:** deteta alterações à firewall, ao DNS e ao proxy. No Windows usa PowerShell e há medições de custo.
- **Riscos a verificar:**
  - o custo de CPU da recolha periódica (ver os JSON de medição);
  - um diff sem alterações não pode gerar alertas;
  - o "estado da firewall" não deve ser confundido com WFP.
- **Aceitação:**
  - só mostra, não altera configurações de rede;
  - o intervalo de recolha está documentado e é configurável.

## 8. Privacidade
- **Abrange:** as áreas 1, 6, 7 e 10.
- **Verificar:**
  - nenhum evento sai da máquina;
  - a cache existe só em memória;
  - a exportação JSON do Centro de Investigação é anonimizada (sem utilizador nem caminhos pessoais completos);
  - os logs não contêm caminhos completos de perfis;
  - os ficheiros em `output/` não contêm nomes de utilizador nem caminhos locais.
- **Aceitação:** grep a `output/` e às fixtures sem nomes de utilizador reais; os testes de exportação privada passam.

## 9. Autorização da API
- **Ficheiros:**
  - `packages/api/src/index.ts`, onde as rotas `/api/investigation/status` e o CORS passam a incluir PUT
  - `packages/api/src/investigation-store.ts`
  - `packages/api/test/investigation-status.test.js`
- **Riscos a verificar:**
  - um utilizador não pode ler nem alterar estados de outra conta;
  - campos desconhecidos devem ser rejeitados (já devolvem 400);
  - a retenção de 180 dias;
  - o CORS só deve aceitar as origens configuradas.
- **Aceitação:** testes de isolamento entre contas no PUT e no GET, e validação do corpo `{key, status, note}`.

## 10. Centro de Investigação
- **Ficheiros:**
  - `packages/shared-types/src/investigation.ts`
  - `packages/app/src/pages/InvestigationPage.tsx`
  - `packages/app/src/lib/investigationPresentation.ts`
  - os testes `investigation-ui` e `investigation`
- **O que muda:** junta evidências em incidentes, com filtros, cronologia, estados e exportação.
- **Riscos a verificar:**
  - os resultados inconclusivos devem continuar visíveis como inconclusivos;
  - o veredicto vem dos motores e nunca do MATRIX.
- **Aceitação:**
  - "inconclusivo" nunca é mostrado como "limpo";
  - a exportação anonimizada é verificada.

## 11. Empacotamento
- **Ficheiros:**
  - `scripts/package-windows.mjs`
  - `scripts/linux-lite/*`
  - `packages/desktop/electron-builder.linux-lite.yml`
  - `scripts/test/7h-packaging-manifest.test.mjs`
- **Verificar:**
  - o binário novo entra no manifesto com hash;
  - as permissões no pacote Arch;
  - nada é assinado com um hash em vez de uma assinatura.
- **Aceitação:** o teste do manifesto passa e o binário está listado no SBOM.

## 12. CI
- **Ficheiro:** `.github/workflows/ci.yml`.
- **O que muda:** o build do monitor, a validação ETW sintética e os testes dos monitores e da API de investigação.
- **Verificar:**
  - nenhum passo usa segredos;
  - a validação ETW corre só no runner Windows;
  - os limites mínimos não foram baixados para o CI passar.
- **Aceitação:** o CI fica verde sem `continue-on-error` nos passos novos.

---

## Fora do âmbito deste PR
- Prevenção antes da execução: o fanotify aqui é só notificação.
- Validação ETW na instalação real do mantenedor.
- MATRIX contextual, que está no PR #36 e depende deste.
