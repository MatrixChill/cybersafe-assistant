# CyberSafe Nigor OS · Preview 4 (0.2.6rc1-9), experimental

Estado: publicada a 9 de dezembro de 2026 como pré-release experimental para instalação manual: https://github.com/MatrixChill/cybersafe-assistant/releases/tag/nigor-v0.2.6-rc.1-preview.4. Hashes verificados depois de descarregar os ficheiros publicados. Não é estável e não tem manifesto de atualização.

- Fonte: `2445603` (main, 9 de dezembro de 2026), versão do produto `0.2.6-rc.1`.
- Pacote: `cybersafe-assistant-nigor-0.2.6rc1-9-x86_64.pkg.tar.zst` (132 MB).
- SHA-256: `a7989d2d0d1e364031475ff365525b7405855c47b159c59f88552743f1ded938`.
- Build no laboratório Arch (`CyberSafeArchLab`): `makepkg` com `check()`, 124 testes, 0 falhas.
- Pasta preparada: `.cybersafe-integration/nigor-preview4-release` (pacote, `SHA256SUMS.txt`, `SOURCE-IDENTITY`, `PKGINFO`, licença e avisos).

## Manifesto

O canal de atualizações Linux (`update-manifest.mjs` e `updater.mjs`) só aceita versões canónicas `X.Y.Z`. Esta pré-versão não tem manifesto de atualização. A instalação é manual e verificada por SHA-256. Ter um manifesto assinado exige uma decisão do mantenedor (ver `INTERVENCAO` no tracker).

## Alterações desde a Preview 3 (fonte `62c94b4`)

- Scanner: os arquivos RAR e ZIP truncados, cifrados ou incompletos ficam como inconclusivos e nunca como limpos.
- Recursos: o ClamAV é admitido segundo a memória efetiva, sem backoff de falha quando é adiado por memória. A janela escondida liberta o renderer e o limite de memória do processo Linux é respeitado.
- Encerramento Linux: sem SIGTRAP da GPU e sem ciclo de recarga do renderer ao receber sinais.
- Nigor: os alertas reais mantêm a sua identidade. O âmbito do Scanner e as opções da sessão Linux aparecem na interface.
- GameMode: o perfil de recursos é recuperado e o GameMode expira quando deixa de haver leituras.
- Ícones da bandeja: o selo de estado passou a ser gerado pelo próprio projeto.

## Instalação (manual)

```sh
printf '%s  %s\n' a7989d2d0d1e364031475ff365525b7405855c47b159c59f88552743f1ded938 \
  cybersafe-assistant-nigor-0.2.6rc1-9-x86_64.pkg.tar.zst | sha256sum -c - || exit 1
sudo pacman -U ./cybersafe-assistant-nigor-0.2.6rc1-9-x86_64.pkg.tar.zst
pacman -Q cybersafe-assistant-nigor && pacman -Qkk cybersafe-assistant-nigor
```

Antes de instalar, faz a cópia do perfil e dos dados descrita em `PREVIEW-3.md` (passo 2).

## Reversão

1. Sair pela bandeja e executar `systemctl --user stop cybersafe-linux.service`, se o serviço estiver ativo.
2. Verificar a soma do pacote anterior (`0.2.4-8`, Preview 3) e executar `sudo pacman -U ./cybersafe-assistant-nigor-0.2.4-8-x86_64.pkg.tar.zst`.
3. Restaurar a cópia do perfil e dos dados feita antes da atualização. Restaurar o pacote e a cópia em par, com a aplicação fechada.
4. Confirmar com `pacman -Q`, `pacman -Qkk` e `journalctl --user -u cybersafe-linux.service`.

## Guia de validação para o Higor

1. Instalação: a soma confere, o `pacman -Qkk` sai sem erros e a aplicação abre com a conta local opcional.
2. Scanner: analisar uma pasta normal. Analisar também um ZIP truncado e um RAR cifrado (gerados localmente). Estes dois têm de aparecer como inconclusivos e nunca como limpos.
3. Bandeja: o ícone muda entre ativo, aviso e crítico.
4. Recursos: deixar a janela escondida 10 minutos e registar a memória (`ps -o rss`). Com pouca memória livre, o ClamAV tem de ser adiado sem entrar em ciclo de erro.
5. GameMode: arrancar um jogo com `gamemoderun`. As análises agendadas ficam adiadas e retomam quando o jogo fecha.
6. Encerramento: terminar a sessão e reiniciar. No `journalctl` não pode aparecer SIGTRAP nem recarga em ciclo.
7. Reversão: voltar à Preview 3 e confirmar que o histórico e a quarentena se mantêm.

Para cada passo, enviar o resultado (OK ou falha), a saída relevante e a data.

## Precisa de hardware real

- GPU real com aceleração (o WSL usa um renderer emulado).
- Feral GameMode com jogos reais.
- `power-profiles-daemon` e mudança de perfil de energia.
- Autostart XDG após reinício físico.
- USB físico (deteção, análise só de leitura, quarentena entre sistemas de ficheiros).
- Tray no ambiente gráfico do Nigor.
- Consumo de memória e CPU em máquinas com pouca RAM.
