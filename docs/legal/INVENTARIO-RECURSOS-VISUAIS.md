# Inventário de recursos visuais

Gerado com `node scripts/visual-asset-inventory.mjs` (só leitura) a 7 de dezembro de 2026, sobre 456 ficheiros visuais versionados. Este documento regista a prova encontrada. Não afirma direitos para além dela.

## Categorias

| Categoria | Ficheiros | Prova |
|---|---|---|
| Original CyberSafe, gerado por IA | 20 | Manifesto C2PA embutido: `softwareAgent` ChatGPT / `gpt-image`, `digitalSourceType` `trainedAlgorithmicMedia`. Masters em `assets/branding/source`, `matrix/` e logótipos antigos. |
| Original CyberSafe, capturas | 20 | Capturas de ecrã da própria aplicação em `docs/`. |
| Derivados dos masters | 285 | Gerados por `scripts/generate-branding-derivatives.py`. 32 de 38 regenerados no laboratório são idênticos ao pixel. |
| Terceiros | 2 | `assets/branding/legacy/app-src-assets/react.svg` e `vite.svg`, logótipos do modelo Vite (MIT). Não são referenciados fora de `assets/`. |
| Origem ou licença por determinar | 129 | Sobretudo `assets/branding/legacy/*`, mais `icon/cybersafe.ico`, `scene/orbital-b-scene.png` e `source/symbol.png`. |
| Contributos de outros programadores | 0 | O histórico git só mostra o mantenedor como autor destes ficheiros. |

## Notas

- A pasta `assets/branding/legacy` não é referenciada por código, build nem empacotamento. Não é distribuída.
- Os ícones da bandeja (`tray-icon-{active,warning,critical}`) tinham um emblema de estado sem gerador no repositório, vindo do commit de sincronização `3a95692`. Foram substituídos por um emblema desenhado no próprio gerador (`tray_with_badge`), aplicado sobre o master C2PA.
- Imagens geradas por IA: a 9 de dezembro de 2026 o mantenedor confirmou que as gerou no ChatGPT e que as usa como marca do CyberSafe (passo B concluído). Os termos do fornecedor e o enquadramento de direitos de autor sobre obras geradas por IA variam por jurisdição.
- Por confirmar: `cybersafe.ico`, `symbol.png` e `orbital-b-scene.png` (o manifesto de branding descreve esta como captura da cena WebGL do projeto).
