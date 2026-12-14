<p align="center"><img src="assets/branding/generated/icon-128.png" alt="Logótipo oficial CyberSafe" width="88"></p>

![CyberSafe Assistant — segurança e contexto no mesmo painel](docs/media/cybersafe-banner.png)

<p align="center">
<a href="https://github.com/MatrixChill/cybersafe-assistant/releases/latest"><img alt="Última release" src="https://img.shields.io/github/v/release/MatrixChill/cybersafe-assistant?color=0891b2"></a>
<a href="https://github.com/MatrixChill/cybersafe-assistant/actions/workflows/ci.yml"><img alt="CI Windows" src="https://github.com/MatrixChill/cybersafe-assistant/actions/workflows/ci.yml/badge.svg?branch=main"></a>
<img alt="Windows 10 e 11 x64" src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0b5067">
<img alt="Electron 33" src="https://img.shields.io/badge/Electron-33-224653">
<img alt="React 19 e TypeScript" src="https://img.shields.io/badge/React%2019-TypeScript-3178c6">
</p>

## Downloads oficiais

| Sistema | Download | Verificação e instalação |
|---|---|---|
| **Windows 10/11 x64** | [Setup v0.2.4 (.exe)](https://github.com/MatrixChill/cybersafe-assistant/releases/download/v0.2.4/CyberSafe-Assistant-Setup-0.2.4.exe) · [Release estável](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.4) | [SHA-256](https://github.com/MatrixChill/cybersafe-assistant/releases/download/v0.2.4/SHA256SUMS.txt) · [Guia Windows](docs/installation.md). Setup sem Authenticode. |
| **Arch Linux x86_64** | [Pacote 0.2.4-11](https://github.com/MatrixChill/cybersafe-assistant/releases/download/linux-v0.2.4-arch-preview.4/cybersafe-assistant-linux-lite-0.2.4-11-x86_64.pkg.tar.zst) · [Preview 4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/linux-v0.2.4-arch-preview.4) | [SHA-256](https://github.com/MatrixChill/cybersafe-assistant/releases/download/linux-v0.2.4-arch-preview.4/SHA256SUMS.txt). Requer pacman, glibc e sessão gráfica. |
| **Nigor OS x86_64** | [Pacote Nigor 0.2.6rc1-9](https://github.com/MatrixChill/cybersafe-assistant/releases/download/nigor-v0.2.6-rc.1-preview.4/cybersafe-assistant-nigor-0.2.6rc1-9-x86_64.pkg.tar.zst) · [Preview 4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-v0.2.6-rc.1-preview.4) | [SHA-256](https://github.com/MatrixChill/cybersafe-assistant/releases/download/nigor-v0.2.6-rc.1-preview.4/SHA256SUMS.txt) · [Validação e reversão](docs/nigor-handoff/PREVIEW-4.md). Instalação manual e entrada local. |
| **Linux Lite x86_64** | [DEB](https://github.com/MatrixChill/cybersafe-assistant/releases/download/linux-v0.2.4-lite-preview.1/CyberSafe-Assistant-Linux-Lite-0.2.4-amd64.deb) · [AppImage](https://github.com/MatrixChill/cybersafe-assistant/releases/download/linux-v0.2.4-lite-preview.1/CyberSafe-Assistant-Linux-Lite-0.2.4-x86_64.AppImage) | [SHA-256](https://github.com/MatrixChill/cybersafe-assistant/releases/download/linux-v0.2.4-lite-preview.1/SHA256SUMS.txt) · [Preview experimental](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/linux-v0.2.4-lite-preview.1). Instalação manual. |
| **Android, macOS e ARM** | Sem edição oficial distribuída neste repositório. | Confirma a origem de qualquer APK divulgado em nome do CyberSafe. |

Pré-release para testes manuais no Windows: [0.2.5-rc.4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.5-rc.4). Inclui o ClamAV 1.5.5, que corrige vulnerabilidades da 1.5.4, e um conjunto inicial de bases verificado. A release tem o Setup sem Authenticode e o respetivo SHA-256. A distribuição é manual.

Arch e Nigor têm canais Experimental independentes com manifestos Ed25519. A opção «Lembrar-me» e a chave pessoal do VirusTotal exigem uma carteira de segredos compatível e desbloqueada em Linux. [Distribuições e canais](docs/distribution-channels.md) · [Configurar VirusTotal](docs/reputacao-externa.md).

O **CyberSafe Assistant** é uma aplicação desktop de segurança para Windows com edições experimentais Linux. Reúne análise de ficheiros, monitorização do sistema, quarentena e assistência MATRIX.

Criado por **Caio Amorim** no âmbito da **Prova de Aptidão Profissional**, explora a integração entre software desktop, componentes nativos e decisões de segurança explicáveis. É um projeto académico: complementa as proteções do Windows e apresenta limitações quando uma análise não pode ser concluída.

## Estado do projeto / Project status

O que está distribuído, integrado no `main`, em PR, experimental ou planeado: [Estado do projeto](docs/project-status.pt-PT.md) · [Project status (EN)](docs/project-status.md) · [Evidências técnicas](docs/evidence.md) · [Uso de agentes de IA](docs/ai-assisted-development.md) · [Contribuir](CONTRIBUTING.pt-PT.md) · [Contributing](CONTRIBUTING.md)

## Apoio financeiro / Financial support

O apoio é voluntário e ajuda a financiar a manutenção, os testes e a infraestrutura do CyberSafe Assistant. O núcleo de proteção continua gratuito. Consulta o [perfil do projeto no GitHub Sponsors](https://github.com/sponsors/MatrixChill).

<p lang="en">Voluntary sponsorship helps fund maintenance, testing and infrastructure for CyberSafe Assistant. Core protection remains free. Visit the <a href="https://github.com/sponsors/MatrixChill">project’s GitHub Sponsors profile</a>.</p>

## O que pode fazer

| Área | Funcionalidades |
|---|---|
| **Scanner** | Análises rápidas e personalizadas, progresso, cancelamento, histórico e relatórios PDF. |
| **Quatro motores** | ClamAV, regras YARA, HashDB e análise nativa em C++. Estados de saúde e resultados inconclusivos explícitos. |
| **Monitorização** | Eventos de ficheiros e processos, recuperação de filas e diagnóstico de lacunas de cobertura. |
| **Quarentena** | Isolamento e restauro controlado, com metadados e verificações de identidade e destino. |
| **MATRIX** | Diagnóstico local e explicação de processos; IA online opcional com configuração e consentimento. |
| **PC Center e Gestor de Tarefas** | Métricas disponíveis do sistema e terminação individual protegida no Windows. |
| **Otimizar e USB** | Diagnóstico de espaço livre, verificação do firewall e da saúde do Windows, atualização das definições e análises a pedido. Inclui recomendações manuais para o arranque e análise USB nas plataformas suportadas. |
| **Atualizações** | Manifestos assinados e verificação SHA-256. O Windows público usa instalação manual. Os canais Linux têm requisitos próprios de autorização e compatibilidade. |

## Ver a aplicação

<details>
<summary>Capturas reais — versão pública v0.2.0 (referência histórica)</summary>

![Painel real da v0.2.0](docs/images/v020-dashboard.png)
![MATRIX na v0.2.0](docs/images/v020-matrix.png)

Estas capturas são da **v0.2.0**, não demonstram o estado da v0.2.4. Preservadas como evidência real; não são mockups nem imagens de laboratório. As alterações mais recentes estão nas [notas da release](https://github.com/MatrixChill/cybersafe-assistant/releases/latest).

</details>

## Instalar no Windows

1. Descarregue o Setup e `SHA256SUMS.txt` da [release oficial](https://github.com/MatrixChill/cybersafe-assistant/releases/latest).
2. Compare o hash do ficheiro com a linha correspondente em `SHA256SUMS.txt`:

   ```powershell
   Get-FileHash -Algorithm SHA256 -LiteralPath "<caminho-do-setup>.exe"
   ```

3. Ao atualizar, encerre normalmente a aplicação e preserve um backup dos dados antes de executar o Setup oficial.
4. Confirme a versão, a sessão e o estado dos motores após abrir.

**Compatibilidade:** Windows 10/11 x64. O instalador não tem assinatura Authenticode; o Windows pode mostrar editor desconhecido. Se uma política bloquear a execução, conserve o aviso e não desative Defender, SmartScreen, UAC ou firewall. [Guia de instalação e atualização](docs/installation.md).

## Como funciona

```mermaid
flowchart LR
    UI[React + TypeScript] --> Shell[Electron / preload]
    Shell -->|named pipe| Service[Serviço Node.js]
    Shell --> API[API local / SQLite]
    Service --> Engines[ClamAV · YARA · HashDB · C++]
    Service --> Data[Eventos · Histórico · Quarentena]
```

O monorepo separa interface, shell desktop, API local, orquestração e motores nativos. Usa **React, Electron, TypeScript, Node.js, C++, SQLite e CMake**. [Arquitetura e contratos](docs/ARCHITECTURE.md).

## Desenvolver

```powershell
git clone https://github.com/MatrixChill/cybersafe-assistant.git
cd cybersafe-assistant
npm ci
npm run build:all
npm run dev
```

O build nativo requer o toolchain Windows e os recursos documentados. Evite executar uma sessão DEV em conflito com uma instalação pessoal. Os testes e o packaging são etapas distintas; `build:all` não gera nem valida uma instalação. [Preparar o ambiente e executar testes](docs/development.md).

## Segurança e limites

- Motor **Ativo** não certifica cobertura total. Falhas, timeouts e resultados inconclusivos devem permanecer visíveis.
- A correção ClamAV da v0.2.4 está publicada; a confirmação no portátil afetado continua pendente nas notas do PR #3.
- A cobertura do watcher é limitada pelas notificações do Windows. USB tem testes automatizados; isso não substitui um ensaio com dispositivo físico.
- O filtro WFP depende de provisionamento próprio; não representa o estado do firewall do Windows.
- O updater verifica manifesto e integridade; a instalação assistida permanece desativada. Não há promessa de atualização automática ponta a ponta.

Não é uma proteção antivírus infalível nem substitui o Microsoft Defender. [Testes, limitações e divulgação de vulnerabilidades](docs/security-and-testing.md).

## Documentação e PAP

[Índice técnico](docs/README.md) · [Persistência](docs/persistencia.md) · [Motores](docs/engines.md) · [MATRIX](docs/matrix.md) · [Atualizações](docs/updates.md) · [Evidências da PAP](PAP-EVIDENCIAS-TECNICAS/README.md) · [Changelog](CHANGELOG.md)

A [branch Linux Lite](https://github.com/MatrixChill/cybersafe-assistant/tree/experimental/linux-lite) é experimental e não implica equivalência com a edição Windows. As capturas, relatórios e decisões históricas mantêm a versão e o contexto originais.

As atribuições de terceiros e a proveniência dos componentes estão em [THIRD-PARTY-NOTICES](assets/licenses/THIRD-PARTY-NOTICES.txt) e [PROVENANCE](assets/licenses/PROVENANCE.json).
