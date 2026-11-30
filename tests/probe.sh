#!/bin/bash
# sonde 5 : vraie requete de l'appli + CORS
mkdir -p out
A='(around:1500,48.8584,2.2945)'
Q="[out:json][timeout:25];(nwr$A[historic][historic!=boundary_stone];nwr$A[tourism~\"^(viewpoint|attraction|museum|artwork|gallery)\$\"];node$A[natural~\"^(peak|waterfall|cave_entrance|spring|tree)\$\"][name];nwr$A[amenity~\"^(place_of_worship|fountain|theatre)\$\"][name];nwr$A[leisure~\"^(park|garden)\$\"][name];);out center tags 400;"
for u in https://overpass-api.de/api/interpreter https://overpass.private.coffee/api/interpreter https://overpass.kumi.systems/api/interpreter; do
  n=$(echo $u | cut -d/ -f3)
  curl -s -i -X OPTIONS -H "Origin: https://appassets.androidplatform.net" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type" --max-time 15 "$u" | grep -i "^HTTP\|access-control" > out/pre_$n.txt
  r=$(curl -s -D out/h_$n.txt -o out/b_$n.txt -w '%{http_code} %{time_total} %{size_download}' -H "Origin: https://appassets.androidplatform.net" --data-urlencode "data=$Q" --max-time 60 "$u")
  echo "$n $r CORS=$(grep -i access-control-allow-origin out/h_$n.txt | tr -d '\r') PRE=$(tr '\n' ' ' < out/pre_$n.txt)" >> out/overpass.txt
done
