#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
for c in "48.8620|2.2490" "48.8570|2.2600" "45.9050|6.1700"; do
u="https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=$c&ggsradius=350&ggslimit=50&ggsnamespace=6&prop=imageinfo%7Ccoordinates&iiprop=url%7Csize%7Cmime&iiurlwidth=500&colimit=max"
curl -s -m 20 -A "Mozilla/5.0 (Linux; Android 14) Brume" -D /tmp/h "$u" > /tmp/c.json; head -1 /tmp/h >> $O
python3 -c "
import json; d=json.load(open('/tmp/c.json')); ps=list(d.get('query',{}).get('pages',{}).values())
ok=[p for p in ps if p.get('imageinfo') and p['imageinfo'][0].get('width',0)>=800 and p['imageinfo'][0]['width']>=p['imageinfo'][0]['height']*1.1]
print('$c', len(ps), 'paysage>=800:', len(ok), [p['title'][:40] for p in ok[:4]])" >> $O
done
