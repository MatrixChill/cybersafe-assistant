# Persistência e compatibilidade

O CyberSafe usa a mesma API local e o mesmo esquema de contas no Windows e nas edições desktop Linux. Cada instalação usa os diretórios de dados definidos pela plataforma. O Electron acede à API e ao serviço pelos contratos locais. A aplicação não precisa de abrir a base do serviço para apresentar a informação.

| Dados | Componente responsável | Onde ficam |
|---|---|---|
| Contas, revogação de tokens, consentimentos, resultados do Simulador, eventos recebidos pela API | API local | SQLite |
| Sessão lembrada e chave do VirusTotal | Processo principal Electron | Armazenamento cifrado do Electron com DPAPI ou carteira segura Linux. Sem carteira segura, guardar a chave não é disponibilizado e a sessão pode ser temporária. |
| Histórico de análises, estado da proteção, quarentena, configurações e agendamentos | Serviço e adaptadores da plataforma | Histórico persistente, configuração local e ficheiros/metadados da quarentena geridos pelo serviço |
| Assinaturas e regras | ClamAV, YARA e HashDB | Formatos dos motores. A saúde reporta a base efetivamente selecionada pelo motor. |
| Reputação externa | Processo principal Electron | Cache temporária em memória. A reputação não altera o veredicto local. |

## Resultado do Simulador

A API associa novos resultados à conta autenticada. O histórico apresenta apenas os resultados dessa conta e ordena primeiro pela conclusão mais recente. Registos antigos sem proprietário permanecem na base. Como a versão anterior não registava a conta, estes registos não são mostrados no histórico de nenhuma conta.

Os índices para esse histórico e para os eventos de segurança são aditivos e idempotentes. Uma base antiga é aberta sem cópia de tabelas ou alteração de registos. O campo de pontuação aceita apenas contagens inteiras, com total positivo e acertos entre zero e o total.

## Evolução e recuperação

- Para preparar uma atualização, fecha a aplicação normalmente e confirma que a API local e o serviço terminaram. Preserva a pasta de dados e a quarentena em conjunto, numa cópia fora da instalação. Enquanto a API estiver ativa, uma cópia consistente de SQLite exige a API de backup ou outro mecanismo SQLite equivalente. Copiar apenas o ficheiro principal de uma base aberta pode omitir o WAL.
- Antes de restaurar, preserva também o estado que falhou. Verifica o inventário e corre `PRAGMA quick_check` numa cópia isolada. Valida contas, histórico, configurações e a ligação entre metadados e ficheiros de quarentena antes de substituir dados.
- As alterações deste esquema foram exercitadas numa base descartável criada no formato anterior, com arranques repetidos, escritor concorrente e recuperação da cópia. Uma atualização instalada entre duas versões precisa de confirmação com os respetivos artefactos.
- Alterações futuras que convertam dados devem ter migração versionada e transacional, teste de integridade e reversão. Mantém as decisões de segurança historicamente relevantes no registo que documenta a decisão tomada.

[Backup SQLite](https://sqlite.org/backup.html) · [WAL](https://sqlite.org/wal.html) · [Verificações de integridade](https://sqlite.org/pragma.html#pragma_quick_check)
