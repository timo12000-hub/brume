#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
for s in https://overpass-api.de/api/interpreter https://overpass.kumi.systems/api/interpreter; do
curl -s -m 60 -A "Mozilla/5.0 BrumeProbe" --data-urlencode "data@tests/love.q" $s | python3 -c "
import sys,json
t=sys.stdin.read()
try:
  d=json.loads(t); print('ok',len(d['elements']), d.get('remark'))
except Exception: print(t[:600])" >> $O
done
