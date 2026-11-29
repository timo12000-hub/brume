#!/bin/bash
# sonde 2
mkdir -p out
B=https://hiking.waymarkedtrails.org/api/v1
for u in "list/by_area?bbox=673483,5754746,695747,5772340&limit=5" "details/relation/12431795" "details/relation/12431795/elevation" "details/relation/12431795/geometry/geojson" "details/relation/12431795/geometry/gpx" "list/by_ids?relations=12431795" ; do
  n=$(echo "$u" | tr '/?&=,' '_____' | cut -c1-60)
  curl -s -D out/h_$n.txt "$B/$u" | head -c 4000 > out/b_$n.txt
done
curl -s "https://hiking.waymarkedtrails.org/" | grep -oE 'src="[^"]+\.js"' | head -5 > out/site_js.txt
curl -s "https://overpass-api.de/api/interpreter" --data-urlencode 'data=[out:json][timeout:25];(rel(around:6000,45.8992,6.1294)[route~"^(running|fitness_trail)$"];way(around:6000,45.8992,6.1294)[leisure=track][sport~"running|athletics"];rel(around:6000,48.8566,2.3522)[route~"^(running|fitness_trail)$"];);out tags center 30;' | head -c 5000 > out/running_osm.txt
