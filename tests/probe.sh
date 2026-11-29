#!/bin/bash
mkdir -p out
B=https://hiking.waymarkedtrails.org/api/v1
for u in "list/by_area?bbox=6.10,45.87,6.16,45.91&limit=3" "details/relation/14644940" "details/relation/14644940/elevation" "details/relation/14644940/geometry/geojson" "list/search?query=tournette&limit=2"; do
  n=$(echo "$u" | tr '/?&=,' '_____')
  curl -s -D out/h_$n.txt -H "Origin: https://appassets.androidplatform.net" "$B/$u" | head -c 6000 > out/b_$n.txt
done
for s in running.waymarkedtrails.org slopes.waymarkedtrails.org mtb.waymarkedtrails.org www.tracedetrail.fr www.openrunner.com www.visorando.com; do
  echo "$s $(curl -s -o /dev/null -w '%{http_code}' https://$s/)" >> out/sites.txt
done
curl -s "https://overpass-api.de/api/interpreter" --data-urlencode 'data=[out:json][timeout:25];(rel(around:8000,45.8992,6.1294)[route~"^(running|fitness_trail)$"];rel(around:8000,48.8566,2.3522)[route~"^(running|fitness_trail)$"];);out tags 20;' | head -c 5000 > out/running_osm.txt
