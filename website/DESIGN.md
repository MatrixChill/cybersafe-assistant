# CyberSafe Orbital: sistema de design do site

O site e a aplicação desktop têm de parecer o mesmo produto. Por isso as cores, a forma do núcleo e os quatro nós vêm do `CoreScene` da app (`packages/app/src/v2/dashboard/effects`). A fonte única de tokens é `website/style.css`. O HTML sai de `build.mjs` e `pages.mjs`.

## Cor

| Token | Valor | Uso |
|---|---|---|
| `--void` | `#04080b` | Fundo da página |
| `--deep` / `--panel-solid` | `#07121a` / `#0d1d26` | Painéis de leitura, sempre opacos |
| `--ring-a` | `#5ce6ed` | Anel ciano da app, ações principais e foco |
| `--ring-b` | `#9c95ee` | Anel violeta da app, apenas em contraponto |
| `--core` | `#11738b` | Corpo hexagonal do núcleo |
| `--ok` / `--warn` / `--risk` / `--off` | Estados do CoreScene | Só para estados: disponível, experimental, risco, planeado |

O verde e o vermelho nunca são decoração. Cada etiqueta de estado tem também texto e forma: ponto cheio quando existe, anel vazio quando é só planeado.

## Tipografia

- Títulos: Bahnschrift, a DIN variável do Windows. Tem a secura de engenharia que combina com o símbolo.
- Texto: Segoe UI Variable, com recurso a `system-ui` noutros sistemas.
- Técnico: `ui-monospace`.

Não há ficheiros de fonte, por isso não há bytes extra nem licenças a gerir. Avaliámos Geist, Manrope, Space Grotesk e JetBrains Mono. Todas têm licença OFL e seriam aceitáveis, mas acrescentavam 40 a 120 KB sem um ganho que o justificasse. Fora do Windows, os títulos usam a sans do sistema.

A escala é de razão 1,25 (`--t-0` a `--t-5`). O título do hero fica fora da escala (`--t-hero`). Os parágrafos têm no máximo 68 caracteres por linha.

## Espaço, raios e elevação

- Espaço: `--s-1` (4 px) a `--s-9` (112 px).
- Raios por hierarquia: controlos 10 px, painéis 18 px, palco das demonstrações 32 px, barra de navegação em pílula.
- Duas elevações (`--elev-1` e `--elev-2`). Ambas têm uma linha de luz no topo e sombra profunda.

## Materiais

O vidro só se usa na barra de navegação. É um `backdrop-filter` com blur e saturação sobre um fundo com 84 % de opacidade: difusão do que está por trás, não refração física. Os browsers sem suporte e o perfil Leve usam um fundo sólido. O texto longo, as tabelas e a documentação ficam sempre sobre painéis opacos.

## Núcleo orbital

O núcleo é feito em CSS 3D, sem WebGL:
- corpo hexagonal com o símbolo original;
- dois anéis inclinados (ciano e violeta) e um anel tracejado exterior;
- quatro nós, um por motor;
- partículas num canvas 2D.

Escolhemos isto em vez de Three.js porque reproduz a forma do CoreScene com cerca de 3 KB e continua a funcionar sem WebGL. O canvas tem a resolução limitada a 1,5x e para quando sai do ecrã, quando o separador fica oculto ou no perfil Leve.

## Movimento

| Token | Valor |
|---|---|
| `--d-fast` | 140 ms |
| `--d-base` | 260 ms |
| `--d-slow` | 620 ms |
| `--d-orbit` | 48 s por volta |
| `--ease-out` | `cubic-bezier(.16,1,.3,1)` |

Há uma única entrada coordenada no hero:
1. o brilho;
2. o núcleo;
3. os anéis, desfasados;
4. o texto.

O texto e os botões são clicáveis desde o primeiro instante. A revelação ao fazer scroll só existe em três blocos da página inicial. As transições entre páginas usam a View Transition API onde existe.

## Perfis visuais

O perfil é guardado em `localStorage` (`cs-fx`) e pode ser mudado no rodapé.

| Perfil | Escolha automática | O que faz |
|---|---|---|
| Completos | 8 ou mais núcleos e memória não baixa | Anéis com brilho, cerca de 110 partículas, inclinação com o rato, foco de luz nos blocos |
| Equilibrados | Restantes casos | Cerca de 45 partículas, sem anel exterior, sem foco de luz |
| Leves | Movimento reduzido, `saveData`, 4 GB ou menos de RAM, ou 4 núcleos ou menos | Sem partículas, sem desfoque, órbitas paradas |

O botão «Parar animações» congela as órbitas em qualquer perfil.

## Acessibilidade

- Objetivo: WCAG 2.2 AA.
- O núcleo tem `aria-hidden` e a informação dele existe no HTML ao lado.
- Os separadores dos motores seguem o padrão ARIA tabs: setas, Home e End.
- Alvos de toque com pelo menos 40 a 44 px.
- O foco é sempre visível.
- Sem JavaScript, o menu fica aberto e todo o conteúdo e os downloads continuam acessíveis.
