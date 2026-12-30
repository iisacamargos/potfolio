# Fontes dos vídeos: reescreve os <source> de cada <video> das páginas em
# português conforme os arquivos que existem em assets/video, do mais leve ao
# mais compatível:
#   <nome>-av1.mp4  AV1, para navegadores atuais (mesma imagem, bem menos peso)
#   <nome>-m.mp4    versão de celular (até 700px) para quem não lê AV1
#   <nome>.webm     só quando é menor que o MP4 e não há AV1
#   <nome>.mp4      H.264, abre em qualquer lugar
# Roda no tools/build.py antes do i18n.py (a versão em inglês herda tudo).
import os, re, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, 'assets/video')
AV1 = 'video/mp4; codecs=&quot;av01.0.12M.10&quot;'

def sources(prefix, name, indent):
    has = lambda f: os.path.exists(os.path.join(DIR, f))
    size = lambda f: os.path.getsize(os.path.join(DIR, f))
    av1 = [f'<source src="{prefix}{name}-av1.mp4" type="{AV1}">'] if has(f'{name}-av1.mp4') else []
    mob = [f'<source media="(max-width: 700px)" src="{prefix}{name}-m.mp4" type="video/mp4">'] if has(f'{name}-m.mp4') else []
    # no celular, a versão leve só vem antes se for bem menor que o AV1
    light = mob and av1 and size(f'{name}-m.mp4') < 0.8 * size(f'{name}-av1.mp4')
    out = mob + av1 if light else av1 + mob
    if not av1 and has(f'{name}.webm') and size(f'{name}.webm') < size(f'{name}.mp4'):
        out.append(f'<source src="{prefix}{name}.webm" type="video/webm">')
    out.append(f'<source src="{prefix}{name}.mp4" type="video/mp4">')
    return ''.join(f'\n{indent}{s}' for s in out)

def process(path):
    h = open(path).read()
    def fix(m):
        prefix, name = re.findall(r'src="([^"]*assets/video/)([\w-]+)\.mp4"', m[2])[-1]
        indent = re.search(r'\n([ \t]*)<source', m[2])[1]
        return m[1] + sources(prefix, name, indent) + m[3]
    new = re.sub(r'(<video\b[^>]*>)((?:\s*<source\b[^>]*>)+)(\s*</video>)', fix, h)
    if new != h:
        open(path, 'w').write(new)

for p in [os.path.join(ROOT, 'index.html')] + sorted(glob.glob(os.path.join(ROOT, 'projetos/*.html'))):
    process(p)
