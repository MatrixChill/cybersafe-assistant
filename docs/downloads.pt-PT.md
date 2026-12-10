# Downloads

[English](downloads.md) · [Documentação](README.md)

Assets públicos confirmados em **10/12/2026**. Escolha a edição antes de descarregar. Cada release fornece os seus checksums e notas.

| Edição | Release e instalável exato | Estado / guia |
|---|---|---|
| Windows | [v0.2.4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.4), `CyberSafe-Assistant-Setup-0.2.4.exe` | Distribuição estável, editor Windows sem assinatura. [Instalar](installation.pt-PT.md). |
| Windows Preview | [v0.2.5-rc.4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/v0.2.5-rc.4), `CyberSafe-Assistant-Setup-0.2.5-rc.4.exe` | Instalação manual experimental. |
| Arch Linux | [Preview 4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/linux-v0.2.4-arch-preview.4), `cybersafe-assistant-linux-lite-0.2.4-11-x86_64.pkg.tar.zst` | Experimental, entrada na interface com conta. [Instalar](linux/README.pt-PT.md). |
| Nigor OS Edition | [Preview 4](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-v0.2.6-rc.1-preview.4), `cybersafe-assistant-nigor-0.2.6rc1-9-x86_64.pkg.tar.zst` | Experimental, painel local e conta opcional. [Instalar / migrar](nigor-os/README.pt-PT.md). |

## Integridade

| Asset | Bytes | SHA-256 |
|---|---:|---|
| Setup Windows v0.2.4 | 279442395 | `6a3e9d730ef989c84ac7de701d98b46b7f5e65b9110d5e96032efdb0c880ea2c` |
| Setup Windows v0.2.5-rc.4 | 325716363 | `0d0c92defd06f0a0014552e8bdf1de662a001b308441fdf7a151f8691fc3249b` |
| Pacote Arch Preview 4 | 112122630 | `6020c16bf6550660bbf09037aa82f97d31ddfe471ac0c22897718a0f99503abc` |
| Pacote Nigor Preview 4 | 137551682 | `a7989d2d0d1e364031475ff365525b7405855c47b159c59f88552743f1ded938` |

Compare com `SHA256SUMS.txt` da mesma release. O checksum confirma os bytes face ao valor publicado. Não certifica cobertura de malware ou confiança do editor Windows. Os arquivos de fontes gerados pelo GitHub e as fontes de integração têm funções distintas dos pacotes instaláveis.

## Canais de atualização

| Rota | Consumidores e função atual |
|---|---|
| Windows `releases/latest` | Stable Windows continua na v0.2.4. Instalação manual enquanto faltam Authenticode legítimo e aceitação da atualização instalada. |
| `linux-update-channel` | Feed Arch legado conservado na Preview 2. Os clientes com o percurso antigo de instalação precisam de migração manual. |
| [`linux-update-channel-v2`](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/linux-update-channel-v2) | Canal experimental assinado para clientes Arch genéricos compatíveis. Aponta para 0.2.4-11. |
| [`nigor-update-channel-v2`](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-update-channel-v2) | Canal v2 assinado exclusivo do Nigor para o pacote anterior 0.2.4-8. A Preview 4 é de instalação manual e está fora deste canal. |
| `channel-preview` | Feed histórico Windows Preview, separado dos contratos Linux e Nigor. |

Os canais contêm manifestos e assinaturas. Para instalar a aplicação, use a release da edição. Stable e Experimental têm manifestos separados. São exigidos autenticidade Ed25519, hash, tamanho, edição, cliente mínimo, consentimento e autorização do sistema. Um teste do helper não demonstra todo o percurso gráfico de atualização instalada.

## Distribuições históricas

- Os RCs Windows e checkpoints anteriores continuam em [Releases](https://github.com/MatrixChill/cybersafe-assistant/releases).
- A [release experimental Linux Lite](https://github.com/MatrixChill/cybersafe-assistant/releases/tag/linux-v0.2.4-lite-preview.1) disponibiliza `.deb` e `.AppImage`. Consulte o [guia Linux Lite](linux-lite/README.md). Não comprovam suporte Linux universal nem aceitam pacotes Arch.
- Relatórios e capturas originais da PAP estão no [índice do arquivo](archive/README.md).
