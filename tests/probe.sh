#!/bin/bash
# sonde 4 : serveurs Overpass depuis GitHub
mkdir -p out
Q='[out:json][timeout:25];nwr(around:1500,48.8584,2.2945)[historic];out center tags 5;'
for u in https://overpass-api.de/api/interpreter https://overpass.kumi.systems/api/interpreter https://overpass.private.coffee/api/interpreter https://maps.mail.ru/osm/tools/overpass/api/interpreter; do
  n=$(echo $u | cut -d/ -f3)
  code=$(curl -s -o out/b_$n.txt -w '%{http_code} %{time_total}' -A "Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36" -H "Origin: https://appassets.androidplatform.net" --data-urlencode "data=$Q" --max-time 40 "$u")
  echo "$n $code $(head -c 160 out/b_$n.txt | tr '\n' ' ')" >> out/overpass.txt
done
