#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
curl -s -m 30 "https://gibs.earthdata.nasa.gov/colormaps/v1.0/MODIS_NDSI_Snow_Cover.xml" > /tmp/c.xml
python3 - >> $O <<'PY'
import re
s=open('/tmp/c.xml').read()
print(len(s))
for m in re.finditer(r'<ColorMapEntry[^>]*>', s):
    e=m.group(0)
    g=lambda k: (re.search(k+r'="([^"]+)"',e) or [None,None])[1]
    print(g('rgb'), g('quantity') or g('value'), g('label'), g('transparent'))
PY
