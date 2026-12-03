# CyberSafe Linux e Nigor OS · entrega técnica de 3 de dezembro de 2026

## Candidatas

- Nigor OS `cybersafe-assistant-nigor` 0.2.4-5, x86-64.
- Arch genérico `cybersafe-assistant-linux-lite` 0.2.4-8, x86-64.
- Fontes empacotadas no commit `cc0fda19078bb63af228aabcb238ace145b10b0f`.
  O `SOURCE-IDENTITY` de cada receita inclui o SHA-256 do arquivo de fontes.
  `SHA256SUMS`, `.PKGINFO` e `.BUILDINFO` acompanham os artefactos locais.
  Ambos contêm o motor nativo, as licenças de distribuição e 157 entradas de
  dependências no inventário de licenças. A marca de edição e o canal Nigor
  continuam específicos do respetivo pacote.

| Pacote | Bytes | SHA-256 |
| --- | ---: | --- |
| Nigor 0.2.4-5 | 112 205 857 | `f3e7d8df42eb8d8f014e8800de1ea30d9732e964282e48fc76973e4bdc45decc` |
| Arch 0.2.4-8 | 112 118 074 | `a499ca26bc45bf28463010e40488e3a06b701d80255ea383aa4703e54ba1354d` |

## Alterações entregues

1. **ClamAV.** O estado distingue base ausente, incompleta, ilegível,
   desatualizada ou com idade desconhecida, falha de carga, timeout e fim de
   processo por confirmar. A idade Linux é calculada a partir da época no
   cabeçalho `daily.cvd`/`daily.cld`. Se ambos coexistirem, usa a data mais antiga
   verificável. A leitura é apenas metadado. A prova de carga e as verificações
   do motor continuam a determinar o estado operacional. Uma base antiga pode
   analisar ficheiros com cobertura degradada. O JSON Nigor mostra versão e
   data dessa base separadas do histórico e do próximo ciclo de atualização.
   A primeira verificação sem data deixou de aparecer como uma data em 1970.
2. **Análises periódicas.** Os timers systemd de utilizador, desligados por
   predefinição, admitem análise rápida diária e completa semanal. O Scanner
   existente decide admissão e escreve o histórico. O lote ClamAV agendado
   tem até 32 ficheiros e regressa à fila global entre lotes, em prioridade de
   fundo. Há uma vaga ClamAV e uma análise Scanner ativa. Uma análise concorrente
   torna o pedido agendado recusado. O calendário seguinte continua válido.
   Durante a análise agendada, alertas e histórico não implicam movimentação ou
   quarentena automática. O pedido aceite pelo timer não prova conclusão.
   O cliente repete apenas pedidos explicitamente adiados pelo serviço durante
   o arranque, a prova ClamAV ou a atualização de definições. A espera tem um
   limite de 45 s e o diagnóstico distingue adiamento de admissão efetiva.
   Quando o GameMode da sessão já tem clientes ativos, o comando agendado
   aguarda até duas horas e consulta o contador a cada 30 s. Submete a análise
   quando o contador chega a zero. A leitura usa o D-Bus da sessão sem
   autoativação e tem limite de 2 s. Este comportamento só afeta pedidos
   agendados por admitir. [Contrato D-Bus do GameMode](https://github.com/FeralInteractive/gamemode/blob/master/daemon/gamemode-dbus.c).
3. **Inspeção local EXE/MSI.** `cybersafe-nigor-status inspect --consent` lê
   um ficheiro regular por descritor, limita a leitura a 64 MiB e analisa uma
   cópia privada. Associa o resultado ao tamanho e SHA-256 dos bytes copiados.
   A identidade da origem é reavaliada antes e depois. A inspeção tem prazo
   de 90 s nos motores, uma chamada admitida e devolve inconclusivo se falhar
   a associação do resultado. O percurso de inspeção não usa VirusTotal nem
   cria uma entrada de quarentena para uma cópia temporária.
4. **Descoberta de ficheiros.** Um arranque real mostrou quatro candidatos
   numa pasta de laboratório com três ficheiros alvo. O Scanner admitia a
   própria prova ClamAV enquanto o motor carregava. O teste dirigido reproduz
   a inclusão, e o filtro passou a usar exatamente o caminho registado pelo
   motor. Em Linux respeita maiúsculas e minúsculas. Um ficheiro do utilizador
   com nome semelhante continua elegível para análise.
5. **Serviço.** O encerramento normal tem mensagem própria. A mensagem de
   arranque já não inclui a pasta de trabalho. O estado JSON mantém a versão 1,
   com `monitoring.mode`, tipo no histórico, contagem de quarentena e causas
   estruturadas. [Contrato do cliente](CONTRATO.md).

## Validação, desempenho e limites

- O Arch em WSL foi usado para compilar, testar e executar os pacotes extraídos.
  O Nigor OS instalado no computador do Higor, Wine e USB físico ainda precisam
  de validação nativa. A edição Windows passou a regressão Desktop após compilar
  o launcher nativo. Uma falha do teste de integridade ClamAV foi reproduzida
  tanto na branch como no commit anterior `a8bbeb0`.
- Cada `makepkg check` passou 87 testes Node. O pacote Nigor passou mais um
  teste C++ do adaptador. As duas edições abriram uma janela X11 de 1200×820
  numa sessão Xvfb com perfil descartável. Nas regressões dirigidas do Arch,
  também passaram 63 testes de serviço e 33 de YARA e cobertura dos motores.
- Um temporizador systemd transitório disparou o comando empacotado 0,5 s após
  o arranque do serviço extraído do pacote Nigor 0.2.4-4. O ClamAV ficou ativo em
  5,49 s, o pedido foi aceite e a análise rápida terminou em 5,25 s com 3/3
  ficheiros e zero falhas ou inconclusivos. Falta a aceitação do calendário
  permanente e da sessão gráfica no Nigor OS.
- No pacote final 0.2.4-5, um fornecedor de teste numa sessão D-Bus descartável
  apresentou um cliente GameMode ativo e depois zero. O comando do pacote
  adiou o pedido 30 s, submeteu-o depois e analisou 3/3 ficheiros com zero
  falhas e inconclusivos. A prova usa um fornecedor D-Bus sintético.
- A inspeção do pacote encontrou zero indicadores no ficheiro benigno e
  devolveu `threat`, código 1 e o SHA-256 correto no teste EICAR descartável.
  O ficheiro de teste manteve o mesmo hash até ser limpo pelo ensaio. Estas
  provas cobrem a inspeção local, não a execução controlada de Wine.
- No laboratório, a base de sistema 28182 foi publicada em 13/11 e ficou
  degradada. Um ficheiro benigno recebeu veredicto em 5,842 s e o estado do
  motor continuou degradado. A cópia posterior de uma base antiga é coberta por
  um teste independente do relógio do ficheiro. A causa exata do estado inicial
  no Nigor OS do Higor continua por confirmar nessa máquina.
- O lote do caso de teste agendado executou 32 + 32 + 1 ficheiros. Trata-se de
  prova de propagação de prioridade ao ClamAV com motor simulado. A vantagem é
  permitir admissão de trabalho urgente entre lotes reais. Mais lotes com
  `clamscan` podem aumentar o tempo total pelas recargas da base.
- A Preview 1 já tinha medido, com os mesmos 40 benignos, 212,5 s para um
  processo por ficheiro e 19,5 s com lotes. Esse ensaio mediu cerca de 1 GB de
  pico por processo. O modo com `clamd` mantém a base residente. Os números
  históricos e a prova isolada clamonacc estão no [dossiê Preview 1](LINUX-NEXT-20261116.md).
- Neste laboratório, os mesmos dez benignos e a mesma base demoraram 5,973 s
  num lote frio e 65 ms com o `clamd` já residente, sem erros nem deteções.
  O pico RSS do daemon foi 1 000 288 KiB. As sondas iniciais demoraram 6,206 s
  e 5,882 s, respetivamente, medidas fora dos tempos de análise. O ensaio
  compara os dois perfis existentes e não mede uma aceleração causada por
  estas alterações de código.
- A instalação anterior do laboratório consultou o canal público Nigor e
  devolveu `up-to-date` em Experimental, com descarga automática desligada.
  Os testes de packaging verificam separação de edições, identidade do
  manifesto e integridade do pacote. A candidata local não entrou nesse canal.
- Num overlay descartável do Arch, a atualização de **Nigor 0.2.4-2 para
  0.2.4-5** passou pelo cliente, verificação Ed25519, descarga dos bytes reais,
  consentimento, helper privilegiado e `pacman -U`. O transporte usou fixtures
  locais e a chave Ed25519 foi criada em memória para o ensaio. A assinatura
  inválida e o pedido sem terminal foram recusados. O pacote instalado passou
  `pacman -Qkk` com **227 ficheiros e zero alterações**. O SQLite passou
  `integrity_check`. O hash do SQLite e dos metadados de quarentena permaneceu
  idêntico após atualizar e desinstalar. A prova de polkit gráfico e do feed
  público continua a exigir o Nigor OS e os artefactos disponíveis por HTTPS.
- A repetição no overlay usou o manifesto de distribuição assinado, com
  a chave pública original da instalação 0.2.4-2. O serviço instalado arrancou
  e respondeu ao cliente autenticado. O transporte continuou local e a
  confirmação de integridade e reversão foi repetida.
- O inventário npm da árvore apontou 9 dependências altas e 1 baixa, incluindo
  cadeias de Vite e Prisma. Os dez nomes assinalados não apareciam no inventário
  de módulos empacotados do Nigor analisado. Isso não elimina a necessidade de
  corrigir e verificar a cadeia de build e os módulos incorporados em bundles.
- Perfis económico e de desempenho existentes continuam opt-in. A suspensão
  de análises já em curso, a adaptação por pressão de CPU, GPU ou bateria e a
  validação de USB físico continuam pendentes.
- Os dois manifestos experimentais foram assinados localmente e verificados
  com a chave pública já incluída nos pacotes (SHA-256/SPKI
  `8fa85816e053c0085776cf0b526c56c2e2ab585ac9e7b8d1f1cb461d761cfd8f`).
  Os manifestos e os pacotes estão preparados para a etapa de publicação após
  a aceitação nativa. O ensaio A→B usou uma chave efémera separada no overlay.

## Instalação experimental e reversão

1. Validar `SHA256SUMS` e confirmar edição, arquitetura e pacote na `.PKGINFO`.
   Guardar uma cópia fria do perfil CyberSafe e o pacote anterior verificado,
   depois de fechar a interface e parar o serviço de utilizador.
2. Instalar somente no ambiente autorizado com `sudo pacman -U ./<pacote.pkg.tar.zst>`.
   Abrir a aplicação com a conta habitual e confirmar a sessão, o histórico, a
   saída de `cybersafe-nigor-status` e `cybersafe-linux-update check`.
3. Depois de o perfil criar a credencial, o utilizador pode optar por `systemctl
   --user enable --now cybersafe-scan-quick.timer` ou pelo `cybersafe-scan-full.timer`.
   Ver a próxima ocorrência com `systemctl --user list-timers 'cybersafe-scan-*'`
   e o resultado do pedido com `journalctl --user -u cybersafe-scan@quick.service`.
   Para provar conclusão, procurar o ID aceite em `history`.
4. Para reverter, usar `systemctl --user disable --now` nos timers ativados,
   encerrar o CyberSafe, reinstalar o pacote aprovado anterior e verificar o
   acesso ao perfil antes de considerar qualquer recuperação do backup.
   Conservar os dados de quarentena. Não restaurar amostras de teste detetadas.

## Diagnóstico no Nigor OS

```sh
cybersafe-nigor-status
cybersafe-linux-diagnose
systemctl --user status cybersafe-linux.service cybersafe-clamd.service
systemctl --user list-timers 'cybersafe-*'
systemctl list-unit-files 'clamav*'
```

Com `definitions.clamav.management = "managed"`, consultar o estado e o
diário da unidade de definições configurada pelo Nigor. Confirmar a versão e
data publicada da base depois de uma atualização bem-sucedida e observar a
recuperação do estado. Em modo económico, `cybersafe-clamd.service` inativo é
compatível com ClamAV ativo por `clamscan`. Com `timeout` ou
`termination-unconfirmed`, verificar primeiro o tempo da prova e o encerramento
do processo. Uma atualização de assinaturas não resolve uma vaga ainda retida.
Partilhar apenas o estado sanitizado e a versão. Excluir credenciais, caminhos
privados e o conteúdo de ficheiros de qualquer relatório externo.

## Limite da prevenção e responsabilidades

O serviço do CyberSafe é de utilizador e o watcher continua pós-gravação.
`preventionConfirmed` continua `false`. Uma futura integração privilegiada deve
usar um broker pequeno em zonas explícitas, independente do Electron, com
limite de fila, decisão por descritor, exclusão da própria identidade do scanner
e política de timeout distinta para zonas de risco e caminhos essenciais.
`FAN_OPEN_EXEC_PERM` permite estudar execuções nativas. Wine também abre PE/MSI
como dados, pelo que a cobertura desse evento não basta. `FAN_OPEN_PERM` ou
clamonacc dão outra superfície de teste, com custo e risco de bloqueio maiores.
Falco e audit fornecem observação. Bubblewrap e Landlock podem restringir acesso
a recursos, mas exigem uma política própria validada com o Nigor.
[fanotify](https://man7.org/linux/man-pages/man7/fanotify.7.html) ·
[On-Access ClamAV](https://docs.clamav.net/manual/OnAccess.html) ·
[Falco](https://falco.org/docs/) · [Bubblewrap](https://github.com/containers/bubblewrap).

Para o Higor, a integração imediata é chamar `inspect` através de `execv`,
apresentar o resultado e tratar erro, suspeita ou inconclusivo explicitamente.
O código zero valida a observação local daquela cópia. O launcher ainda tem de
garantir que Wine consome os mesmos bytes sob uma política que também considera
DLL, CAB, prefixo, permissões e dependências da instalação. O prefixo por app é
organização de estado, sem garantias de sandbox. O teste seguinte é executar
um EXE e um MSI benignos no Nigor e validar substituição, dependência ausente,
scanner indisponível e encerramento. O CyberSafe mantém o protocolo, os motores,
o serviço e a assinatura dos seus pacotes. O Nigor controla a UI de consentimento,
o launcher Wine e a configuração do sistema e do serviço de definições. Nenhum
ficheiro do repositório NigorOS foi importado ou alterado nesta entrega.

Fontes adicionais: [parser CVD](https://github.com/Cisco-Talos/clamav/blob/clamav-1.5.2/libclamav/cvd.c),
[temporizadores systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html),
[auditoria NigorOS](https://github.com/h1g0rl1m4/NigorOS/blob/00793484f1a375d41c3aa963d829a94583cc0ac1/docs/cybersafe/AUDITORIA-2026-12-02.md).

## Mensagem para o Higor

> Higor, preparei o pacote Nigor 0.2.4-5. A central já consegue explicar
> a degradação do ClamAV e distinguir a data da base da última atualização.
> Para testar, valida o SHA-256, instala no teu ambiente de ensaio e confirma
> o JSON, o serviço com a janela fechada e o estado do FreshClam. Os timers de
> análise rápida e completa são opt-in. Já podes ligar `inspect` à interface
> do `nigor-exe` para mostrar um diagnóstico de EXE/MSI. Essa resposta ainda
> não é autorização de execução. A validação de Wine, do consumo dos bytes
> verificados e da política de bloqueio fica para o teste no Nigor OS real.
