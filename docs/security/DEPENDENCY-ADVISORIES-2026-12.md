# Avisos de dependências (npm audit), 2026-12-03 a 2026-12-04

## Correção adicional na cadeia de compilação

O `cacache` 20.0.4 era o único consumidor do `glob` 13.0.7 no lockfile. A resolução substitui esse `glob` por 14.0.6 apenas nessa cadeia. A API usada pelo `cacache` passou um ensaio local com escrita, leitura, verificação de integridade e remoção da cache. O `npm ci` também passou no Windows. [Aviso corrigido](https://github.com/advisories/GHSA-qxr8-q827-836c).

A auditoria passou de 8 para 7 entradas, seis moderadas e uma alta, com 0 na consulta `--omit=dev`. As entradas restantes incluem efeitos transitivos de `minimatch` e `tar`. Esses dois pacotes requerem novas versões principais fora dos intervalos declarados nas cadeias afetadas. As verificações de integridade dos artefactos de build continuam necessárias.

## Atualização de 4 de dezembro

| Dependência | Antes | Depois |
|---|---:|---:|
| `tsx` | 4.21.0 | 4.23.15 |
| `esbuild` | 0.27.4 | 0.28.2 |
| `brace-expansion` (ramo 1.x) | 1.1.12 | 1.1.22 |

A auditoria do lockfile passou de 10 para 8 avisos, sete moderados e um alto. A consulta com `--omit=dev` passou de um aviso para zero. As versões atualizadas encaixam nos intervalos já declarados. [Notas do tsx](https://github.com/privatenumber/tsx/releases/tag/v4.23.15) · [Correção do esbuild](https://github.com/evanw/esbuild/releases/tag/v0.28.1).

Restam avisos nas cadeias de build do electron-builder, node-gyp, glob e minimatch. As versões corrigidas do tar e do minimatch continuam fora dos intervalos que essas ferramentas declaram. A resolução automática do npm propõe descer o electron-builder para 25.1.0.

## Registo de 3 de dezembro

Ponto de partida: 40 avisos. Correções sem saltos de versão major: 24. Atualização do Electron para 45.6.1 e do better-sqlite3 para 13.2.0: 14. Remoção do Prisma: **10** (1 baixo, 7 moderados, 2 altos).

Nenhum dos 10 restantes entra no código que corre no computador do utilizador. São todos ferramentas de build ou de desenvolvimento.

## Corrigidos nesta ronda

| Pacote | Gravidade | O que foi feito |
|---|---|---|
| `prisma`, `@prisma/client` | alto | Removidos da API. Não havia nenhum `import` de `@prisma/client`: o objeto `prisma` de `packages/api/src/db.ts` é um adaptador próprio sobre o `better-sqlite3`. O pacote Windows já os excluía. O `schema.prisma` fica no repositório porque a documentação da PAP o cita como esquema desatualizado. |
| `@prisma/config`, `deepmerge-ts`, `effect` | alto | Saem com o Prisma (só entravam através dele). |

Testes depois da remoção: API 439/439. Higiene e manifesto do empacotamento 12/12. `npm ci --dry-run` aceite em Linux (CyberSafeArchLab).

## Não corrigidos, com motivo

| Pacote | Gravidade | Onde entra | Exposição | Porque fica |
|---|---|---|---|---|
| `electron-builder`, `app-builder-lib`, `dmg-builder`, `electron-builder-squirrel-windows`, `@electron/universal` | moderado | Só no build (`devDependencies` do desktop) | Herdado do `minimatch` usado ao escolher ficheiros a empacotar. Os padrões são nossos, não vêm do utilizador. | A única "correção" que o npm propõe é descer para o electron-builder 25.1.0, uma versão mais antiga. O 26.18.1 não muda o resultado. |
| `minimatch` (7–11) | moderado | Build e lint | ReDoS com padrões fabricados por um atacante. Nunca recebe padrões externos. | Vem preso pelo electron-builder e pelo ESLint. Forçar um override arrisca partir a seleção de ficheiros do pacote. |
| `glob` (13.0.7) | moderado | Build (`@electron/asar`, `cacache`, `rimraf`) | O mesmo tipo de ReDoS, só com padrões `ignore` fabricados. | Mesma cadeia do builder. |
| `brace-expansion` (1.x a 5.x) | alto | Build e lint, através do `minimatch` | DoS com padrões fabricados. | Mesma cadeia. |
| `tar` (7.5.24) | alto | Build (`node-gyp`, `app-builder-lib`) | Contenção de symlinks ao extrair. Só extrai artefactos de build que vêm do registo npm e das releases do Electron, com checksum. | A correção é o `tar` 8 (major). O `node-gyp` e o `app-builder-lib` declaram `^7`, por isso um override ficava fora do intervalo que eles testam. |
| `esbuild` (0.27.4) | baixo | `tsx` e `vite` em desenvolvimento | Leitura arbitrária de ficheiros só com o servidor de desenvolvimento do esbuild (`serve`) a correr no Windows. O Vite usa o esbuild só para transformar código, não para servir. | O `tsx` fixa `~0.27.0`. Fica corrigido quando o `tsx` aceitar o 0.28.1. |

## Revisitar quando

- sair o electron-builder 27 estável (deve trazer `minimatch`/`tar` atuais);
- o `tsx` aceitar o `esbuild` ≥ 0.28.1.

Com `npm audit --omit=dev` só aparece o `esbuild`. O lock não o marca como dev porque entra como dependência opcional do `vite`/`tsx`, mas nenhum pacote declara `tsx`, `vite` ou `esbuild` em `dependencies`. Nenhum aviso foi silenciado.
