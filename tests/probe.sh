#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
python3 - >> $O <<'PY'
import json, urllib.request
d=json.load(urllib.request.urlopen("https://www.data.gouv.fr/api/1/datasets/departement-de-la-nievre-randonnees/",timeout=60))
for r in d["resources"]:
    print("RES", r.get("format"), r.get("filesize"), r.get("title"), r["url"])
    try:
        b=urllib.request.urlopen(urllib.request.Request(r["url"],headers={"User-Agent":"brume-probe"}),timeout=90).read()
        print("  taille", len(b)); print("  debut", b[:900].decode("utf-8","replace").replace("\n"," "))
        try:
            j=json.loads(b); 
            if isinstance(j,list): print("  liste", len(j), "cles", list(j[0].keys())[:40] if j and isinstance(j[0],dict) else type(j[0]))
            elif isinstance(j,dict): print("  dict cles", list(j.keys())[:30])
        except Exception as e: print("  pas json", e)
    except Exception as e: print("  ERR", e)
PY
