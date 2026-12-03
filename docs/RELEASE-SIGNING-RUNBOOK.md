# Assinatura Ed25519 de releases — runbook

A edição Windows v0.2.4 pública já usa o manifesto Ed25519 assinado e o feed Stable. O cliente tem `enabled: true` para descoberta e verificação e `assistedInstallationEnabled: false`. A instalação assistida depende de Authenticode e de validação específica. O fingerprint SHA-256/SPKI aprovado é `3982C36398918D077A417DDA02E6E7FF6C1F70622684DA4FB43673652E4C8FB6`. A chave pública está em `packages/desktop/src/updater/release-trust.json`.

O responsável pode assinar offline. A chave privada fica fora do repositório, e a autorização de freeze de fontes não autoriza a assinatura nem a publicação. O feed Stable não aceita pré-releases.

## O que já está implementado

- `scripts/release-signing.mjs` — assina/verifica os bytes canónicos de
  `packages/desktop/src/updater/manifest.ts`; recusa chave privada dentro do
  repositório (incluindo symlink) e nunca imprime material da chave.
- `packages/desktop/test/release-signing-compat.test.mjs` — prova que o
  assinador e o updater canonicalizam os mesmos bytes.
- `.github/workflows/release-sign.yml` — manual, environment `release-signing`,
  exige `RELEASE_ED25519_PRIVATE_KEY`, `RELEASE_ED25519_PUBLIC_KEY` e
  `RELEASE_ED25519_FINGERPRINT`. O `manifest_path` chega por `env`, nunca é
  interpolado no corpo do `run`; `--sign-manifest` confina-o ao repositório por
  realpath e exige ficheiro regular. Produz `update-manifest.signed.json` com o
  bloco `signature` que o updater lê (não um `.sig` destacado sem instrução de
  montagem) e verifica-o antes de exportar. Não publica, não cria Release e não
  executa instaladores.
- `.github/workflows/ci.yml` — build:all e testes; sem segredos. **Não é um
  build Windows+payload completo**: não builda o native-engine, não provisiona
  ClamAV/YARA, não gera NSIS nem mede o payload. Esses gates são locais/Windows
  com o freeze aprovado.

## Geração para uma futura rotação aprovada

Somente para uma rotação aprovada, executar num diretório fora do repo e com o mínimo de
permissões. Não colar a chave privada em chats, issues, logs ou variáveis
persistentes.

```bash
mkdir -p "$HOME/.cybersafe-release-keys"
umask 077
openssl genpkey -algorithm ED25519 -out "$HOME/.cybersafe-release-keys/cybersafe-release-private.pem"
openssl pkey -in "$HOME/.cybersafe-release-keys/cybersafe-release-private.pem" \
  -pubout -out "$HOME/.cybersafe-release-keys/cybersafe-release-public.pem"
node scripts/release-signing.mjs --fingerprint "$HOME/.cybersafe-release-keys/cybersafe-release-public.pem"
```

O fingerprint devolvido é SHA-256 do DER SPKI, em maiúsculas. É esse valor que
o proprietário aprova, não a chave privada.

## Aprovação e ativação (humana)

1. O proprietário confirma o fingerprint e a origem da chave.
2. Guardar a privada num gestor de segredos/offline; nunca no repositório
   (`*.pem` e `*.key` já estão no `.gitignore`, mas isso não é o controlo).
3. Se a assinatura em CI for aprovada, provisionar o environment protegido `release-signing` com os seguintes elementos.
   - secret `RELEASE_ED25519_PRIVATE_KEY` (PEM completo);
   - secret `RELEASE_ED25519_PUBLIC_KEY` (PEM público);
   - variable `RELEASE_ED25519_FINGERPRINT` (fingerprint aprovado).
4. Só depois da aprovação da chave E da infraestrutura/feed, atualizar
   `release-trust.json` com a chave pública, o fingerprint e `enabled: true`. A chave pública pode ser commitada; a
   privada nunca.
5. Correr o workflow `release-sign` com um manifesto revisto e verificar a
   assinatura com `--verify-embedded`. O updater continua em modo manual: a assinatura
   precede a disponibilidade, mas a instalação automática permanece bloqueada.

## Assinar e verificar localmente

```bash
# Forma preferida: manifesto completo com signature embutida (formato updater).
node scripts/release-signing.mjs --sign-manifest release/update-manifest.json \
  --key "$HOME/.cybersafe-release-keys/cybersafe-release-private.pem" \
  --fingerprint "<FINGERPRINT_APROVADO>" \
  --out release/update-manifest.signed.json
node scripts/release-signing.mjs --verify-embedded release/update-manifest.signed.json \
  --key "$HOME/.cybersafe-release-keys/cybersafe-release-public.pem"

# Variante destacada, só para inspeção local; não é o artefacto do workflow.
node scripts/release-signing.mjs --sign release/update-manifest.json \
  --key "$HOME/.cybersafe-release-keys/cybersafe-release-private.pem" \
  --out release/update-manifest.sig
node scripts/release-signing.mjs --verify release/update-manifest.json \
  --key "$HOME/.cybersafe-release-keys/cybersafe-release-public.pem" \
  --sig release/update-manifest.sig
```

## Rotação/revogação

- Gerar novo par, obter novo fingerprint e aprovação explícita.
- Atualizar `pinnedKeyFingerprint` e `publicKeyPem` numa release que ainda possa
  ser verificada pela chave antiga; documentar a janela de transição.
- O updater aceita UMA chave pinada; não há lista de chaves. Uma rotação sem
  essa janela deixa instalações antigas sem verificação — é uma decisão do
  proprietário, não do build.

### Recuperação por perda ou suspeita de compromisso

- Suspender publicação/assinatura e revogar o segredo comprometido no environment; não gerar nem substituir pares existentes automaticamente. Guardar evidência sem copiar material privado para relatórios.
- Se a chave anterior continuar íntegra e acessível, a rotação planeada exige aprovação do novo fingerprint e uma versão verificável pela chave antiga antes de assinar releases só com a nova.
- Se a chave se perdeu ou está comprometida, o pin único impede recuperação automática de clientes antigos. Distribuir nova confiança apenas por instalador/manual independente revisto pelo proprietário; uma assinatura da chave comprometida não restaura confiança. O código atual não implementa multi-key nem revogação remota.
- Recuperar backup só em ambiente seguro e autorizado, verificar a pública/fingerprint contra o registo aprovado, sem imprimir privada. Testar recuperação com fixtures isoladas; aprovação criptográfica não substitui a aprovação da candidata.

## Limites

- Sem a chave aprovada, `release-trust.json` fica desativado e o updater
  `unconfigured`. Não substituir por chave de fixture.
- O CI atual não constrói nem mede o instalador; a assinatura do manifesto não
  substitui o packaging, o Authenticode nem a validação na VM.
- O certificado Authenticode continua separado da assinatura Ed25519; este
  runbook não cria nem instala certificados.
