# Reputação externa com VirusTotal

Em **Configurações → Integrações externas**, abre as condições do fornecedor e
introduz uma chave da tua própria conta. Escolhe o limite local e confirma a
ativação. Podes substituir a chave, desativar a integração mantendo a chave
guardada ou removê-la. A integração começa desativada.

Uma consulta a pedido partilha o SHA-256 e a chave da tua conta com a API v3 do
VirusTotal através de HTTPS. O teste de ligação usa o hash público do ficheiro
vazio. O CyberSafe mantém o resultado externo junto da análise sem alterar o
veredicto local ou as decisões de quarentena. Uma resposta 404 indica reputação
desconhecida. Um relatório antigo é datado e pode não refletir o estado atual.
[Consulta oficial por hash](https://docs.virustotal.com/reference/file-info) ·
[Campos do relatório](https://docs.virustotal.com/reference/files).

A API pública documenta **4 pedidos por minuto e 500 por dia**. As condições
restringem o uso comercial e em fluxos empresariais. Para planos contratados,
consulta a quota da conta junto do fornecedor. O CyberSafe aplica um limite
local até 4 por minuto e 500 numa janela de 24 horas enquanto este processo
estiver aberto. O fornecedor aplica a quota real, inclusive pedidos de outras
aplicações e sessões. Respostas 429 suspendem novas consultas. Resultados
válidos usam cache em memória durante uma hora, e pedidos simultâneos para o
mesmo hash partilham a consulta.
[Condições, limites e planos](https://docs.virustotal.com/reference/public-vs-premium-api).

O processo principal Electron usa DPAPI no Windows e um backend de carteira
segura no Linux. No Nigor, o responsável pelo ambiente gráfico deve disponibilizar
D-Bus de sessão e Secret Service compatível e desbloqueado. A integração fica
indisponível para guardar chaves se o Electron usar `basic_text`. O pedido sai do
processo principal, no destino oficial, com redirecionamentos bloqueados. O
renderer recebe apenas os estados e o resumo agregado do relatório.

O serviço de proteção continua a usar ClamAV, YARA, HashDB e o motor C++
localmente. Nesta revisão, `VIRUSTOTAL_API_KEY` deixa de ativar consultas no
serviço. A integração foi testada com respostas simuladas e armazenamento
temporário. A validação com chave real e carteira real exige um ensaio opt-in
no dispositivo de destino. As releases públicas anteriores conservam o
comportamento da revisão com que foram empacotadas.
