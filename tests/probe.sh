#!/bin/bash
# sonde 3 : photos Wikimedia Commons autour d'Annecy
mkdir -p out
U='https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=45.8992%7C6.1294&ggsradius=2000&ggslimit=50&ggsnamespace=6&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=640'
curl -s -D out/h_commons.txt -A "BrumeProbe/1.0" -H "Origin: https://appassets.androidplatform.net" "$U" | head -c 3000 > out/b_commons.txt
curl -s -A "BrumeProbe/1.0" "https://fr.wikipedia.org/api/rest_v1/page/summary/Tour_Eiffel" | head -c 1500 > out/b_wiki.txt
