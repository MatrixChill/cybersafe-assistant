# Network Shield passivo

O Network Shield acompanha o estado da rede do computador e avisa quando esse estado muda: firewall, DNS, proxy e ligações. A configuração é só lida: não interceta o conteúdo das comunicações, não contacta outros equipamentos e não altera definições.

## Fontes

| Fonte | Windows | Linux |
|---|---|---|
| Firewall | Perfis (`Get-NetFirewallProfile`, consulta fixa `firewallProfiles`), pelo serviço | Gestores ativos no systemd (`systemctl is-active firewalld ufw nftables iptables`), sem root. Regras carregadas à mão, sem serviço, não são vistas. Sem nenhum gestor ativo, o estado fica indisponível; nunca é dado como "desligado". |
| DNS | `Get-DnsClientServerAddress` (consulta fixa `networkPosture`). Os marcadores `fec0:0:0:ffff::1-3` são ignorados. | `/etc/resolv.conf` |
| Proxy do sistema | WinHTTP (valor binário `WinHttpSettings`), pelo serviço | Variáveis de ambiente do serviço |
| Proxy da conta | WinINET (`HKCU\...\Internet Settings`), lido pela app na sessão do utilizador com `reg.exe query` | Não se aplica |
| Ligações | Contagem e, quando possível, o processo de cada ligação | Igual |

Nenhuma fonte depende da língua do sistema.

## Funcionamento

- **Intervalo entre leituras:** 60 s em Equilibrado, 180 s em Económico, 300 s em Ultra Lite. A primeira leitura serve só de referência.
- **Alterações:** firewall desligado ou ligado, DNS alterado, proxy ligado, alterado ou desligado. Quando um dos lados está indisponível, não se regista nenhuma alteração, para não inventar mudanças.
- **Correlação com o Anti-Stealer:** uma ligação de saída é associada a um processo já sinalizado só quando o PID, o nome do executável e a janela de tempo coincidem. A identidade do processo é `pid@start`, por isso um PID reutilizado não herda o alerta.
- **Histórico:**
  - guardado em `network-shield-history.json`, com permissões 0600 e escrita atómica;
  - até 500 entradas e 30 dias;
  - o mesmo evento é deduplicado dentro de uma hora.
- **IPC:** um único comando só de leitura, `networkshield.getState`. O renderer não tem privilégios. A app junta o proxy da conta ao estado que recebe do serviço.
- **Notificações:**
  - opções: só alertas de atenção, também os eventos "a acompanhar", ou nunca;
  - só notifica eventos novos depois da primeira leitura;
  - só funciona com a app aberta.

## Testes

- **Núcleo:** 11 testes, incluindo diferenças, correlação, histórico, cobertura e firewall do Linux.
- **Nativo Windows:** DNS e WinHTTP, com bytes sintéticos.
- **Serviço:** 6 testes do runtime, com primeira leitura, cobertura, histórico 0600, custo e perfis.
- **App:** 5 testes de apresentação e renderização.
- **Desktop:** 3 testes do proxy da conta, com saída sintética do `reg query`.

### Validação visual

Feita a 10/12 na app em execução, com uma conta de teste numa API isolada e estados fictícios:

- alertas;
- cobertura parcial;
- ecrã de 390 px sem overflow.

As capturas estão em `output/network-shield-ui/`. A validação corrigiu o breadcrumb, que aparecia vazio nesta página e na do Anti-Stealer.

## Desempenho medido

Medido a 10/12 no PC de desenvolvimento (Windows 11), com as mesmas consultas que o serviço usa e 8 recolhas seguidas:

| Medida | Valor |
|---|---|
| Duração de uma recolha (firewall + DNS + WinHTTP) | Mediana 1549 ms, mínimo 1536 ms, máximo 2810 ms |
| CPU do processo Node por recolha | Até 77 ms |
| Proxy da conta (`reg.exe`) | 30 ms |

- **Onde vai o tempo:** quase todo no arranque do PowerShell. A recolha corre em segundo plano e não bloqueia a interface.
- **Recolhas por cada 10 minutos:** 10 em Equilibrado, cerca de 3 em Económico e 2 em Ultra Lite.
- **Ainda não medido:** o CPU do próprio processo PowerShell e o consumo no Linux.

Ficheiro com os números: `output/network-shield-perf/collect-windows.json`.

## Limitações conhecidas

- Uma alteração que dure menos do que o intervalo entre leituras pode não ser vista.
- Uma mudança no proxy da conta aparece no estado, mas ainda não gera alerta nem fica no histórico.
- No Linux, o firewall só é visto através do systemd.
- O diagnóstico de DNS é passivo: mostra os servidores configurados, mas não faz consultas de teste.
- As notificações só aparecem com a app aberta.
