#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
curl -s -o /dev/null -D - -H "Origin: https://appassets.androidplatform.net" "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/2123/1458.png" | grep -iE "^HTTP|access-control|content-type" >> $O
curl -s -o /dev/null -D - -X OPTIONS -H "Origin: https://appassets.androidplatform.net" -H "Access-Control-Request-Method: GET" "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/2123/1458.png" | grep -iE "^HTTP|access-control" >> $O
