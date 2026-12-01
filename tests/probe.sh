#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
curl -s -m 30 "https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_Terra_NDSI_Snow_Cover.xml" > /tmp/c.xml; head -c 300 /tmp/c.xml >> $O; echo >> $O
python3 - >> $O <<'PY'
import re
s=open('/tmp/c.xml').read()
for m in re.finditer(r'<ColorMapEntry[^>]*>', s):
    e=m.group(0)
    rgb=re.search(r'rgb="([^"]+)"',e); v=re.search(r'value="([^"]+)"',e); lab=re.search(r'label="([^"]+)"',e); tr=re.search(r'transparent="([^"]+)"',e)
    print(rgb and rgb.group(1), v and v.group(1), lab and lab.group(1), tr and tr.group(1))
PY
