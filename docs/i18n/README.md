# Internacionalização (PT-PT / inglês)

O CyberSafe tem dois idiomas de interface: português de Portugal (`pt-PT`, base) e inglês (`en`). A arquitetura não usa bibliotecas de i18n:

- `packages/app/src/lib/appMessages.ts` guarda as mensagens partilhadas em dois objetos tipados (`pt`, `en`). As funções tratam os plurais.
- Nos componentes, `useAppLanguage()` devolve `{ language, text }` e `text("PT", "EN")` escolhe a frase no momento.
- Fora do React, `languageText(language, pt, en)` de `@cybersafe/shared-types` faz o mesmo.
- O instalador NSIS usa `LangString` com 1033 (inglês) e 2070 (português). O plugin nativo `OrbitalSetup.dll` recebe o idioma por `OrbitalSetup::SetLanguage`.

## Verificação automática

| Comando | O que faz |
|---|---|
| `npm run i18n:audit` | Lista em JSON os textos visíveis ainda sem tradução, os pares com placeholders diferentes e a memória de tradução já existente. |
| `npm run i18n:check -- <commit base>` | Falha se as alterações desde a base acrescentarem texto visível sem tradução ou pares com placeholders diferentes. Corre no CI (job `i18n`). |
| `node scripts/i18n-audit.mjs --apply-reuse <ficheiros>` | Reutiliza traduções que já existem e são únicas. Ignora frases de segurança, que exigem revisão humana. |

O audit usa a API do compilador TypeScript, que já é dependência do projeto. Ignora:

- nomes de produto (lista `productNames`);
- endereços de exemplo e códigos de idioma;
- texto que já está num ramo `language === "en" ? … : …`.

Quando os dois idiomas usam expressões diferentes mas equivalentes (por exemplo, um mapa de nomes por idioma), marca-se a linha anterior com `i18n-params-reviewed` e o motivo.

## Rascunhos por tradução automática (opcional)

`scripts/i18n-argos-draft.py` usa Argos Translate 1.9.6 (modelo pt→en), totalmente local. Gera um JSON de rascunhos com `status: "draft-needs-review"` e nunca altera código. As instruções de instalação estão no cabeçalho do script.

Não é dependência da aplicação nem do instalador e não acrescenta memória ao CyberSafe distribuído.

### Avaliação feita (14/12/2026)

Testei o Argos numa amostra de 60 frases do próprio repositório: 30 de segurança e 30 gerais. Comparei-as com as traduções já revistas.

| Grupo | Iguais à revista | Semelhança média | Placeholders partidos |
|---|---|---|---|
| Segurança | 5/30 | 0,75 | 0 |
| Gerais | 6/30 | 0,75 | 0 |

Erros de sentido encontrados:

- "Ligar a proteção à mão" → "Connecting handheld protection"
- "desligar à mão" → "hanging up by hand"
- "CyberSafe está atualizado" → "CyberSafe updated"
- "Conclusivos" → "Conclusion"
- na revogação do consentimento, perdeu-se "volta a autorizar".

Conclusão: serve para acelerar rascunhos de texto geral. As mensagens de segurança, as notificações, o instalador e os utilitários nativos são sempre revistos à mão, com o glossário.

### Ferramentas avaliadas e não adotadas

| Ferramenta | Decisão | Motivo |
|---|---|---|
| ts-morph | Não usada | O audit já usa a API do compilador TypeScript. Não traz capacidade nova. |
| i18next-cli | Não usada | Pressupõe chaves e ficheiros de recursos do i18next. Exigiria migrar a arquitetura sem vantagem demonstrada. |
| LibreTranslate | Não usada | É um servidor sobre os mesmos modelos Argos. Acrescenta um serviço sem melhorar a qualidade. |
| Weblate | Adiada | Útil se houver tradutores da comunidade ou mais idiomas. Hoje teria custo de manutenção sem ganho. |

## O que não se traduz

Identificadores internos, códigos de erro, contratos IPC, comandos, caminhos, hashes, nomes de regras de deteção, chaves de `localStorage` e valores guardados no histórico. As notas guardadas ficam em PT e são traduzidas apenas na apresentação (ver `notaHistorico` em `ScanHistoryPanel.tsx`).

Os motivos que o serviço devolve, como limitações e erros de sincronização, chegam em PT. Em inglês mostram-se tal como vieram, em vez de se esconderem.

Glossário: [GLOSSARY.md](GLOSSARY.md).
