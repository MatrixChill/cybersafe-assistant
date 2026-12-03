# Validação da base ClamAV no Nigor OS

Na Preview 2, o updater já delegava no sistema. O scanner descobria primeiro
a base privada e vencia o primeiro diretório com assinaturas. O cartão de
definições combinava a saúde desse motor com a data da última atualização
privada. O erro pode aparecer mesmo depois de o motor passar a analisar com a
base do sistema.

Esta revisão usa a decisão de gestão partilhada pelo updater e pelo scanner.
Quando a gestão é do sistema, é selecionado o diretório de FreshClam indicado
pelo `clamconf -n` ou o diretório padrão. A ausência, corrupção ou falta de
permissões nessa base fica visível sem ativar silenciosamente a base privada.
A base de recuperação do pacote mantém o percurso de primeiro arranque
em instalações que não estão em gestão do sistema. [Configuração ClamAV](https://docs.clamav.net/manual/Usage/Configuration.html).

## Passos para o ensaio nativo

1. Confirma o SHA-256 da candidata e guarda um backup frio do perfil, da
   quarentena, da base privada e do pacote instalado. Preserva a base privada
   antiga na localização original para testar a compatibilidade.
2. No ambiente isolado, verifica quem gere as assinaturas com
   `systemctl list-timers --all 'clamav*'` e
   `systemctl status clamav-freshclam.service`. Usa a unidade de FreshClam
   que o Nigor realmente provisiona. Confirma o diretório com `clamconf -n`
   e a publicação e versão com `sigtool --info /var/lib/clamav/daily.cvd`
   (ou `daily.cld`, no diretório indicado pela configuração).
3. Atualiza manualmente com pacman, sob a política de confiança autorizada.
   Reinicia apenas `cybersafe-linux.service` na sessão do utilizador e recolhe
   `cybersafe-nigor-status` e
   `journalctl --user -u cybersafe-linux.service --since today`.
   A nova edição deve escolher a base do sistema. Compara o JSON com
   **Configurações → Proteção → Assinaturas ClamAV** e com **Otimizar**.
   Verifica que a publicação da base e a última carga não são apresentadas
   como tentativas de atualização.
4. Verifica a troca com a interface fechada. Usa uma atualização normal
   das assinaturas do sistema ou prepara a troca numa instalação descartável.
   Recolhe o JSON antes e depois. A sondagem passiva corre em intervalos
   de um minuto após o arranque. A versão no disco pode avançar primeiro e
   a versão residente aguardar a verificação do próprio daemon.
5. Se o `clamd` for utilizado, compara a versão residente indicada pelo
   CyberSafe com o socket autorizado. Uma versão diferente deve impedir o
   uso do daemon para essa análise. A carga com `clamscan` usa o mesmo
   diretório selecionado. O CyberSafe não reinicia nem envia `RELOAD` a
   daemons de sistema. [Protocolo VERSION, RELOAD e SELFCHECK](https://docs.clamav.net/manual/Usage/ClamdProtocol.html).
6. Analisa primeiro um ficheiro benigno. Faz a validação de EICAR e quarentena
   somente no laboratório autorizado. Regista o motor, a versão da base,
   o veredicto, alerta e histórico obtidos. Conserva as proteções do sistema.
7. Fecha e reabre o CyberSafe, reinicia o serviço e depois o laboratório.
   Verifica a persistência do estado. Num ensaio isolado adicional, usa uma
   base de sistema inacessível e confirma a degradação sem troca privada.

## Reversão

Fecha a aplicação e para o serviço e os timers do CyberSafe no perfil de
ensaio. Reinstala o pacote anterior verificado da mesma edição com pacman.
Verifica o perfil, SQLite e quarentena antes de recorrer ao backup frio.
Mantém os ficheiros do sistema de assinaturas sob controlo da distribuição.

Se uma unidade do Nigor utilizar argumentos específicos para carregar um
ficheiro de configuração que o `clamconf -n` não reporta, anota a unidade,
configuração e diretório efetivos. Oculta caminhos pessoais, segredos e
dados de outras aplicações ao partilhar os diagnósticos.
