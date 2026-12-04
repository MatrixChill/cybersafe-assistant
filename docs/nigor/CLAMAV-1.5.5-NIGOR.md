# ClamAV corrigido no Nigor OS

Mensagem técnica para o Higor · 2026-12-04

## O problema

O CyberSafe para Linux só ativa o ClamAV quando a versão instalada está corrigida: 1.4.7 ou superior na série 1.4, ou 1.5.5 ou superior. O ClamAV 1.5.5 e o 1.4.7 saíram a 18 de novembro de 2026 e corrigem 10 vulnerabilidades que afetam as versões até à 1.5.4, inclusive. Uma delas, a CVE-2026-76417, permite esgotar a pilha do processo com um documento OLE2 aninhado.

O canal estável do Arch (`extra`) ainda distribui o `clamav 1.5.4-2`. Num Nigor OS atualizado, o CyberSafe apresenta por isso o ClamAV como **Degradado**, com o motivo `unsupported-version`. A cor e o texto correspondem à causa real. Não se trata de falha de carregamento nem de falta de memória.

A política está em `packages/core/src/clamav-version.ts`. Aceita automaticamente qualquer versão mais recente (1.5.6, 1.6.x, 2.x). Quando o Arch publicar a 1.5.5, não é preciso mudar o CyberSafe.

## Solução recomendada até o Arch publicar a 1.5.5

O repositório de empacotamento oficial do Arch já tem a receita `1.5.5-1`, de 2026-12-02. A forma mais limpa é compilar essa receita sem alterações:

```sh
git clone https://gitlab.archlinux.org/archlinux/packaging/packages/clamav.git
cd clamav
git log -1 --format='%h %s'          # upgpkg: 1.5.5-1
gpg --recv-keys 5BADCA2665EF59DCF8A23D8B707F0DB480836771   # chave Talos indicada em validpgpkeys
makepkg -s --nocheck               # a verificação da assinatura do tarball tem de dar "Passed"
sudo pacman -U clamav-1.5.5-1-x86_64.pkg.tar.zst
clamscan --version                  # ClamAV 1.5.5/...
sudo freshclam                      # bases atualizadas; sem isto o CyberSafe indica definitions-stale
```

Esta via tem quatro vantagens:

- usa o código-fonte oficial e confirma a assinatura PGP da Talos antes de compilar;
- usa as mesmas bibliotecas e opções do pacote Arch: `libclamav.so.12` do próprio pacote, a `libmspack` do sistema e as unidades systemd `clamav-daemon` e `clamav-freshclam`;
- a licença mantém-se (GPL-2.0-only, igual à do pacote Arch);
- quando o `extra` passar a ter a 1.5.5-1 ou uma versão superior, o `pacman -Syu` substitui o pacote local sem conflitos, porque o nome e a versão são os mesmos.

Para distribuir a vários computadores Nigor, o pacote pode ir para o repositório próprio do Nigor, assinado com a chave do repositório. Convém removê-lo assim que o Arch publicar a mesma versão.

## O que evitar

- **Ativar `extra-testing` no sistema.** Traz muito mais do que o ClamAV. Se for mesmo preciso, puxar apenas esse pacote e retirar o repositório a seguir.
- **Usar o RPM oficial `clamav-1.5.5.linux.x86_64.rpm` diretamente.** Instala em `/usr/local`, precisa de `libclammspack.so.0`, que o Arch não tem, e pode acabar ligado ao `libclamav` 1.5.4 do sistema. No laboratório não arrancou.
- **Baixar a exigência de versão para mostrar o motor como ativo.** O CyberSafe não o faz, e a interface diz claramente porque é que o ClamAV está degradado.

## Validação no laboratório (WSL `CyberSafeArchLab`, CyberSafe 0.2.5rc4-8)

- Compilação da receita oficial `1.5.5-1`: assinatura do tarball `Passed`. SHA-256 do pacote: `2b5a3278da36f1bf7ed37e74ae6abf6d930e491a2a14f7e051275f5004647f72`. O hash é desta compilação; outra máquina pode dar um hash diferente.
- Com o 1.5.4, o estado reportado foi `clamav: degraded`, com o motivo `unsupported-version`.
- Com o 1.5.5 e as bases de 13 de novembro, o motivo passou a ser `definitions-stale`. A versão foi aceite e a causa mudou.
- Depois da atualização das bases (daily 28201), com o ClamAV a funcionar de facto, estes foram os resultados (240 s por teto, sem swap e sem OOM):

  | Teto | ClamAV | Pico de memória | Memória aos 240 s |
  |---|---|---|---|
  | 1 GiB | Degradado, `memory-budget` (não carrega, de propósito) | 336 MiB | 306 MiB |
  | 1,5 GiB | Ativo, daily 28201 | 1279 MiB | 332 MiB |
  | 2 GiB | Ativo, daily 28201 | 1462 MiB | 478 MiB |
  | 4 GiB | Ativo, daily 28201 | 1280 MiB | 313 MiB |

  O pico corresponde ao carregamento das assinaturas. Com 1 GiB o CyberSafe não tenta carregar o ClamAV e não termina por falta de memória: YARA, HashDB e o motor nativo continuam ativos.
- Durante estes ensaios encontrei um defeito, corrigido no PR #13. Um adiamento por memória com 1 GiB bloqueava a atualização das assinaturas durante seis horas, mesmo nos arranques seguintes com mais memória.

Ainda não houve validação em hardware Nigor OS real.
