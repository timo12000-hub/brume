#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
curl -s -m 60 --data-urlencode "data@tests/love.q" https://overpass-api.de/api/interpreter | head -c 1500 >> $O
