#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
for d in $(date -u -d '-1 day' +%F) $(date -u -d '-2 day' +%F); do for s in Terra Aqua; do
curl -s -m 30 -o /tmp/t.png -w "$s $d %{http_code} %{content_type}\n" "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_${s}_NDSI_Snow_Cover/default/$d/GoogleMapsCompatible_Level8/8/90/133.png" >> $O
python3 - >> $O <<'PY'
import struct,zlib
b=open('/tmp/t.png','rb').read(); i=8; ch={}
while i<len(b):
    n,=struct.unpack('>I',b[i:i+4]); t=b[i+4:i+8].decode(); ch.setdefault(t,b'');ch[t]+=b[i+8:i+8+n]; i+=12+n
w,h,bd,ct=struct.unpack('>IIBB',ch['IHDR'][:10]); print('IHDR',w,h,bd,ct,'chunks',list(ch), 'plte',len(ch.get('PLTE',b''))//3,'trns',len(ch.get('tRNS',b'')))
if ct==3:
    raw=zlib.decompress(ch['IDAT']); st=w*bd//8+1; from collections import Counter; c=Counter()
    p=ch['PLTE']
    # filter-free count approx only if filter 0
    print('filters',Counter(raw[r*st] for r in range(h)))
    for r in range(h):
        if raw[r*st]==0:
            for v in raw[r*st+1:(r+1)*st]: c[v]+=1
    print([(k,tuple(p[3*k:3*k+3]),n) for k,n in c.most_common(8)])
PY
done; done
