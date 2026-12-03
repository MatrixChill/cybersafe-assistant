# Distribuições e canais oficiais

Repositório único: [MatrixChill/cybersafe-assistant](https://github.com/MatrixChill/cybersafe-assistant).
Estado confirmado em 03/12/2026. O prefixo da tag identifica a distribuição.

| Distribuição | Tags | Formato e requisitos | Canal |
|---|---|---|---|
| Windows | `vX.Y.Z`, mantendo as versões históricas | Setup x64, Windows 10/11 | Updater Windows e respetivo contrato de confiança, sem alterações nesta branch. |
| Linux / Arch | `linux-vX.Y.Z-arch-preview.N`; futuro stable `linux-vX.Y.Z` | `.pkg.tar.zst`, Arch x86_64/glibc, pacman, Node e dependências declaradas no PKGBUILD | `linux-update-channel`, `manifest-experimental.json` / `manifest-stable.json`, assinaturas destacadas `.sig`. |
| Nigor OS | `nigor-vX.Y.Z-preview.N` | Pacote próprio `cybersafe-assistant-nigor` para x86_64. Porta-chaves para sessões persistentes e componentes de integração Nigor. | `nigor-update-channel-v2`, identidade `nigor`, manifesto Ed25519 com assinatura destacada. |
| Linux Lite (.deb, .AppImage) | [Percurso experimental](linux-lite/README.md) | Builds Linux x86_64 separados da receita pacman. | Sem atualização assistida por pacman. |
| Android | Sem APK oficial no repositório | A origem de APKs divulgados por terceiros precisa de confirmação. | Sem canal oficial. |

## O que descarregar agora

- [Windows v0.2.4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.4).
- [Linux/Arch Preview 3](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/linux-v0.2.4-arch-preview.3)
  `cybersafe-assistant-linux-lite-0.2.4-3-x86_64.pkg.tar.zst`,
  `SHA256SUMS.txt`, `THIRD-PARTY-NOTICES-LINUX.tar.gz`, `SOURCE-IDENTITY` e guias.
- [Nigor Preview 2](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-v0.2.4-preview.2)
  inclui o pacote `cybersafe-assistant-nigor-0.2.4-5-x86_64.pkg.tar.zst`,
  o SHA-256, o manifesto assinado e a proveniência. A entrega e a reversão
  estão no [guia Nigor](nigor-handoff/LINUX-NEXT-20261203.md).
- Os antigos `.deb` e `.AppImage` pertencem ao percurso Linux Lite documentado
  em [Linux Lite](linux-lite/README.md). Não são pacotes Arch e não são alvos
  do atualizador pacman. Não há promessa de atualização automática para todas
  as distribuições Linux. Uma futura distribuição não Arch exige um adaptador
  de instalação e ensaios próprios, reutilizando o verificador comum.

A Preview 3 Arch é distribuída para [instalação manual](nigor-handoff/PREVIEW-3.md).
Os manifestos públicos ainda apontam para as revisões anteriores 0.2.4-2 de
[Arch](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/linux-update-channel)
e [Nigor](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-update-channel-v2).
Para conferir a tabela do README, executa `node scripts/check-readme-downloads.mjs --online`.

## Identidade e segurança

Cada pacote instala `update-channel.json` com a edição própria e a chave
pública Ed25519. O manifesto inclui pacote, edição, canal, arquitetura, versão,
pkgrel, URL, tamanho e SHA-256. Manifestos antigos deste mesmo canal sem `edition`
continuam compatíveis com a identidade partilhada; uma edição desconhecida é
recusada. O cliente não escolhe uma edição a partir do nome do desktop, da conta
ou de um manifesto remoto. Isso evita trocar o produto por uma versão Nigor
incompatível só porque a sessão mudou.

O verificador restringe os pacotes à rota oficial do repositório, separa tags
Stable/Preview e exige a identidade correspondente à edição instalada.
A assinatura Ed25519 é verificada antes de confiar nos metadados; download
retomável, tamanho e SHA-256 são verificados antes da instalação. Isto não
dispensa a política de assinaturas do pacman. Não se desativam verificações de
pacotes, não se instala uma chave privada no cliente e não se usa uma chave LAB.

Consulta, download e autorização de instalação **não exigem conta CyberSafe**.
Polkit/pacman podem exigir a autorização do sistema. O cliente local de proteção
usa uma credencial privada por utilizador, diferente de uma sessão de conta.

## Três responsabilidades distintas

1. **Aplicação:** `cybersafe-linux-update check`, `download` e instalação
   consentida do pacote CyberSafe. O mesmo comando é usado pelo Electron e
   pelo adaptador Nigor; não há outro updater no Security Center.
2. **Definições:** ClamAV/FreshClam, YARA e HashDB têm resultados e saúde
   separados. O novo serviço deteta `clamav-freshclam-once.timer` e serviços
   FreshClam conhecidos, delega o componente ClamAV ao sistema e não declara
   uma base atualizada só por ter encontrado o temporizador. Se a propriedade
   não puder ser determinada num sistema systemd, adia o escritor CyberSafe.
   A política de delegação não prova que dois caminhos de bases são iguais;
   a saúde do motor e a base realmente carregada continuam a ser verificadas.
3. **Sistema operativo:** kernels, drivers, bibliotecas e atualização global
   pertencem ao gestor do Arch/Nigor. CyberSafe não faz `pacman -Sy`, uma
   atualização parcial do sistema nem uma atualização global por iniciativa própria.

## Publicação seguinte — gates, não uma release já emitida

1. Consolidar o commit exato e CI; construir e instalar o pacote no laboratório
   Arch descartável; validar payload, dependências, licenças, arranque e dados.
2. Produzir `SOURCE-IDENTITY`, SHA256SUMS e avisos de terceiros; anotar limites
   reais e resultados. Um pacote Nigor diferente exige identidade e proveniência
   próprias; o mesmo pacote não deve ser carregado duas vezes só para mudar o nome.
3. Preparar a release Linux como **Draft / pré-release**, `make_latest=false`.
   Não promover a Preview experimental para Latest estável.
4. Após autorização de publicação, disponibilizar primeiro o pacote imutável,
   verificar o download HTTPS e o hash, e só depois publicar o manifesto
   Ed25519 correspondente no canal. Preservar cópias das versões anteriores.
5. O par manifesto/assinatura é atualizado com verificação pós-publicação.
   Durante uma troca não atómica entre os dois assets, uma combinação inválida
   deve falhar fechada e ser novamente consultada mais tarde, nunca aceite.
6. Confirmar que a release Windows Latest e o seu feed não foram alterados.
   Não publicar Stable Linux sem os respetivos ensaios e aprovação.

Não alterar canais instalados manualmente para forçar compatibilidade. Se uma
futura edição Nigor precisar de outro pacote, a migração tem de ser explícita,
consentida e testada; não é apenas uma alteração do URL.
