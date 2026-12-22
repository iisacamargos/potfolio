# Grid dos cases em telas largas: agrupa as imagens de cada página.
# Roda no tools/build.py, depois do optimize.py e antes do i18n.py (a versão em
# inglês herda tudo). Também roda sozinho: python3 tools/grid.py
#
# .split      texto do capítulo (ou abertura do case) + uma imagem ao lado
# .media-row  imagens seguidas que dividem a mesma linha, sem corte: cada uma
#             recebe a sua proporção em --r e todas ficam com a mesma altura
#
# Abaixo de 2200px os dois somem do layout (display: contents) e as imagens
# seguem empilhadas. Rodar de novo refaz os grupos do zero.
import functools, glob, math, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDEAL = 3.4        # proporção de uma linha confortável em ultra-wide
IDEAL_SPLIT = 1.6  # proporção da imagem ao lado do texto
WIDE = 3           # a partir daqui a peça já é uma faixa: ocupa a linha sozinha

def clean(main):
    main = re.sub(r'\n    <div class="(?:split|media-row(?: media-row--in)?)">\n(.*?)\n    </div><!-- /grid -->',
                  r'\n\1', main, flags=re.S)
    main = re.sub(r'--r:[\d.]+;?', '', main)
    return main.replace(' style=""', '')

def blocks(main):
    """Filhos diretos do <main> (recuo de 4 espaços), na ordem da página."""
    out, pos = [], 0
    for m in re.finditer(r'^    <(\w+)\b[^>]*>.*?^    </\1>\n', main, flags=re.S | re.M):
        gap = main[pos:m.start()]
        if gap.strip():
            raise SystemExit(f'grid.py: trecho fora do padrão: {gap.strip()[:80]}')
        out.append(m.group(0))
        pos = m.end()
    return out, main[pos:]

def cls(b):
    return re.match(r'\s*<\w+ class="([^"]*)"', b).group(1).split()

def sizes(b):
    return [int(w) / int(h) for w, h in
            re.findall(r'<(?:img|video)\b[^>]*?\bwidth="(\d+)" height="(\d+)"', b)]

def kind(b):
    c = cls(b)
    if 'case-head' in c or 'section' in c: return 'text'
    if 'logo-hero' in c or 'lv-band' in c: return 'solo'
    if 'media--teloes' in c or 'media--cut' in c or 'media--player' in c:
        return 'solo' if 'media--player' in c else 'alone'
    if 'media-grid' in c or 'media--bleed' in c: return 'bleed'
    if 'media' in c: return 'in'
    return 'other'

def ratio(b):
    s = sizes(b)
    return sum(s) if 'media-grid' in cls(b) else s[0]

def with_r(b):
    r = f'--r:{ratio(b):.3f}'
    head, rest = b.split('>', 1)
    if 'style="' in head: head = head.replace('style="', f'style="{r};', 1)
    else: head += f' style="{r}"'
    return head + '>' + rest

def wrap(name, items):
    return f'    <div class="{name}">\n' + '\n'.join(items).rstrip('\n') + '\n    </div><!-- /grid -->\n'

def rows(rs):
    """Divide a sequência em linhas; devolve (custo, tamanhos das linhas)."""
    @functools.lru_cache(None)
    def best(i):
        if i == len(rs): return 0, ()
        options = []
        for j in range(i + 1, len(rs) + 1):
            s = sum(rs[i:j])
            cost = math.log(s / IDEAL) ** 2
            if j == i + 1 and s < WIDE: cost += 1  # evita imagem alta sozinha na linha
            c, tail = best(j)
            options.append((cost + c, (j - i,) + tail))
        return min(options)
    return best(0)

def layout(bs):
    out, i = [], 0
    while i < len(bs):
        k = kind(bs[i])
        text = out.pop() if out and i and kind(bs[i - 1]) == 'text' and k in ('solo', 'bleed') else None
        if k == 'solo':
            out.append(wrap('split', [text, bs[i]]) if text else bs[i])
            i += 1
        elif k in ('bleed', 'in'):
            j = i
            while j < len(bs) and kind(bs[j]) == k: j += 1
            run = bs[i:j]
            rs = tuple(ratio(b) for b in run)
            cost, plan = rows(rs)
            if text and rs[0] < WIDE:
                c, p = rows(rs[1:])
                if c + math.log(rs[0] / IDEAL_SPLIT) ** 2 < cost:
                    text, run, plan = None, run[1:], p
                    out.append(wrap('split', [bs[i - 1], bs[i]]))
            if text: out.append(text)
            name = 'media-row' if k == 'bleed' else 'media-row media-row--in'
            for size in plan:
                row, run = run[:size], run[size:]
                out.append(wrap(name, [with_r(b) for b in row]) if size > 1 else row[0])
            i = j
        else:
            out.append(bs[i])
            i += 1
    return out

def process(path):
    h = open(path).read()
    m = re.search(r'(<main class="wrap">\n)(.*?)(\n?  </main>)', h, flags=re.S)
    bs, tail = blocks(clean(m.group(2)))
    new = h[:m.end(1)] + '\n' + '\n'.join(layout(bs)) + '\n  </main>' + h[m.end(3):]
    if new != h: open(path, 'w').write(new)

for p in sorted(glob.glob(os.path.join(ROOT, 'projetos/*.html'))):
    process(p)
