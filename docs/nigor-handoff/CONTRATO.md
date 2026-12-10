# Contrato de integração

Transporte: processos locais do utilizador. O cliente oficial fala com o serviço
pelo socket Unix autenticado; o Nigor **não** abre o socket, **não** lê a
credencial e **não** precisa de rede. Executar sem shell (execv), um pedido de cada vez.

## Comandos

| Comando | Saída | Consentimento |
|---|---|---|
| `cybersafe-nigor-status` | Estado JSON v1 | não |
| `cybersafe-nigor-status processes` | Processos JSON v1 (≤ 50) | não |
| `cybersafe-nigor-status scan --consent /caminho/absoluto` | `{"version":1,"accepted":true,"scanId":"…"}` | **sim** |
| `cybersafe-nigor-status scheduled-scan --consent quick\|full` | Pedido de análise agendada aceite e ID | **sim**, dado ao ativar o respetivo timer |
| `cybersafe-nigor-status inspect --consent /caminho/absoluto.exe` | Evidência local JSON v1 sobre uma cópia temporária | **sim** |
| `cybersafe-nigor-status cancel --consent ID` | `{"version":1,"success":true}` | **sim** |
| `cybersafe-linux-update check` | Estado de atualização (`schema` 1) | não |
| `cybersafe-linux-update install --consent` | Instala via `pkexec pacman -U` | **sim** + autorização polkit |
| `cybersafe-linux-diagnose` | Dependências (`schemaVersion` 1) | não |

Códigos de saída do cliente de estado: `0` sucesso · `1` serviço indisponível
ou operação falhou · `2` pedido recusado (ambiente/argumentos/credencial).
Destino não absoluto, symlink, ID inválido ou falta de `--consent` → recusado.

`inspect` tem códigos próprios. `0` corresponde a `no-indicator`, `1` a
`threat`, `2` a `suspicious` ou `inconclusive`, e `3` a erro operacional.
Exigir JSON v1 válido correspondente àquele pedido, mesmo com código zero.
Um resultado conclusivo inclui `sha256` e `size` da cópia analisada. Todos
devolvem `launchAuthorised: false`. A inspeção aceita EXE e MSI regulares
até 64 MiB. Não executa o ficheiro, não o envia a fornecedores externos e
não altera o original. O contrato serve para mostrar a evidência ao utilizador.
A inspeção verifica novamente a identidade e o SHA-256 da cópia antes de
devolver uma conclusão. Uma alteração da cópia produz o estado
`inconclusive` com o motivo `snapshot-unverified`. Uma alteração do original
produz `source-changed`. O pedido continua limitado a evidência sobre ficheiros.

O comando agendado respeita o GameMode da sessão Linux quando este já estiver
ativo. Aguarda até duas horas e volta a consultar o estado a cada 30 segundos.
Ao esgotar o prazo devolve `accepted: false`, `reason: "game-mode-deadline"` e
código 1. Em sessões sem GameMode, continua pelo fluxo de admissão normal.
O adiamento só se aplica antes de submeter o pedido agendado.

## Estado JSON v1

```json
{
  "version": 1,
  "serviceRunning": true,
  "protection": { "status": "safe|attention|critical|degraded|null", "enabled": true },
  "monitoring": { "mode": "post-write", "preventionConfirmed": false, "queueDepth": 0, "rootCount": 0 },
  "engines": { "clamav": "active|degraded|unavailable|error|null", "yara": "…", "hashDb": "…", "native": "…" },
  "engineReasons": { "clamav": "not-installed|no-definitions|exec-failed|starting|null", "yara": null, "hashDb": null, "native": null },
  "latestScan": { "id": "UUID|null", "status": "completed|cancelled|failed|null", "endedAt": "ISO|null",
                  "filesAnalyzed": 0, "filesFailed": 0, "filesInconclusive": 0, "threatsFound": 0 },
  "history": [ "… até 5 análises, mesmo formato …" ],
  "alerts": [ { "id": "evt-<milissegundos>-<sequência>|UUID|null", "scanId": "UUID|null", "type": "threat.detected|quarantine.added|quarantine.failed|process.blocked", "severity": "low|medium|high|critical|null", "timestamp": "ISO|null" } ],
  "alertsScope": "service-session",
  "metrics": { "cpuPercent": 0, "ramPercent": 0 }
}
```

Regras:
- `null` = sem leitura. Nunca tratar como seguro.
- `engineReasons` e `alertsScope` são aditivos: um pacote antigo não os envia (tratar como `null`).
- Causas adicionais de ClamAV incluem `definitions-unreadable`, `definitions-incomplete`,
  `definitions-age-unknown`, `definitions-stale`, `load-failed`, `timeout` e
  `termination-unconfirmed`. O consumidor deve tolerar causas futuras desconhecidas.
- `definitions.clamav` inclui `state`, `management`, `databaseVersion`, `publishedAt`,
  `lastSuccessAt`, `lastAttemptAt` e `nextCheckAt`, quando demonstrados. A publicação
  da base é distinta da última atualização bem-sucedida e a próxima data é a
  do ciclo CyberSafe, não a previsão de um timer externo. Sem timestamp válido, `null`.
- `recentScans.quick` e `.full` consultam as cinco análises devolvidas em `history`.
  `null` significa que não há uma entrada daquele tipo nessa janela. `quarantine.count`
  corresponde à contagem comunicada pelo serviço. `monitoring.mode` também admite
  `disabled` e `unknown`.
- Análise **limpa** só com `completed`, `filesFailed = 0`, `filesInconclusive = 0`,
  `threatsFound = 0`. Inconclusivo não é limpo.
- `accepted: true` significa pedido aceite, não análise concluída.
- `alerts` vem do registo de eventos em memória desde o arranque do serviço
  (`alertsScope: "service-session"`); `history` é persistente. Uma ameaça no
  histórico sem alerta (p. ex. após reinício do serviço) não é contradição.
- `monitoring` e os IDs são aditivos a partir de 0.2.4-3; ausentes em clientes
  anteriores significam desconhecido. IDs só quando o produtor os disponibiliza.
- Quatro motores `active` não comprovam proteção completa. `post-write` significa
  observação após gravação; `preventionConfirmed=false` não permite anunciar
  bloqueio antes da execução. `rootCount` conta raízes, não percentagem de cobertura.
- `quarantine.added` significa isolamento confirmado; `quarantine.failed` não
  autoriza mostrar ficheiro isolado. `process.blocked` não prova prevenção de acesso.
- `version` ≠ 1 → incompatível: mostrar «versão do CyberSafe incompatível», não adivinhar.

## Atualizações (`cybersafe-linux-update check`)

`state`: `not-configured` (pacote sem chave pública) · `no-release` (sem versões no canal) ·
`up-to-date` · `available` (com `available.version`, `size`, `notes`,
`signature: "ed25519-verified"`) · `downgrade-refused` · `invalid` · `error`.

## Frequência recomendada
Estado: 10 s com a janela/painel visível, 60 s em segundo plano; nunca dois
pedidos em simultâneo. Timeout: 8 s estado, 15 s ações. Atualizações: ao abrir e
no máximo a cada 6 h.

## systemd, ícone e lançamento
- Serviço: `cybersafe-linux.service` (unidade de **utilizador**, opcional).
- Abrir app: executar `/usr/bin/cybersafe-assistant-linux-lite` sem argumentos.
- Ícone: `cybersafe-assistant-linux-lite` (hicolor 256 px). Desktop: `cybersafe-assistant-linux-lite.desktop`.
