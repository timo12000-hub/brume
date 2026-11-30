#!/bin/bash
# sonde 10 : Suisse à pied (geo.admin), portails Geotrek -> hôte d'API
mkdir -p out; O=out/r.txt; : > $O
UA="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36"
B="https://api3.geo.admin.ch/rest/services/api/MapServer"
curl -s -m 20 "$B/identify?geometryType=esriGeometryEnvelope&geometry=8.45,47.30,8.65,47.42&sr=4326&layers=all:ch.astra.wanderland&tolerance=0&returnGeometry=true&geometryFormat=geojson&limit=50&lang=fr" > /tmp/w.json
python3 -c "
import json;d=json.load(open('/tmp/w.json'));r=d.get('results',[]);print('zurich',len(r))
for x in r[:25]:
  g=x.get('geometry',{});print(x['id'],x.get('attributes'),g.get('type'),len(str(g)))
" >> $O
curl -s -m 20 "$B/ch.astra.wanderland/1.20?lang=fr&returnGeometry=false" | head -c 800 >> $O; echo >> $O
curl -s -m 20 "$B/ch.astra.wanderland/1.20/htmlPopup?lang=fr" | grep -o 'href="[^"]*"' | head >> $O
for l in ch.astra.wanderland-lokal ch.astra.wanderland-regional ch.swisstopo.swisstlm3d-wanderwege; do echo "$l: $(curl -s -m 20 "$B/identify?geometryType=esriGeometryEnvelope&geometry=8.5,47.33,8.6,47.4&sr=4326&layers=all:$l&tolerance=0&returnGeometry=false&limit=3&lang=fr" | head -c 400)" >> $O; done
curl -s -m 20 "https://api3.geo.admin.ch/rest/services/api/MapServer?searchText=wanderland&lang=fr" | python3 -c "import json,sys;d=json.load(sys.stdin);print([l['layerBodId'] for l in d.get('layers',[])])" >> $O 2>&1
for u in https://schweizmobil.ch/fr/suisse-a-pied/route-1/etape-20 https://schweizmobil.ch/fr/suisse-a-pied/route-01/etape-20 https://www.schweizmobil.ch/fr/wanderland/route-1 https://schweizmobil.ch/fr/suisse-a-pied/route-1 https://www.myswitzerland.com/fr/decouvrir/route/via-alpina-1_20/; do echo "$u -> $(curl -s -o /dev/null -m 15 -L -w '%{http_code} %{url_effective}' -A "$UA" $u)" >> $O; done
echo "--- portails" >> $O
for p in destination.ecrins-parcnational.fr rando.gard.fr www.rando-vosges-du-nord.fr rando.vosgesdunord.fr rando.tarn.fr www.rando-tarn.fr rando.parc-haut-jura.fr rando.vercors.fr www.rando-vercors.fr rando.hautes-pyrenees.fr rando.pyrenees-parcnational.fr rando.mercantour.eu rando.mercantour-parcnational.fr rando.vanoise.com rando.haute-loire.fr rando.doubs.fr www.rando-doubs.fr rando.parc-naturel-perche.fr rando.serre-poncon.com rando.maurienne-tourisme.com rando.isere-tourisme.com rando.savoie-mont-blanc.com rando.ain.fr rando.pnr-vercors.fr rando.ardeche.fr rando.aude.fr rando.landes.fr rando.oise.fr rando.essonne.fr rando.seine-et-marne.fr rando.parc-oise-paysdefrance.fr rando.pnr-vexin-francais.fr rando.parc-monts-ardeche.fr rando.grands-causses.fr rando.massif-des-bauges.fr rando.chartreuse.fr rando.pilat.fr rando.parc-pilat.fr rando.cevennes-parcnational.fr www.rando-ecrins.fr rando.lozere.fr; do
  html=$(curl -s -m 12 -L -A "$UA" "https://$p" | head -c 400000)
  api=$(echo "$html" | grep -oE 'https?://[a-zA-Z0-9.-]+/api/v2' | sort -u | head -3 | tr '\n' ' ')
  api2=$(echo "$html" | grep -oE '"apiUrl"\s*:\s*"[^"]+"' | head -1)
  echo "$p :: ${#html} :: $api $api2" >> $O
done
