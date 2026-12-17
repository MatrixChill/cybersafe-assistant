# Download Shield · integração proposta para o NigorOS

| Versão | Percurso disponível |
|---|---|
| [NigorOS Preview 5](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-v0.2.6-rc.2-preview.5), pacote `0.2.6rc2-2` | Instalação manual. O serviço observa alterações após a escrita. O cliente `cybersafe-nigor-status inspect --consent` permite pedir inspeção explícita nos formatos documentados. A resposta descreve a cobertura observada e não autoriza execução. Ver [contrato do cliente](https://github.com/MatrixChill/cybersafe-assistant/blob/277322efe49e3b6aa61ef808f47ef41e46a3cdb9/docs/nigor-handoff/CONTRATO.md). |
| CyberSafe RC3 experimental | Revalidação adicional de ficheiros alterados em Downloads e nova estabilização quando a versão observada muda. Trabalho em validação, sem pacote público. |
| Integração futura NigorOS e CyberSafe | A via rápida precisa de um evento de conclusão no gestor de ficheiros e de uma capacidade correspondente no serviço CyberSafe. O contrato abaixo descreve a proposta. |

A observação normal usa uma janela de estabilização de três segundos. Uma pausa na transferência pode ultrapassar esse intervalo. Manter esse percurso até ambas as partes anunciarem a capacidade e a aceitação conjunta confirmar a identidade do objeto e a política de admissão.

## O que implementar no NigorOS

1. Acrescentar um evento de conclusão por ficheiro ao gestor de ficheiros, incluindo cópias de USB. Emiti-lo apenas depois de copiar com sucesso, fechar o destino e concluir uma eventual renomeação para o nome final. Retomar uma transferência mantém o item pendente até concluir. Erro, cancelamento e remoção do volume terminam a operação sem emitir sucesso.
2. Gerar um identificador opaco para a transferência e manter a mesma geração ao repetir a entrega do evento. Enviar somente a versão do contrato, o produtor identificado, o ID, a geração e a referência ao objeto final. Associar a referência a volume/dispositivo, identidade do ficheiro, tamanho e carimbos de alteração. Transportar números grandes em strings decimais. Um hash fornecido pelo produtor é opcional e exige verificação independente.
3. Criar uma preferência desativada por omissão, por conta e por raiz. Trabalhar através do cliente local CyberSafe. Confirmar a capacidade negociada antes de enviar o evento. O produtor recebe a autorização mínima para avisar sobre transferências concluídas nas raízes consentidas.
4. Apresentar o progresso da transferência no NigorOS e o progresso confirmado da inspeção através do estado entregue pelo CyberSafe. Associar resultados somente quando o ID e a identidade atual ainda correspondem. Evitar apresentar “seguro” sem um veredicto válido e cobertura suficiente.

## Contrato proposto v1

O nome provisório da operação é `download.completed`. O CyberSafe confirma a conta pelo canal local, verifica a autorização do produtor e valida o âmbito e a identidade. A credencial Unix da conta, por si só, é partilhada por vários processos. A via rápida exige prova da proveniência do produtor e do objeto final, por exemplo através de um broker nativo autorizado com passagem de descritor e verificação de credenciais do socket. O protocolo JSON atual não transporta descritores. Caminhos, IDs e declarações do cliente, isoladamente, são insuficientes para ativar a via rápida.

| Resposta | Tratamento |
|---|---|
| `accepted` | Inspeção admitida. O ID de correlação permite acompanhar o estado. |
| `duplicate` | Reutilizar o pedido já conhecido para a mesma versão do ficheiro. |
| `deferred` | Manter a observação e a janela de estabilização. |
| `refused` | Mostrar a limitação quando útil. A política do observador continua aplicável. |
| Contrato ausente ou ligação indisponível | Manter o percurso existente, de acordo com o consentimento e o âmbito. |

O CyberSafe gere a fila, a deduplicação, os orçamentos, as exclusões, os resultados e a recuperação. Uma mudança do conteúdo, da geração ou da identidade invalida a associação a um veredicto anterior. O cliente pode repetir uma entrega transitória com o mesmo ID e geração até à expiração. Uma resposta de admissão jamais autoriza execução. A inspeção explícita já disponível no cliente, quando suportada e consentida, mantém o seu contrato próprio.

### Proteção da informação

Partilhar somente a referência e a prova do ficheiro necessárias ao canal local. Não transmitir URLs de origem, conteúdo dos ficheiros ou dados de conta a serviços externos. Em evidências partilhadas, usar IDs opacos, corpus sintético e durações por fase. Os resultados podem indicar cobertura limitada, análise inconclusiva ou falha. Registar o motivo sem expor caminhos privados.

## Critérios de aceitação

- Medir separadamente observação, conclusão pelo produtor, estabilização residual, admissão, início dos motores, decisão e apresentação.
- Comparar o percurso existente com a via rápida usando os mesmos dados benignos, volumes, condições de fila e motores. Incluir uma transferência grande e uma rajada de ficheiros.
- Verificar cópia local e USB, destino temporário seguido de renomeação, pausa superior a três segundos, retoma, desconexão do volume, alteração após conclusão, evento duplicado, troca de identidade, ligações, exclusões, outra conta e recarga dos motores.
- Confirmar que um produtor não autorizado ou um cliente antigo mantém o percurso normal. Verificar que o evento recebido cedo ou atrasado fica sem efeito para a versão errada.
- Confirmar em NigorOS real e registar a compilação, a configuração e a cobertura observada. Manter a via rápida desativada até essa aceitação.

NigorOS é responsável pela operação de cópia, pelas preferências de integração e pela sua interface. CyberSafe é responsável pelo serviço local, políticas de inspeção, motores e veredicto. A integração descrita funciona no contexto pós-gravação.
