#!/bin/bash
mkdir -p out; O=out/r.txt; : > $O
python3 - >> $O <<'PY'
import json, urllib.request
def get(u):
    return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"brume-probe"}),timeout=60))
for q in ["https://www.data.gouv.fr/api/1/datasets/?schema=PnX-SI/schema_randonnee&page_size=100",
          "https://www.data.gouv.fr/api/1/datasets/?q=randonn%C3%A9e%20itin%C3%A9raires&page_size=100&sort=-reuses"]:
    try:
        j=get(q); print("=== ",q, "total", j.get("total"))
        for d in j["data"]:
            res=[(r.get("format"), r.get("schema",{}).get("name") if r.get("schema") else "", (r.get("filesize") or 0)//1024, r["url"][:110]) for r in d["resources"]][:6]
            print("*", d["title"][:80], "|", (d.get("organization") or {}).get("name","")[:40], "|", d.get("slug"))
            for r in res: print("    ", r)
    except Exception as e: print("ERR", q, e)
for slug in ["departement-de-la-nievre-randonnees","itineraires-de-randonnee","itineraire-de-randonnees","randonnee-itineraires"]:
    try:
        d=get("https://www.data.gouv.fr/api/1/datasets/"+slug+"/"); print("### ",slug,d["title"],(d.get("organization") or {}).get("name"))
        for r in d["resources"][:8]: print("    ",r.get("format"),(r.get("filesize") or 0)//1024,r["url"][:140])
    except Exception as e: print("ERR",slug,e)
PY
