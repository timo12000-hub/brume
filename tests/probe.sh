#!/bin/bash
# sonde 6 : photos proches d'un vrai point de vue (Mont Veyrier, Annecy)
mkdir -p out
for r in 300 600; do
U="https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=45.9093%7C6.1749&ggsradius=$r&ggslimit=50&ggsnamespace=6&prop=imageinfo%7Ccoordinates&iiprop=size%7Cmime&colimit=max"
curl -s -A "BrumeProbe/1.0" "$U" | python3 -c "
import json,sys,math
d=json.load(sys.stdin); ps=list(d.get('query',{}).get('pages',{}).values())
def dist(a,b,c,e):
  R=6371000;t=math.pi/180;x=math.sin((c-a)*t/2)**2+math.cos(a*t)*math.cos(c*t)*math.sin((e-b)*t/2)**2;return 2*R*math.asin(math.sqrt(x))
ok=[p for p in ps if p.get('coordinates') and p.get('imageinfo') and p['imageinfo'][0]['width']>=800 and p['imageinfo'][0]['width']>=p['imageinfo'][0]['height']*1.1]
print('rayon $r :',len(ps),'fichiers,',len(ok),'paysages')
for p in ok[:6]:
  c=p['coordinates'][0]; print('  ',round(dist(45.9093,6.1749,c['lat'],c['lon'])),'m',p['title'][:70])
" >> out/photos.txt
done
