#!/bin/bash
# sonde 9 : Cévennes (CORS, portail), géométrie
mkdir -p out; O=out/r.txt; : > $O
UA="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36"
H=geotrek-admin.cevennes-parcnational.net
curl -s -m 20 -D /tmp/h -H "Origin: https://appassets.androidplatform.net" "https://$H/api/v2/trek/?format=json&page_size=1&fields=id,name,portal,practice" >> $O; grep -i access-control /tmp/h >> $O; echo >> $O
curl -s -m 20 "https://$H/api/v2/portal/?format=json" | head -c 600 >> $O; echo >> $O
for h in geotrek-admin.ecrins-parcnational.fr admin.rando-alpes-haute-provence.fr geotrek-admin.parc-livradois-forez.org; do curl -s -m 20 "https://$h/api/v2/trek_practice/?format=json&language=fr&fields=id,name" >> $O; echo >> $O; done
for u in https://destination.cevennes-parcnational.fr https://rando.cevennes-parcnational.fr https://destination.cevennes-parcnational.net https://www.cevennes-parcnational.fr/fr/randonnees; do echo "$u -> $(curl -s -o /dev/null -m 15 -w '%{http_code} %{redirect_url}' -A "$UA" $u)" >> $O; done
curl -s -m 20 "https://geotrek-admin.ecrins-parcnational.fr/api/v2/trek/995106/?format=json&fields=geometry" | head -c 300 >> $O
