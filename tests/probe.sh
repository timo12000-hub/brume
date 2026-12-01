#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
curl -s -m 60 "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/WMTSCapabilities.xml" > /tmp/cap.xml
python3 - >> $O <<'PY'
import re
s=open('/tmp/cap.xml').read()
i=s.find('<ows:Identifier>MODIS_Terra_NDSI_Snow_Cover</ows:Identifier>')
blk=s[s.rfind('<Layer>',0,i):s.find('</Layer>',i)]
for u in re.findall(r'xlink:href="([^"]+)"', blk): print(u)
PY
for u in $(grep -o 'https://gibs.earthdata.nasa.gov/colormaps/[^"]*NDSI[^"]*\.xml' /tmp/cap.xml | sort -u | head -3); do
 echo "== $u" >> $O
 curl -s -m 30 "$u" > /tmp/c.xml
 python3 - >> $O <<'PY'
import re
s=open('/tmp/c.xml').read()
for m in re.finditer(r'<ColorMapEntry[^>]*>', s):
    e=m.group(0)
    g=lambda k: (re.search(k+r'="([^"]+)"',e) or [None,None])[1]
    print(g('rgb'), g('value'), g('label'), g('transparent'))
PY
done
