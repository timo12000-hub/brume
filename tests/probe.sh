#!/bin/bash
# sonde 7 : vignettes Commons, instances Geotrek, Suisse (geo.admin), descriptions Waymarked
mkdir -p out; O=out/r.txt; : > $O
UA="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36"
F="File:Lac_d'Annecy_depuis_le_Mont_Veyrier.jpg"
for w in 500 640 960 1280; do
  T=$(curl -s -A "$UA" "https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=File:Annecy_Lake.jpg&prop=imageinfo&iiprop=url&iiurlwidth=$w" | python3 -c "import json,sys;d=json.load(sys.stdin);print(list(d['query']['pages'].values())[0].get('imageinfo',[{}])[0].get('thumburl',''))")
  echo "thumb $w: $T -> $(curl -s -o /dev/null -w '%{http_code}' -A "$UA" "$T") (sans referer)" >> $O
done
echo "--- geotrek" >> $O
for h in geotrek-admin.ecrins-parcnational.fr admin.rando.vanoise.com geotrek-admin.vanoise.com admin.rando.parc-du-vercors.fr geotrek-admin.mercantour-parcnational.fr admin.rando.mercantour.eu geotrekadmin.cevennes-parcnational.net admin.rando.cevennes-parcnational.net admin.rando.pyrenees-parcnational.fr geotrek-admin.pyrenees-parcnational.fr admin.rando.parc-haut-jura.fr geotrek-admin.parc-livradois-forez.org admin.rando.doubs.fr geotrek.grandsite-gorgesduverdon.fr admin.rando-alpes-haute-provence.fr admin.rando.vosges-du-nord.fr geotrek-admin.parc-vosges-nord.fr admin.geotrek.tarn.fr admin.rando.luberon.fr geotrek-admin.parcduluberon.fr geotrek.parc-aubrac.fr admin.cirkwi.com; do
  R=$(curl -s -m 15 -A "$UA" -H "Origin: https://appassets.androidplatform.net" -D /tmp/h "https://$h/api/v2/trek/?format=json&page_size=2&language=fr&fields=id,name,description_teaser,length_2d,ascent,duration,difficulty,attachments,departure_geom" | head -c 600)
  echo "$h :: $(grep -i '^access-control-allow-origin' /tmp/h | tr -d '\r') :: ${R:0:600}" >> $O
done
echo "--- suisse" >> $O
curl -s -m 20 -A "$UA" "https://api3.geo.admin.ch/rest/services/api/MapServer/identify?geometryType=esriGeometryEnvelope&geometry=6.95,46.35,7.05,46.42&sr=4326&layers=all:ch.astra.wanderland&tolerance=0&returnGeometry=false&limit=5&lang=fr" -D /tmp/h | head -c 1500 >> $O
grep -i '^access-control' /tmp/h >> $O
echo "--- waymarked tags" >> $O
for id in 1715066 3364720; do curl -s -m 20 -A "$UA" "https://hiking.waymarkedtrails.org/api/v1/details/relation/$id" | python3 -c "import json,sys;d=json.load(sys.stdin);print({k:d.get(k) for k in ('name','description','tags','official_length','mapped_length','url','wikipedia')})" | head -c 800 >> $O; echo >> $O; done
curl -s -m 20 "https://hiking.waymarkedtrails.org/api/v1/list/by_area?bbox=690000,5770000,700000,5780000&limit=40" | head -c 2500 >> $O
