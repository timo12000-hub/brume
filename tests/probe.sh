#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
UA="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36"
for u in \
 "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=17&TILEROW=45099&TILECOL=66371&FORMAT=image/jpeg" \
 "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/17/68650/45848.jpeg" \
 "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/12/1458/2123.jpg" \
 "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/12/1458/2123.jpg" \
 "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/45099/66371" ; do
 echo "$u" >> $O
 curl -s -o /tmp/t.bin -m 20 -A "$UA" -D - -H "Origin: https://appassets.androidplatform.net" "$u" | grep -iE "^HTTP|access-control-allow-origin|content-type" >> $O
 echo "taille $(stat -c %s /tmp/t.bin)" >> $O
done
