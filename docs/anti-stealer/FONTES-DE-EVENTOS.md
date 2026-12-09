# Anti-Stealer: fontes de eventos do sistema

Avaliação feita a 9 de dezembro de 2026. Separa o que foi testado do que é só leitura de documentação.

## Windows: ETW

Componente: `packages/native-engine/src/access_monitor_windows.cpp` (`cybersafe-access-monitor.exe`).

- Fornecedor `Microsoft-Windows-Kernel-File`, palavra-chave `CREATE` (0x80), evento 12. Recebe o nome do ficheiro e o PID. Não lê conteúdo.
- Filtra no próprio processo por fragmentos de caminho (por exemplo `\.ssh\`, `\Login Data`), para o serviço só receber o que interessa.
- Limite de memória da sessão: 32 buffers de 64 KB (cerca de 2 MB). Os eventos perdidos (`EventsLost`, `RealTimeBuffersLost`) saem numa linha `stats` a cada 5 s. O serviço deve passá-los a `assessStealerActivity(..., { lostEvents })`, que marca a cobertura como parcial.

Testado:
- Compila com MSVC 18 (`/W4 /MT`), sem avisos.
- Sem privilégios de administrador, `StartTrace` funciona, mas `EnableTraceEx2` devolve 5 (acesso negado). O monitor termina com `{"type":"unavailable","reason":"access-denied"}` e o serviço deve mostrar a cobertura como indisponível, sem fingir que está ativa.

Por testar:
- A captura real de eventos. Exige uma sessão elevada ou o serviço a correr como LocalSystem, o que não está disponível nesta máquina sem pedir elevação.

Limites conhecidos:
- O ETW é observação depois de o sistema decidir o acesso. Não bloqueia nada e não é proteção antes da execução.
- Não distingue leitura de escrita no evento Create. A leitura efetiva precisaria do evento Read (muito mais volume).
- Um processo com privilégios de kernel ou que pare a sessão ETW consegue cegar o monitor. A paragem inesperada da sessão tem de aparecer como perda de cobertura.
- O nome do executável vem de `QueryFullProcessImageNameW`. Se o processo já terminou, fica vazio.

## Linux: fanotify

Componente: `packages/native-engine/src/access_monitor_linux.cpp`.

- `fanotify_init(FAN_CLASS_NOTIF)`: só notificação, sem eventos de permissão. Marca apenas os diretórios passados como argumento (`FAN_OPEN | FAN_EVENT_ON_CHILD`), não o sistema de ficheiros inteiro.
- O descritor de cada evento serve só para obter o caminho por `/proc/self/fd` e é fechado logo a seguir. Não lê conteúdo.
- `FAN_Q_OVERFLOW` conta como evento perdido e sai na linha `stats`.

Testado no laboratório Arch (WSL, `CyberSafeArchLab`) com um `~/.ssh` falso e uma chave sintética:
- `cat`, `cp` e `head` sobre os ficheiros sintéticos geraram 3 eventos com PID e caminho certos, e 0 perdidos.
- Sem `CAP_SYS_ADMIN` (utilizador `nobody`) termina com `{"type":"unavailable","reason":"missing-cap-sys-admin"}`.
- Segunda ronda (com hora de arranque do processo): 200 leitores `cat` simultâneos e de curta duração, mais 2 acessos isolados. Chegaram 202 de 202 eventos, 0 perdidos. Hora de arranque obtida em 199 de 202; caminho do executável só em 64 de 202, porque os processos curtos terminam antes de o `/proc` ser lido. Memória residente do monitor em repouso: 3,9 MB.

Limites conhecidos:
- Exige `CAP_SYS_ADMIN`. Num utilizador normal só sobra o inotify, que não dá o PID e por isso não serve para atribuir acessos a processos.
- Para processos muito curtos, `/proc/<pid>/exe` pode já ter desaparecido (no teste, `cat` e `head` ficaram com `exe` vazio). O serviço deve tratar o executável vazio como identidade desconhecida e nunca como inofensivo.
- `FAN_EVENT_ON_CHILD` não desce a subdiretórios. Os perfis de browser têm de ser marcados diretório a diretório.
- Alternativas avaliadas no papel: o eBPF (LSM ou kprobes) dá mais contexto, mas exige kernel recente, BTF e privilégios; o auditd é invasivo e global; o inotify não tem PID.

## Integração no serviço

- `packages/core/src/access-monitor.ts`: supervisor com ciclo de vida, reinícios com espera crescente (desiste ao fim de 5), estado `unavailable` sem ciclo de reinícios quando faltam permissões, fila limitada (2000) que descarta os mais antigos e marca a cobertura como parcial, eliminação de duplicados (1 s), perdas cumulativas somadas só pelo delta, e identidade do processo por PID + hora de arranque.
- Só ficam eventos de armazenamentos de credenciais conhecidos (minimização). O histórico guarda achados, não eventos, com retenção de 30 dias e 500 entradas, ficheiro com permissões 0600 e exportação anonimizada.
- `packages/service/src/anti-stealer-runtime.ts`: corre dentro do serviço principal. O renderer só lê por IPC (`antistealer.getState`, `antistealer.export`), sem privilégios.
- Perfis: o monitor fica ligado em todos, incluindo o Ultra Lite; o perfil só muda o intervalo de avaliação (5 s, 15 s ou 30 s). Desligar é uma opção explícita e aparece como `disabled`.
- Pendente: incluir o binário no empacotamento (`extraResources`) e nos scripts de release. Até lá, uma instalação sem o binário mostra `unsupported` com a explicação.

## Rede e processos

- Ligações por processo: já existem por amostragem de 10 em 10 s (`snapshotConnections`). Isto apanha ligações longas, mas pode perder envios curtos. Fica registado como limite.
- Arranque de processos: `EtwConsumer` em `packages/native-windows` é ainda um esqueleto sem sessão ETW real.

## Regras aplicadas na avaliação

- Assinatura digital válida não reduz a pontuação.
- Sem exceções absolutas: o dono habitual de um armazenamento não pontua por o usar, mas pontua se o copiar para fora ou o enviar.
- Estados distintos: `observed` (eventos), `inferred` (comportamento interpretado) e `confirmed` (outro motor com evidência forte sobre o mesmo executável).
- Só fixtures sintéticas. Nenhum ficheiro real de credenciais foi lido.

## Medições de 2026-12-09 (laboratório Arch em WSL, dados sintéticos)

Identificação do processo no Linux, com a cache de `FAN_OPEN_EXEC` (até 4096 entradas, chave PID + hora de início):

| Ensaio | Eventos | Atribuição direta | Atribuição pela cache | Sem processo | Atribuições erradas |
|---|---|---|---|---|---|
| 200 leitores curtos | 201/201 | 66 | 125 | 10 | 0 |
| 1000 leitores curtos | 1001/1001 | 384 | 604 | 13 | 0 |

Os casos sem processo são exatamente os eventos que chegaram sem hora de início. Ficam como desconhecidos e a página mostra quantos são; nunca se usa só o PID.

Custo do monitor nativo:

| Carga | Duração | CPU | RSS | Eventos perdidos |
|---|---|---|---|---|
| repouso | 60 s | 10 ms | 3,9 MB | 0 |
| 50 execs/s | 60 s | 170 ms | 4,2 MB | 0 |
| 200 execs/s | 30 s | 290 ms | 4,3 MB | 0 |

A 200 execs/s a cache chega ao limite de 4096 entradas e passa a descartar as mais antigas. A memória fica estável.

Serviço (simulação de 10 min): no Ultra Lite gasta 15 ms de CPU em repouso e 125 ms a 50 eventos/s. A latência p95 fica em 5 ms ou menos. Acima de cerca de 66 eventos/s a fila do Ultra Lite descarta eventos e a cobertura passa a "parcial". Por isso, o Ultra Lite só tem impacto baixo dentro desse ritmo.

## O que continua por validar

- Captura ETW real no Windows: o `scripts/anti-stealer/validate-etw.ps1` tem de ser executado numa consola de administrador, com o Defender ativo. Ainda não foi executado: este PC (Windows 11 Home) não tem Sandbox nem Hyper-V para um ambiente isolado.
- O impacto durante jogos reais não foi medido; só o modo jogo simulado.

## Ultra Lite sob carga (alteração de 2026-12-09)

Antes, a fila do Ultra Lite (2000 eventos, avaliação a cada 30 s) começava a descartar eventos a partir de cerca de 66 eventos/s. Foram feitas duas alterações:

- Quando a fila passa de metade, uma leitura do mesmo ficheiro pelo mesmo processo (PID + início) que já esteja na fila conta como duplicado e não entra. A avaliação pontua por categoria e por processo, por isso estas repetições não mudam o resultado. O contador de duplicados continua visível.
- Quando a fila chega a metade, o serviço avalia logo, no máximo uma vez por segundo, sem esperar pelos 30 s.

A fila continua limitada a 2000 eventos. Se mesmo assim encher, os eventos descartados contam como perdidos e a cobertura passa a parcial, como antes.

Benchmark simulado (10 min, `scripts/anti-stealer/bench-runtime.mjs`, Node no Windows):

| Perfil | Carga | CPU / 10 min | Latência p95 por avaliação | Descartados |
|---|---|---|---|---|
| Ultra Lite | 50/s, 20 processos | 110 ms | 3,7 ms | 0 |
| Ultra Lite | 200/s, 20 processos | 374 ms | 4,1 ms | 0 |
| Ultra Lite | 200/s, todos os processos diferentes | 2063 ms | 37 ms | 0 |
| Equilibrado | 200/s, todos os processos diferentes | 4266 ms | 37 ms | 0 |

O último cenário é o pior caso: cada evento vem de um processo novo, por isso não há repetições para juntar. Custa cerca de 0,35 % de um núcleo no Ultra Lite. São números de simulação, não de utilização real; o histórico nesse cenário chegou a 146 KB.
