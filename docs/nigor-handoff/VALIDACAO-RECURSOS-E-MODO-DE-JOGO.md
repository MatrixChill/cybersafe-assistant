# Validação no Nigor OS: controlador de recursos, modo de jogo e otimização

Testado no laboratório Arch (WSL, CyberSafeArchLab). Ainda não foi testado num Nigor OS real. Estes passos são para o Higor correr numa máquina ou VM de teste, nunca no computador pessoal de ninguém.

## O que mudou

- O desktop envia ao serviço o nível de recursos (`normal`, `reduced`, `minimal`). As análises agendadas usam lotes de 32, 16 ou 8 ficheiros conforme o nível. A proteção em tempo real não muda.
- Modo de jogo automático: o desktop lê o `ClientCount` do Feral GameMode através do `busctl --user`. Só lê; nunca ativa o GameMode. Entra ao fim de 2 leituras com jogos ativos (cerca de 20 s) e sai ao fim de 3 leituras sem jogos.
- Com o modo de jogo ativo, a análise agendada não arranca. O `cybersafe-nigor-status scheduled-scan` responde `{"accepted":false,"reason":"game-mode"}` e o próximo disparo do temporizador volta a tentar.
- Arranque automático XDG: desligar uma entrada escreve uma cópia em `~/.config/autostart` com `Hidden=true` e `X-CyberSafe-Override=true`. Repor apaga essa cópia. As entradas de sistema e as protegidas (ClamAV, polkit, gnome-keyring, at-spi, xdg-user-dirs) nunca são tocadas.
- Energia: `powerprofilesctl`. Com bateria e perfil `performance`, a otimização automática (se estiver autorizada) muda para `balanced` e repõe o perfil anterior quando volta a corrente, mas só se ninguém o tiver mudado entretanto.

## Arranque com memória limitada

No laboratório Arch WSLg, o pacote Nigor `0.2.5rc2-8` foi iniciado com as mesmas definições ClamAV em quatro unidades de ensaio sem swap, com aceleração gráfica ativa. A 1 GiB o sistema terminou a aplicação por falta de memória após 11,9 s. Sem teto na unidade, o grupo atingiu 1,72 GiB e o `clamscan` chegou a cerca de 971 MiB de RSS no arranque. Com um teto de 1,5 GiB, a aplicação permaneceu ativa durante dois minutos e atingiu o limite durante o arranque. Com 2 GiB, permaneceu ativa durante cinco minutos, com um pico de 1,72 GiB. O limite mínimo para arranque e análise no Nigor OS em hardware real continua por validar.

A série prolongada confirmou que o Chromium podia mover o processo principal para um scope XDG separado. As medições acima aplicam-se à unidade do ensaio. A série RC3 usou um bus de sessão isolado e verificou a pertença do processo principal em cada amostra. Esta configuração deixa a validação do GameMode e da integração do ambiente gráfico em ensaios separados.

Na próxima build, o painel de recursos mostra o limite efetivo do processo quando este é inferior à memória física. Num ensaio num sistema com pouca memória, regista também o consumo do grupo durante o arranque, o estado dos motores e qualquer `oom-kill` no journal.

## Provas RC3 no laboratório

- No grupo completo da RC3, 1 GiB provocou OOM aos 26,61 s. Os tetos de 1,5, 2 e 4 GiB completaram cerca de 652 s de ensaio. Em cada um foram analisados três lotes de 24 ficheiros, sem falhas ou inconclusivos, com as bases `daily` 28201 carregadas e uma segunda aplicação com 96 MiB de carga. Os picos do grupo foram 1 536, 1 666 e 1 562 MiB. O cenário de 1,5 GiB atingiu o teto. Testar novamente em hardware Nigor para caracterizar o sistema operativo e as restantes aplicações.
- Com a RC3 Nigor instalada em WSLg, o renderer saiu após 600,5 s de arranque oculto e voltou ao reabrir por segunda invocação. A API e o serviço mantiveram os mesmos PIDs. A proteção estava ligada em estado Degradado. Sem renderer, o serviço concluiu a análise manual dos 24 ficheiros benignos e publicou três deteções EICAR em Downloads. A quarentena do perfil de ensaio separado foi validada com política explícita.
- Antes da libertação, o renderer tinha aproximadamente 163 MiB de RSS, 96 MiB de PSS e 76 MiB de memória exclusiva (USS). O consumo do grupo mediu 525 MiB antes e 462 MiB numa amostra depois, com os serviços em execução. As duas amostras representam cargas pontuais.
- Com a interface e um perfil novo, a unidade a 1 GiB terminou por OOM antes do primeiro pedido de análise. O `freshclam` usava cerca de 623 MiB USS na amostra anterior. Sem interface, o serviço terminou por OOM em 6,06 s com o mesmo teto e swap desativada, com cerca de 862 MiB USS no `clamscan`. Os perfis de recursos preservam as bases e os motores. O tamanho do lote agendado e o tempo de vida da interface variam separadamente.
- Com NetHack em WSLg, o GameMode registou um cliente. O pedido agendado permaneceu em espera enquanto esse cliente estava ativo e foi aceite após o intervalo de recuperação. Os efeitos em FPS e a integração com o ambiente gráfico Nigor continuam por medir.

## Passos

1. Confirma o SHA-256 do pacote e faz backup do perfil (`~/.config/cybersafe-assistant-linux-lite`), da quarentena e de `~/.config/autostart`.
2. Instala o `gamemode` do repositório do Nigor, se ainda não estiver instalado. Abre a aplicação, vai a Otimizar, Recursos, e confirma que o modo de jogo aparece inativo.
3. Corre `gamemoderun glxgears` (ou um jogo) durante 1 minuto. O painel deve passar a "ativo automaticamente" em cerca de 20 s e voltar a inativo uns 30 s depois de fechares o programa.
4. Com o modo de jogo ativo, corre `systemctl --user start cybersafe-scan@quick.service` e depois `journalctl --user -u cybersafe-scan@quick.service -n 20`. Deve aparecer a resposta `game-mode` e nenhuma análise iniciada.
5. Muda o perfil de otimização para Ultra Lite e corre uma análise agendada fora do modo de jogo. No journal do serviço, com `CYBERSAFE_DEBUG_SCAN=1`, aparece uma linha `PREFETCH_RESOLVE` por lote, e o valor `outcomes=` deve subir de 8 em 8 (no máximo).
6. Desliga e volta a ligar uma entrada de arranque que não seja de segurança. Confirma com `ls ~/.config/autostart` que a cópia aparece e depois desaparece.
7. Se houver `power-profiles-daemon` e bateria: autoriza "Energia com bateria", tira o carregador com o perfil `performance`, espera pelo evento e volta a ligar. O perfil deve ir para `balanced` e voltar a `performance`.

## O que enviar de volta

O resultado de cada passo (passou/falhou), as linhas do journal dos passos 4 e 5 e a versão do pacote. Não envies tokens nem ficheiros pessoais.

## Aceitação conjunta no Nigor OS

Higor reportou que o pacote experimental Nigor `0.2.4-8` arrancou o serviço automaticamente, validou a assinatura do canal experimental e detetou e isolou EICAR em Downloads em cerca de cinco segundos. O monitor reportou `post-write` com `preventionConfirmed: false`. Reportou também `clamscan` perto de um núcleo e de 1 GiB de RSS por processo. São resultados em Nigor OS real reportados pelo integrador. O ensaio de memória em WSLg tem medições próprias.

A edição publicada `0.2.4-8` usa Electron `33.4.11`. A RC3 Nigor interna instalada em WSLg confirmou Electron `45.6.1` no executável empacotado. Essa RC3 ainda usou ClamAV `1.5.4-2`. Para a próxima entrega, confirmar a versão de cada executável usado, incluindo o daemon quando configurado, antes de aceitar o estado do motor. Para a série ClamAV 1.5, a correção começa em `1.5.5`. Em 4 de dezembro de 2026, o Arch indicava `1.5.4-2` em `extra` e `1.5.5-1` em `extra-testing`, com dependências de teste. A receita atual usa `optdepends`, que não resolve nem impõe versões. Validar um canal de pacotes compatível e uma política que mostre a versão efetiva e o motivo de degradação. [Electron 45.6.1](https://releases.electronjs.org/release/v45.6.1) · [Aviso ClamAV](https://blog.clamav.net/2026/11/clamav-155-147-security-patch-release.html) · [Arch extra](https://archlinux.org/packages/extra/x86_64/clamav/) · [PKGBUILD(5)](https://man.archlinux.org/man/PKGBUILD.5).

| Ensaio | Procedimento | Aceitação |
|---|---|---|
| Versões e estados | Registar pacote Nigor, Electron, versão efetiva de ClamAV, modo do motor e versões da base em disco e carregada. Repetir com o motor indisponível num perfil isolado. | O estado e o motivo correspondem ao motor efetivamente usado. Uma base recente e um binário corrigido são campos distintos. |
| Prevenção antes da execução | Num ambiente descartável, usar um executável benigno que deixa um marcador ao começar. Exercitar permitir, recusar e indisponibilidade do motor. Repetir para o percurso Wine separadamente. | O marcador só existe quando a execução ocorre. O resultado distingue observação, inspeção e decisão antes da execução. `preventionConfirmed` só é confirmado no percurso e âmbito demonstrados. |
| Agrupamento da fila | Copiar o mesmo lote de ficheiros benignos para Downloads em duas rajadas. Repetir nos perfis Economia e Desempenho com as mesmas bases. | Registar eventos observados, veredictos terminais, p50/p95 até ao resultado, processos ClamAV simultâneos, CPU e pico RSS. Confirmar cancelamento e contabilizar falhas e inconclusivos. |
| Quarentena e restauro USB | Usar um USB descartável montado e ficheiros benignos, com a política de ensaio explícita. Retirar o suporte antes de um pedido, voltar a ligar e testar também um conflito com o destino. | Confrontar SHA-256, eventos, metadados e destino. Suporte ausente ou conflito produz motivo verificável e preserva a entrada de quarentena. |
| Atualização e reinício | Usar duas versões experimentais verificadas. Registar assinatura, hash, consentimento e versão antes e depois do reinício, com dados de teste conhecidos. | O serviço volta sozinho e os dados de teste ficam disponíveis. O estado indica a versão efetivamente instalada. Uma falha deixa causa verificável e preserva a versão ou o mecanismo de recuperação. |

O CyberSafe publica resultados e razões estruturadas e mantém os motores, o serviço, a quarentena e a assinatura dos pacotes. O Nigor apresenta esses estados e encaminha os pedidos aprovados pelo utilizador. Os dois lados registam versão, duração e resultado por ensaio, com dados de laboratório e sem caminhos pessoais.
