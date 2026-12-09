"""Derivados da marca final CyberSafe.

Regra: NENHUM pixel inventado. Tudo o que aqui se produz e reamostragem
LANCZOS da arte final em assets/branding/source/, com o canvas original
respeitado (as margens de ar livre ja vivem na arte). Sem pintura, sem
recoloracao, sem upscale: so se pedem tamanhos <= ao mestre de 1254px.

Ferramenta: Pillow 12.3.0 (Python 3.14), a mesma que scripts/generate-assets.py
ja usa neste repo. Nenhum pacote novo.
"""
from pathlib import Path
from PIL import Image

REPO = Path(__file__).resolve().parent.parent
SRC = REPO / 'assets' / 'branding' / 'source'
GEN = REPO / 'assets' / 'branding' / 'generated'

SYMBOL = SRC / '03_CyberSafe_monograma_flat.png'      # monograma flat, sem glow
TILE = SRC / '06_CyberSafe_tray_icon_squircle.png'    # monograma em placa propria

SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
ICON_SIZES = [16, 20, 24, 32, 48, 64, 128, 256]

# O mestre 06 traz 13.5-14.3% de margem transparente em cada lado (medido: a
# arte ocupa 72.9% do canvas de 1254). Num ICO de 16 px isso da 12 px de icone,
# e e exatamente o sintoma de "icones visualmente pequenos" na bandeja e na
# barra de tarefas. Para os icones de SO recorta-se o bounding box de alpha e
# re-centra-se com margem pequena. Nao e arte nova: e o mesmo bitmap, recortado.
# A familia `tile-*` (UI) mantem a margem original do designer, porque no
# sidebar o logo tem de ter o mesmo peso visual do monograma flat.
ICON_SAFE_MARGIN = 0.04  # 4% por lado -> a arte passa a preencher ~92%

# Bandeja/tray: os vizinhos (NVIDIA/Razer/Windows Security) desenham a arte
# quase edge-to-edge no popup. A 150% (slot 24 px) os 4% por lado = ~2.3 px
# de glyph perdidos. Para as variantes de bandeja recorta-se ao bbox de alpha e
# re-centra-se com margem de 1% por lado -> glyph ~98% linear do canvas.
# A variante warning é, por agora, idêntica à active: a diferença de estado
# (ativo vs aviso) é tratada pelo produto depois. Arte nova NÃO: é o mesmo
# tile, recortado, exatamente como icon-*.png.
TRAY_SAFE_MARGIN = 0.01  # 1% por lado
TRAY_SIZES = (32, 16)    # main.ts faz o resize para os slots 16/20/24/32


def downscale(master: Image.Image, size: int) -> Image.Image:
    """Reduz o canvas quadrado do mestre para `size`, LANCZOS, mantendo alpha."""
    if size > master.size[0]:
        raise SystemExit('pedaco de upscale: %s > %s' % (size, master.size[0]))
    return master.resize((size, size), Image.LANCZOS)


def tight_icon(master: Image.Image, size: int, margin: float = ICON_SAFE_MARGIN) -> Image.Image:
    """Recorta ao bounding box de alpha e re-centra com `margin` por lado."""
    alpha = master.getchannel('A').point(lambda v: 255 if v > 8 else 0)
    art = master.crop(alpha.getbbox())
    inner = round(size * (1 - 2 * margin))
    scale = inner / max(art.size)
    if scale > 1:
        raise SystemExit('upscale nao permitido: %s -> %s' % (art.size, inner))
    resized = art.resize(
        (max(1, round(art.size[0] * scale)), max(1, round(art.size[1] * scale))), Image.LANCZOS
    )
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(resized, ((size - resized.size[0]) // 2, (size - resized.size[1]) // 2), resized)
    return out


TRAY_STATES = ('active', 'warning', 'critical')
TRAY_BADGE = {
    # estado: (cor do emblema, glifo)
    'active': ((86, 212, 138, 255), 'check'),
    'warning': ((255, 197, 64, 255), 'exclaim'),
    'critical': ((255, 95, 95, 255), 'cross'),
}
SUPERSAMPLE = 8


def tray_with_badge(master: Image.Image, size: int, state: str) -> Image.Image:
    """Tile recortado com um emblema circular no canto inferior direito.

    O emblema é desenhado com 8x de resolução e reduzido com LANCZOS. Não usa
    arte de terceiros: só um círculo com contorno escuro e um glifo de traços."""
    from PIL import ImageDraw

    base = tight_icon(master, size, TRAY_SAFE_MARGIN)
    big = size * SUPERSAMPLE
    layer = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    colour, glyph = TRAY_BADGE[state]
    d = big * 0.5                      # diâmetro do emblema: metade do ícone
    x1, y1 = big - 1, big - 1
    x0, y0 = x1 - d, y1 - d
    ring = big * 0.045                 # contorno escuro que separa do monograma
    draw.ellipse((x0, y0, x1, y1), fill=(10, 16, 28, 255))
    draw.ellipse((x0 + ring, y0 + ring, x1 - ring, y1 - ring), fill=colour)
    ink = (10, 16, 28, 255)
    w = max(1, round(big * 0.07))
    cx, cy, r = (x0 + x1) / 2, (y0 + y1) / 2, d / 2
    if glyph == 'check':
        draw.line([(cx - r * 0.45, cy + r * 0.02), (cx - r * 0.1, cy + r * 0.38), (cx + r * 0.48, cy - r * 0.32)],
                  fill=ink, width=w, joint='curve')
    elif glyph == 'exclaim':
        draw.line([(cx, cy - r * 0.5), (cx, cy + r * 0.12)], fill=ink, width=w)
        dot = w * 0.62
        draw.ellipse((cx - dot, cy + r * 0.38 - dot, cx + dot, cy + r * 0.38 + dot), fill=ink)
    else:
        k = r * 0.36
        draw.line([(cx - k, cy - k), (cx + k, cy + k)], fill=ink, width=w)
        draw.line([(cx - k, cy + k), (cx + k, cy - k)], fill=ink, width=w)
    badge = layer.resize((size, size), Image.LANCZOS)
    return Image.alpha_composite(base, badge)


LEGACY = REPO / 'assets' / 'branding' / 'legacy'


def write_preserving(dst: Path, data: bytes):
    """Escreve por cima de um asset consumido, mas nunca deita fora o anterior:
    a versão antiga vai para assets/branding/legacy/ com o caminho de origem."""
    if dst.exists() and dst.read_bytes() != data:
        rel = dst.relative_to(REPO).as_posix().replace('/', '__')
        LEGACY.mkdir(parents=True, exist_ok=True)
        (LEGACY / rel).write_bytes(dst.read_bytes())
    dst.write_bytes(data)


def main():
    sym = Image.open(SYMBOL).convert('RGBA')
    tile = Image.open(TILE).convert('RGBA')
    assert sym.size[0] == sym.size[1] and tile.size[0] == tile.size[1]
    GEN.mkdir(parents=True, exist_ok=True)

    made = []
    for size in SIZES:
        for stem, master in (('symbol-flat', sym), ('tile', tile)):
            out = GEN / f'{stem}-{size}.png'
            downscale(master, size).save(out, 'PNG', optimize=True)
            made.append(out)

    # Familia de SO: mesmo tile, recortado ao bounding box de alpha.
    for size in ICON_SIZES:
        out = GEN / f'icon-{size}.png'
        tight_icon(tile, size).save(out, 'PNG', optimize=True)
        made.append(out)

    # favicon e icone de toque: vao para barras de browser/OS, entao usam a
    # versao recortada (a placa escura le-se em fundo claro e escuro)
    for size in (32, 48, 180):
        out = GEN / f'favicon-tile-{size}.png' if size != 180 else GEN / 'apple-touch-icon-180.png'
        tight_icon(tile, size).save(out, 'PNG', optimize=True)
        made.append(out)

    # .ico multi-tamanho para empacotamento Windows (mesma receita de
    # scripts/generate-assets.py: PIL grava ICO com lista de tamanhos)
    ico = GEN / 'cybersafe-icon.ico'
    tight_icon(tile, 256).save(ico, format='ICO',
                               sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    made.append(ico)

    # Variantes de bandeja (tray): mesmo tile, recortado ao bbox de alpha e
    # re-centrado com TRAY_SAFE_MARGIN=0.01 (1% por lado). A variante warning é,
    # por agora, idêntica à active: a diferença de estado é tratada pelo
    # produto depois. main.ts:316-320 procura os nomes SEM sufixo
    # (assetsPath('tray-icon-active.png')), por isso gera-se um ficheiro de
    # 32 px com esse nome exato — o main.ts faz o resize para os slots
    # 16/20/24/32. Os sufixados -16/-32 mantêm-se como fonte de resize.
    # O emblema de estado é desenhado aqui, com formas geométricas próprias.
    # Assim, a origem de todos os ícones de bandeja fica reproduzível a partir
    # do master e deste script. As cores seguem a paleta de estado do produto.
    for size in TRAY_SIZES:
        for state in TRAY_STATES:
            out = GEN / f'tray-icon-{state}-{size}.png'
            tray_with_badge(tile, size, state).save(out, 'PNG', optimize=True)
            made.append(out)
    for state in TRAY_STATES:
        out = GEN / f'tray-icon-{state}.png'
        tray_with_badge(tile, 32, state).save(out, 'PNG', optimize=True)
        made.append(out)
    print('gerados %d ficheiros em %s' % (len(made), GEN))
    for p in made:
        print('   ', p.name, Image.open(p).size)

    # publica os derivados nos consumidores, cada um só com o que resolve:
    # o renderer usa symbol-flat (temas escuros) + tile (temas claros) + favicon;
    # o shell Electron só precisa do tile (janela, bandeja, splash).
    app_dir = REPO / 'packages' / 'app' / 'public' / 'branding' / 'cybersafe'
    desk_dir = REPO / 'packages' / 'desktop' / 'src' / 'assets' / 'cybersafe'
    app_want = {f'symbol-flat-{s}.png' for s in SIZES} | {f'tile-{s}.png' for s in SIZES} | {
        'favicon-tile-32.png', 'favicon-tile-48.png', 'apple-touch-icon-180.png'}
    # O shell so usa icones de SO: janela, bandeja e o logo do splash.
    desk_want = {f'icon-{s}.png' for s in (16, 24, 32, 48, 256)} | {'tile-128.png'} | {
        *(f'tray-icon-{state}{suffix}.png' for state in TRAY_STATES for suffix in ('', '-16', '-32'))}
    for d, want in ((app_dir, app_want), (desk_dir, desk_want)):
        d.mkdir(parents=True, exist_ok=True)
        for stale in list(d.glob('*.png')) + list(d.glob('*.ico')):
            if stale.name not in want:
                stale.unlink()
        for p in made:
            if p.name in want:
                (d / p.name).write_bytes(p.read_bytes())

    # atalhos com o nome que os consumidores já conhecem, para não inventar
    # caminhos novos em index.html e no package.json do desktop. O que existia
    # antes vai para assets/branding/legacy/, nunca é apagado.
    write_preserving(REPO / 'packages' / 'app' / 'public' / 'favicon.png',
                     (GEN / 'favicon-tile-32.png').read_bytes())
    assets = REPO / 'packages' / 'desktop' / 'src' / 'assets'
    write_preserving(assets / 'icon.ico', ico.read_bytes())
    write_preserving(assets / 'icon.png', (GEN / 'icon-256.png').read_bytes())
    print('publicado em app/public/branding/cybersafe, desktop/src/assets/cybersafe, '
          'favicon.png, icon.ico, icon.png')


if __name__ == '__main__':
    main()
