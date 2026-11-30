#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
UA="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36"
OR="Origin: https://appassets.androidplatform.net"
for J in https://api.rainviewer.com/public/weather-maps.json https://api.librewxr.net/public/weather-maps.json; do
  echo "== $J" >> $O
  curl -s -m 20 -A "$UA" -H "$OR" -D /tmp/h "$J" > /tmp/j.json; grep -iE "^HTTP|access-control-allow-origin" /tmp/h >> $O
  head -c 700 /tmp/j.json >> $O; echo >> $O
  python3 - "$J" >> $O <<'PY'
import json,sys,subprocess
d=json.load(open('/tmp/j.json')); host=d.get('host'); fr=(d.get('radar',{}).get('past') or [])[-1:]
nc=d.get('radar',{}).get('nowcast') or []
print('frames past',len(d.get('radar',{}).get('past') or []),'nowcast',len(nc))
for f in fr:
  for z,x,y in [(7,66,45),(9,266,181),(11,1066,724)]:
    for col in ['2','4','6']:
      u=f"{host}{f['path']}/256/{z}/{x}/{y}/{col}/1_1.png"
      h=subprocess.run(['curl','-s','-o','/tmp/t.png','-m','15','-D','-','-H','Origin: https://appassets.androidplatform.net',u],capture_output=True,text=True).stdout
      st=[l for l in h.splitlines() if l.startswith('HTTP') or 'access-control-allow-origin' in l.lower()]
      import os; print(z,col,st, os.path.getsize('/tmp/t.png') if os.path.exists('/tmp/t.png') else 0)
PY
done
echo "== DWD" >> $O
curl -s -m 20 -D - -o /tmp/d.png -H "$OR" "https://maps.dwd.de/geoserver/dwd/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=dwd:Niederschlagsradar&STYLES=&CRS=EPSG:3857&BBOX=626172,5948635,1252344,6574807&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true" | grep -iE "^HTTP|access-control|content-type" >> $O; echo "taille $(stat -c %s /tmp/d.png)" >> $O
echo "== open-meteo" >> $O
curl -s -m 20 -H "$OR" -D /tmp/h "https://api.open-meteo.com/v1/forecast?latitude=46.2&longitude=6.15&minutely_15=precipitation,rain,snowfall&hourly=precipitation_probability,precipitation&forecast_minutely_15=16&forecast_hours=6&timezone=auto" | head -c 700 >> $O; grep -i access-control-allow-origin /tmp/h >> $O
