#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
python3 - >> $O <<'PY'
import json, math, urllib.request, concurrent.futures as cf
def merc(lat,lon):
    x=lon*20037508.34/180; y=math.log(math.tan((90+lat)*math.pi/360))/(math.pi/180)*20037508.34/180; return x,y
la0,la1,lo0,lo1=46.65,47.59,2.84,4.24
N=10; tiles=[]
for i in range(N):
  for j in range(N):
    a=merc(la0+(la1-la0)*i/N, lo0+(lo1-lo0)*j/N); b=merc(la0+(la1-la0)*(i+1)/N, lo0+(lo1-lo0)*(j+1)/N); tiles.append((a,b))
def get(t):
    a,b=t; u=f"https://hiking.waymarkedtrails.org/api/v1/list/by_area?bbox={round(a[0])},{round(a[1])},{round(b[0])},{round(b[1])}&limit=100"
    for k in range(3):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"brume-probe"}),timeout=40)).get("results",[])
        except Exception as e: err=e
    return []
allr={}; full=0
with cf.ThreadPoolExecutor(6) as ex:
  for res in ex.map(get,tiles):
    if len(res)>=100: full+=1
    for x in res: allr[x["id"]]=x
from collections import Counter
print("tuiles pleines",full,"total",len(allr)); print(Counter(x.get("group") for x in allr.values()))
named=[x for x in allr.values() if x.get("group") in ("LOC","REG") and x.get("name")]
print("LOC/REG nommees",len(named))
# details pour longueur
def det(x):
    try: return json.load(urllib.request.urlopen(f"https://hiking.waymarkedtrails.org/api/v1/details/relation/{x['id']}",timeout=40))
    except Exception: return None
ok=0; L=[]
with cf.ThreadPoolExecutor(8) as ex:
  for x,d in zip(named, ex.map(det,named)):
    if not d: continue
    ln=d.get("mapped_length") or d.get("official_length") or 0
    L.append(ln)
    if 3000<=ln<=25000: ok+=1
print("details",len(L),"entre 3 et 25 km",ok)
print([x["name"] for x in named[:40]])
PY
