# Edição CyberSafe para Nigor OS

A [Preview 2 pública](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-v0.2.4-preview.2)
inclui a edição dedicada. A instalação e reversão constam do
[guia de entrega](LINUX-NEXT-20261203.md#instalação-experimental-e-reversão).

O código permite abrir o painel local sem conta quando o processo principal
confirma a identidade da edição Nigor. O botão «Iniciar sessão» mantém a
entrada e criação de conta disponíveis, incluindo «Lembrar-me». Logout regressa
ao painel local. As rotas privadas da API mantêm a autenticação de conta.
As operações locais continuam a usar a ponte Electron, o socket autenticado
e as autorizações e confirmações próprias de cada operação.

O pacote dedicado usa o nome `cybersafe-assistant-nigor` e instala
o recurso `/opt/cybersafe-assistant-nigor/resources/edition.json`, pertencente
a root, com permissões `0644` e diretórios sem escrita por outros utilizadores.
A receita usa o [marcador versionado](../../integrations/nigor/packaging/edition.json).

O marcador aplica-se apenas ao executável Linux empacotado nessa localização.
Instalação genérica, Windows, desenvolvimento e marcador ausente ou inválido
usam o fluxo de conta atual. A aplicação Nigor recusa o encaminhamento ao
atualizador Arch genérico. As preferências de `XDG_CURRENT_DESKTOP` continuam
a servir para escolher Secret Service e são independentes desta identidade.

Na atualização da edição Nigor, preserva a base de dados, o perfil, a
quarentena e a credencial do socket. O cliente e o helper validam a rota
`nigor-vX.Y.Z-preview.N` e o manifesto assinado da edição Nigor. Uma migração
do pacote Arch para Nigor é uma operação explícita com backup. A
[Preview 3 Arch](PREVIEW-3.md) utiliza o fluxo de conta.
