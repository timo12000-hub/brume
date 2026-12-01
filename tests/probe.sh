#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
OR="Origin: https://appassets.androidplatform.net"
for d in $(date -u -d "-1 day" +%Y-%m-%d) $(date -u -d "-2 day" +%Y-%m-%d); do
 for L in MODIS_Terra_NDSI_Snow_Cover MODIS_Aqua_NDSI_Snow_Cover VIIRS_SNPP_NDSI_Snow_Cover; do
  for M in GoogleMapsCompatible_Level8 GoogleMapsCompatible_Level9; do
   u="https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/$L/default/$d/$M/6/22/33.png"
   echo "$L $d $M -> $(curl -s -o /tmp/g.png -m 20 -D - -H "$OR" "$u" | grep -iE '^HTTP|access-control-allow-origin' | tr '\r\n' '  ') taille $(stat -c %s /tmp/g.png)" >> $O
  done
 done
done
curl -s -m 20 "https://api.open-meteo.com/v1/forecast?latitude=46.02&longitude=7.75&current=snow_depth,snowfall&hourly=snowfall,snow_depth&forecast_hours=12&timezone=auto" | head -c 600 >> $O
