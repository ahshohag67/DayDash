# WCAG contrast check for every theme in style.css:  python3 tests/contrast.py
import re, sys
css = open(__file__.replace('www-tests/contrast.py', 'www/style.css')).read()
themes = {}
for m in re.finditer(r'(\[data-theme="([^"]+)"\][^{]*)\{([^}]*)\}', css):
    toks = dict(re.findall(r'--([a-z-]+):\s*([^;]+);', m.group(3)))
    if 'bg' in toks: themes[m.group(2)] = toks
def lum(h):
    h = h.lstrip('#'); h = h*2 if len(h) == 3 else h
    r, g, b = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    f = lambda c: c/12.92 if c <= .03928 else ((c+.055)/1.055)**2.4
    return .2126*f(r)+.7152*f(g)+.0722*f(b)
def cr(a, b):
    la, lb = lum(a), lum(b); la, lb = max(la, lb), min(la, lb); return (la+.05)/(lb+.05)
checks = [('text', 'bg', 7), ('text', 'surface', 7), ('muted', 'bg', 4.5), ('muted', 'surface', 4.5), ('accent-ink', 'accent', 4.5), ('accent-text', 'surface', 4.5), ('income', 'surface', 3), ('expense', 'surface', 3), ('danger', 'surface', 3), ('warn', 'surface', 3), ('faint', 'bg', 2.5)]
bad = 0
for n, t in themes.items():
    for a, b, need in checks:
        r = cr(t[a], t[b])
        if r < need: bad += 1; print(f'LOW  {n}: {a} on {b} = {r:.2f} (want {need})')
print(f'{len(themes)} themes checked, {bad} low-contrast pairs'); sys.exit(1 if bad else 0)
