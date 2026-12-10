# Network Shield passivo

O Network Shield acompanha o estado da rede do computador e avisa quando esse estado muda: firewall, DNS, proxy e ligações. A configuração é só lida: não interceta o conteúdo das comunicações, não contacta outros equipamentos e não altera definições.

## Fontes

| Fonte | Windows | Linux |
|---|---|---|
| Firewall | Perfis efetivos (`Get-NetFirewallProfile`), pelo serviço | Só o estado dos serviços no systemd (`systemctl is-active firewalld ufw nftables iptables`). O serviço corre sem root e, como confirmado no laboratório, sem root o sistema recusa mostrar as regras (`nft`, `iptables`, `/proc/net/ip_tables_names`). Por isso a app diz "Serviço ativo; regras não verificadas sem privilégios". Sem nenhum serviço ativo, o estado fica indisponível; nunca é dado como "desligado". |
| DNS | `Get-DnsClientServerAddress`. Os marcadores `fec0:0:0:ffff::1-3` são ignorados. | `/etc/resolv.conf` |
| Proxy do sistema | WinHTTP (valor binário `WinHttpSettings`), pelo serviço. Firewall, DNS e WinHTTP vêm de uma só consulta fixa, `networkShieldSnapshot`. | Variáveis de ambiente do serviço |
| Proxy da conta | WinINET (`HKCU\...\Internet Settings`), lido pela app na sessão do utilizador com `reg.exe query` | Não se aplica |
| Ligações | Contagem e, quando possível, o processo de cada ligação | Igual |

Nenhuma fonte depende da língua do sistema.

## Funcionamento

- **Intervalo entre leituras:** 60 s em Equilibrado, 180 s em Económico, 300 s em Ultra Lite. A primeira leitura serve só de referência.
- **Alterações:** firewall desligado ou ligado, DNS alterado, proxy do sistema ou da conta ligado, alterado ou desligado. As mudanças do proxy da conta são detetadas pela app e ficam num histórico em memória (50 entradas), não no ficheiro do serviço. Quando um dos lados está indisponível, não se regista nenhuma alteração, para não inventar mudanças.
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
- **Serviço:** 7 testes do runtime, com primeira leitura, cobertura, histórico 0600, custo, perfis e firewall do Linux.
- **App:** 5 testes de apresentação e renderização.
- **Desktop:** 5 testes do proxy da conta, com saída sintética do `reg query` e as mudanças ativar, mudar e desativar.

### Validação visual

Feita a 10/12 na app em execução, com uma conta de teste numa API isolada e estados fictícios:

- alertas;
- cobertura parcial;
- ecrã de 390 px sem overflow.

As capturas estão em `output/network-shield-ui/`. A validação corrigiu o breadcrumb, que aparecia vazio nesta página e na do Anti-Stealer.

## Desempenho medido

### Windows

Medido a 10/12 no PC de desenvolvimento (Windows 11).

| Medida | Antes (2 consultas) | Depois (1 consulta) |
|---|---|---|
| CPU dos processos `powershell.exe` por recolha (mediana de 6) | 4031 ms | 2328 ms (-42%) |
| Duração de uma recolha | cerca de 1,5 a 2,6 s | cerca de 1,7 s |
| CPU do processo Node por recolha | até 77 ms | até 77 ms |
| Proxy da conta (`reg.exe`) | 30 ms | 30 ms |

- **Onde vai o custo:** quase todo no arranque do PowerShell e no carregamento dos módulos de rede. Juntar as consultas evita um arranque por recolha.
- **Em média:** em Equilibrado (uma recolha por minuto) são cerca de 2,3 s de CPU por minuto, perto de 4% de um núcleo. Em Ultra Lite (5 em 5 minutos), menos de 1%.
- **Ainda não medido:** o pico de memória do PowerShell (o valor não fica disponível depois de o processo terminar).
- **Alternativa por estudar:** ler o DNS e o firewall por APIs nativas (`GetAdaptersAddresses`, COM `INetFwPolicy2`) através do motor C++, o que eliminaria o arranque do PowerShell.

### Linux

Laboratório Arch Linux em WSL2, com systemd como PID 1, 30 recolhas: cerca de 5 ms por recolha e cerca de 2 ms de CPU nos processos filhos. Não usa PowerShell; não inclui o Node do serviço e não foi medido em hardware Linux real.

Ficheiros: `output/network-shield-perf/collect-windows.json`, `powershell-cost-windows.json` e `collect-linux.json`.

## Limitações conhecidas

- Uma alteração que dure menos do que o intervalo entre leituras pode não ser vista.
- As mudanças do proxy da conta só são vistas enquanto a app pede o estado (página aberta).
- No Linux, o firewall só é visto através do systemd: um serviço ativo não prova que as regras estão carregadas, e regras carregadas à mão sem serviço não são vistas.
- O diagnóstico de DNS é passivo: mostra os servidores configurados, mas não faz consultas de teste.
- As notificações só aparecem com a app aberta.
