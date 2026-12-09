# Site CyberSafe Orbital: relatório de 9 de dezembro de 2026

Estado: implementado e testado localmente. **Não está publicado.**

## O que mudou

- **Sistema de design.** Cores, tipografia, espaçamento, movimento e perfis estão centralizados em `website/style.css` e documentados em `website/DESIGN.md`.
- **Núcleo orbital.** Feito em CSS 3D a partir do CoreScene da app: hexágono, anéis ciano e violeta e quatro nós de motor. As partículas são desenhadas num canvas 2D.
- **Página inicial.** Tem 12 secções:
  1. hero;
  2. o que é;
  3. motores, em separadores acessíveis;
  4. capturas reais;
  5. funcionalidades;
  6. demonstração da análise;
  7. proteção avançada;
  8. perfis de desempenho;
  9. privacidade;
  10. plataformas;
  11. edições;
  12. comunidade e chamada final para transferir.
- **Páginas.** As 15 páginas foram reescritas. Há duas novas: Segurança e uma página 404.
- **Navegação.** A barra é flutuante e tem um botão «Transferir». O rodapé tem três colunas, há breadcrumbs, o índice da página de downloads e uma pesquisa local na documentação.
- **Demonstrações locais com dados fictícios.**
  - Análise pelos motores.
  - Perfis de recursos, com valores do código da app (`smartOptimization.ts`).
  - Developer Shield.
  - Exemplo de explicação do MATRIX.
- **SEO.**
  - Título e descrição por página, Open Graph com imagem própria, JSON-LD `SoftwareApplication` e `robots.txt`.
  - Não há sitemap nem URL canónico, porque ainda não existe domínio de produção.

## Testes (laboratório, servidor local)

| Teste | Resultado |
|---|---|
| Chromium, Firefox e WebKit (Playwright 1.65.2), 17 páginas | Sem erros de consola, sem scroll horizontal |
| 320, 768 e 1920 px, 17 páginas | Sem scroll horizontal, 1 `h1` por página, todas as ligações internas a 200 |
| axe-core 4.14.1 (WCAG 2.0/2.1/2.2 AA e boas práticas), desktop e mobile | 0 violações, depois de corrigir a ordem dos títulos em 3 páginas e a tabela com scroll |
| Teclado | O 1.º Tab vai para «Saltar para o conteúdo». O foco é visível em todos os elementos testados. Os separadores funcionam com as setas |
| Movimento reduzido | Perfil Leve automático, 0 animações a correr |
| Sem JavaScript | Menu visível, conteúdo e ligações de download presentes |
| Sem WebGL (`--disable-webgl`) | Núcleo visível. O site não usa WebGL |
| 404 | Página própria, com `noindex` |

## Lighthouse 12.8.2 (mobile simulado, servidor local)

| Página | Perf. | Acess. | Boas práticas | SEO | LCP | CLS | TBT | Peso |
|---|---|---|---|---|---|---|---|---|
| Antes: index | 100 | 100 | 100 | 100 | 0,9 s | 0 | n/d | 85 KB |
| Depois: index | 100 | 100 | 100 | 100 | 1,4 s | 0 | 10 ms | 99 KB |
| Depois: downloads | 100 | 100 | 100 | 100 | 1,2 s | 0 | 0 ms | 56 KB |
| Depois: privacidade | 100 | 100 | 100 | 100 | 1,1 s | 0 | 0 ms | 53 KB |

- **CPU em repouso.** Na página inicial, perfil Completos, 1440 px, durante 5 s: 4,5 % de tempo de tarefas no thread principal. O site antigo tinha 0 %.
- **Heap JS.** 0,9 MB, contra 1,2 MB antes.
- **Limites destas medições.** São de laboratório, num servidor local rápido, e não representam a internet real. O INP não foi medido: não há dados de campo.

## Licenças e dependências

- O site continua sem dependências em tempo de execução: não usa React Bits, Three.js, GSAP nem fontes externas.
- Os componentes com Commons Clause não foram reintroduzidos.
- Imagens usadas:
  - símbolo `symbol-flat-256.png` de `packages/app/public/branding` (marca do projeto);
  - capturas da v0.2 de `docs/images`, recortadas para retirar o nome e o avatar do utilizador.
- Ferramentas de teste, instaladas apenas fora do repositório:
  - Playwright (Apache-2.0);
  - axe-core (MPL-2.0);
  - Lighthouse (Apache-2.0).
- O instalador da aplicação não muda.

## Limitações conhecidas

- O núcleo em CSS 3D é uma aproximação do CoreScene. Não tem a iluminação física do Three.js.
- Fora do Windows, os títulos usam a sans do sistema em vez da Bahnschrift.
- Só português. A estrutura de `pages.mjs` permite acrescentar o inglês, mas ainda não há tradução.
- Sem vídeos das animações: só capturas estáticas.
- As skills externas referidas (Impeccable, Anthropic Frontend Design) não foram instaladas. Usámos a skill `frontend-design` já disponível.
- As referências de design foram usadas como critérios gerais. Não foram consultadas página a página nesta ronda.
