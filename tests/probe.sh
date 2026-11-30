#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
python3 - >> $O <<'PY'
import json,math,urllib.request
def merc(lat,lng):
  R=6378137;return lng*math.pi/180*R, math.log(math.tan(math.pi/4+lat*math.pi/360))*R
lat,lng,r=45.92,6.86,15000
dla=r/111320; dlo=dla/math.cos(lat*math.pi/180)
a=merc(lat-dla,lng-dlo); b=merc(lat+dla,lng+dlo)
u=f"https://hiking.waymarkedtrails.org/api/v1/list/by_area?bbox={int(a[0])},{int(a[1])},{int(b[0])},{int(b[1])}&limit=100"
d=json.load(urllib.request.urlopen(u,timeout=30))
res=d["results"];print("total",len(res))
for x in res: print(x.get("group"),x.get("linear"),x.get("name"),x.get("ref"))
PY
