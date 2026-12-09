"""Petit outil : trouve un élément à l'écran (uiautomator) par son texte et le touche.
Usage : python3 ui.py tap "texte" | python3 ui.py has "texte" | python3 ui.py texts"""
import subprocess, sys, re, time, xml.etree.ElementTree as ET

def dump():
    for _ in range(3):
        subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/ui.xml'], capture_output=True)
        x = subprocess.run(['adb', 'shell', 'cat', '/sdcard/ui.xml'], capture_output=True, text=True).stdout
        if '<hierarchy' in x:
            return ET.fromstring(x[x.index('<hierarchy'):])
        time.sleep(1)
    return None

def nodes(root):
    for n in root.iter('node'):
        t = ' '.join(filter(None, [n.get('text'), n.get('content-desc'), n.get('hint')]))
        b = re.findall(r'\d+', n.get('bounds', ''))
        if t and len(b) == 4:
            yield t, [int(v) for v in b]

cmd, arg = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else '')
root = dump()
if root is None:
    print('PAS_DE_DUMP'); sys.exit(1)
if cmd == 'texts':
    seen = []
    for t, b in nodes(root):
        if t not in seen: seen.append(t)
    print('\n'.join(seen)); sys.exit(0)
hits = [(t, b) for t, b in nodes(root) if arg.lower() in t.lower()]
if cmd == 'has':
    print('OUI' if hits else 'NON'); sys.exit(0 if hits else 1)
if cmd == 'tap':
    if not hits:
        print('INTROUVABLE: ' + arg); sys.exit(1)
    hits.sort(key=lambda h: (h[1][2] - h[1][0]) * (h[1][3] - h[1][1]))  # le plus petit élément
    t, b = hits[0]; x, y = (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
    subprocess.run(['adb', 'shell', 'input', 'tap', str(x), str(y)])
    print(f'TOUCHE "{t[:40]}" en {x},{y}')
