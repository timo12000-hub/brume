# Rassemble les circuits de randonnée publiés en données ouvertes (data.gouv.fr : départements, parcs, communes…)
# et les range en tuiles de 0,5° pour l'appli (branche « randos », lue via raw.githubusercontent.com).
# Licence des données : celle de chaque jeu (Licence Ouverte / ODbL) ; la source est gardée pour chaque rando.
import json, os, re, sys, math, hashlib, zipfile, io, tempfile, traceback, unicodedata, urllib.request, urllib.parse
from collections import defaultdict
import geopandas as gpd
from shapely.geometry import LineString, MultiLineString, mapping
from shapely.ops import linemerge, unary_union

OUT = sys.argv[1] if len(sys.argv) > 1 else "randos-out"
os.makedirs(OUT + "/t", exist_ok=True)
UA = {"User-Agent": "Brume-randos/1.0 (https://github.com/timo12000-hub/brume)"}
API = "https://www.data.gouv.fr/api/1/datasets/"
log = open(OUT + "/journal.txt", "w")
def P(*a):
    s = " ".join(str(x) for x in a); print(s); log.write(s + "\n"); log.flush()

def get(u, t=90):
    u = urllib.parse.quote(u, safe=":/?&=%#+,;@!$'()*[]~")      # adresses avec accents
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t).read()

# 1. jeux de données candidats
QUERIES = ["randonnée pédestre", "rando", "itinéraires pédestres", "circuits pédestres", "département randonnées", "randonnée", "randonnées", "PDIPR", "itinéraires de randonnée", "circuits de randonnée", "sentiers de randonnée",
           "boucles de randonnée", "promenade et randonnée", "petite randonnée", "chemins de randonnée", "balades", "sentiers pédestres", "geotrek"]
SKIP_T = re.compile(r"vtt|v[ée]lo|cyclo|[ée]questre|cheval|signal[ée]tique|poteaux?|balisage|points? d.int[ée]r[êe]t|\bd[ée]parts?\b|parkings?|panneaux|trail running|canoe|cano[ëe]|kayak|ski|raquette|motoris|4x4|quad|grande randonn[ée]e internationa", re.I)
seen = {}
for q in QUERIES:
    for page in range(1, 6):
        try:
            j = json.loads(get(API + "?" + urllib.parse.urlencode({"q": q, "page_size": 100, "page": page})))
        except Exception as e:
            P("liste", q, page, e); break
        for d in j.get("data", []):
            seen[d["id"]] = d
        if page * 100 >= j.get("total", 0): break
try:
    j = json.loads(get(API + "?schema=PnX-SI/schema_randonnee&page_size=100"))
    for d in j.get("data", []): seen[d["id"]] = d
except Exception as e: P("schema", e)
for slug in ["departement-de-la-nievre-randonnees"]:
    try:
        d = json.loads(get(API + slug + "/")); seen[d["id"]] = d
    except Exception as e: P("jeu", slug, e)
P("jeux trouvés", len(seen))

FMT_RANK = {"geojson": 0, "json": 1, "gpkg": 2, "zip": 3, "shp": 3, "kml": 4, "kmz": 5, "gpx": 6}
def pick(d):
    best = None
    for r in d.get("resources", []):
        f = (r.get("format") or "").lower().strip(".")
        if "shape" in f or f in ("shp zip", "zip shp"): f = "zip"
        u = r.get("url") or ""
        if f not in FMT_RANK:
            ext = u.split("?")[0].rsplit(".", 1)[-1].lower()
            f = ext if ext in FMT_RANK else None
        if not f: continue
        size = r.get("filesize") or 0
        if size and size > 120e6: continue
        if SKIP_T.search(r.get("title") or "") and not re.search(r"p[ée]destre|marche|randonn[ée]e p", r.get("title") or "", re.I): continue
        k = (FMT_RANK[f], -(1 if (r.get("schema") or {}).get("name") == "PnX-SI/schema_randonnee" else 0))
        if best is None or k < best[0]: best = (k, f, u, r)
    return best

NAME_COLS = ["nom_itineraire", "nom_itiner", "nom_itin", "name_fr", "titre_balade", "designatio", "sentier", "nom_circuit", "nom_boucle", "nom_parcours", "nom_rando", "nom_sentier", "nom_iti", "nomitineraire",
             "nom", "name", "libelle", "intitule", "titre", "nom_pr", "nom_du_circuit", "nom_de_l_itineraire", "designation", "lib_iti", "toponyme"]
PRAT_COLS = ["pratique", "type_pratique", "pratiques", "type", "activite", "mode", "usage", "type_iti", "categorie"]
DUR_COLS = ["duree", "durée", "duree_h", "temps", "duree_min"]
DIF_COLS = ["difficulte", "difficulté", "niveau", "diff"]
DESC_COLS = ["description", "presentation", "resume", "descriptif", "pitch", "presentation_courte"]
URL_COLS = ["url", "lien", "site_web", "lien_web", "url_fiche"]
BAD_PRAT = re.compile(r"vtt|v[ée]lo|cyclo|[ée]questre|cheval|ski|raquette|trail|moto|4x4|gravel|canoe|kayak|fluvial|nautique", re.I)
GENERIC = re.compile(r"^(randonn[ée]es?|rando|sentiers?|boucles?|circuits?|promenades?|balades?|chemins?|itin[ée]raires?|parcours|liaisons?|variantes?|tron[çc]ons?|pr|gr|grp|pdipr)( ?(p[ée]destres?|n°|no))?[\s\d°.\-–—()#a-z]{0,4}$", re.I)

def norm(s): return re.sub(r"[^a-z0-9]+", "", unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower())
def col(df, names):
    low = {norm(c): c for c in df.columns}
    for n in names:
        if norm(n) in low: return low[norm(n)]
    for n in names[:10]:
        for k, c in low.items():
            if k.startswith(norm(n)) and df[c].dtype == object: return c
    if names is NAME_COLS:
        for k, c in low.items():
            if k.startswith("nom") and not k.startswith(("nomcom", "nomdep", "nomepci", "nomreg")) and df[c].dtype == object: return c
    return None
def nice(s):
    s = re.sub(r"\s+", " ", str(s)).strip(" -–_")
    if s.isupper() and len(s) > 4:                     # « L-ETANG DE VILLEMENANT » -> « L'Etang de Villemenant »
        small = {"de", "du", "des", "la", "le", "les", "et", "en", "au", "aux", "sur", "sous", "par", "a", "à", "d", "l", "un", "une"}
        w = re.split(r"(\s+|-|')", s.lower())
        s = "".join(x if (x in small and i > 0) or not x.strip() or x in "-'" else x[:1].upper() + x[1:] for i, x in enumerate(w))
        s = re.sub(r"\b([LDld])-(?=\w)", r"\1'", s)
    return s[:110]

def from_records(data):
    """JSON « enregistrements » (Opendatasoft, listes d'objets, géométrie GeoJSON ou WKB hexadécimal) -> GeoDataFrame"""
    try: txt = data.decode("utf-8-sig")
    except UnicodeDecodeError: txt = data.decode("latin-1")
    j = json.loads(txt)
    if isinstance(j, dict):
        j = j.get("results") or j.get("records") or j.get("features") or j.get("data") or next((v for v in j.values() if isinstance(v, list) and v and isinstance(v[0], dict)), [])
    from shapely import wkb
    from shapely.geometry import shape
    feats, srid = [], None
    for o in j if isinstance(j, list) else []:
        if not isinstance(o, dict): continue
        o = o.get("fields", o)
        geo = o.get("geo_shape") or o.get("geometry") or o.get("geom") or o.get("shape") or o.get("the_geom")
        if isinstance(geo, dict) and geo.get("type") == "Feature": geo = geo.get("geometry")
        shp = None
        if isinstance(geo, dict) and "type" in geo:
            try: shp = shape(geo)
            except Exception: shp = None
        elif isinstance(geo, str) and re.fullmatch(r"[0-9A-Fa-f]{20,}", geo):
            try:
                b = bytes.fromhex(geo)
                if len(b) > 9 and (int.from_bytes(b[1:5], "little" if b[0] == 1 else "big") & 0x20000000):
                    srid = int.from_bytes(b[5:9], "little" if b[0] == 1 else "big")
                shp = wkb.loads(b)
            except Exception: shp = None
        if shp is None: continue
        props = {k: v for k, v in o.items() if not isinstance(v, (dict, list)) and k not in ("geometry", "geo_shape", "geom", "shape", "the_geom")}
        props["geometry"] = shp
        feats.append(props)
    if not feats: raise Exception("json sans géométrie")
    return gpd.GeoDataFrame(feats, geometry="geometry", crs=srid or 4326)

def read_any(f, url):
    if "/exports/json" in url: url = url.replace("/exports/json", "/exports/geojson"); f = "geojson"
    data = get(url, 240)
    tmp = tempfile.mkdtemp()
    if f in ("zip", "shp", "kmz") or data[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(data)); z.extractall(tmp)
        cands = []
        for root, _, files in os.walk(tmp):
            for fn in files:
                e = fn.rsplit(".", 1)[-1].lower()
                if e in ("shp", "geojson", "json", "gpkg", "kml"): cands.append(os.path.join(root, fn))
        frames = []
        for c in cands:
            if SKIP_T.search(os.path.basename(c)) and not re.search(r"pedestre|p[ée]destre", os.path.basename(c), re.I): continue
            try: frames.append(gpd.read_file(c))
            except Exception:
                try: frames.append(gpd.read_file(c, encoding="latin1"))
                except Exception as e: P("   lecture", os.path.basename(c), str(e)[:100])
        if not frames: raise Exception("rien de lisible dans le zip")
        import pandas as pd
        return gpd.GeoDataFrame(pd.concat([fr.to_crs(4326) if fr.crs else fr for fr in frames], ignore_index=True), crs=4326)
    path = os.path.join(tmp, "f." + ("geojson" if f in ("geojson", "json") else f))
    open(path, "wb").write(data)
    try: return gpd.read_file(path)
    except Exception as e:
        if f in ("json", "geojson"):
            try: return from_records(data)
            except Exception: pass
        try: return gpd.read_file(path, encoding="latin1")
        except Exception: raise e

routes = []
stats = []
for d in seen.values():
    title = d.get("title", "")
    org = (d.get("organization") or {}).get("name") or (d.get("owner") or {}).get("first_name", "") or ""
    if SKIP_T.search(title) and not re.search(r"p[ée]destre|marche", title, re.I): continue
    if not re.search(r"randonn|pdipr|promenade|sentier|circuit|boucle|balade|itin[ée]raire|parcours|chemin|rando", title, re.I): continue
    b = pick(d)
    if not b:
        P("aucun fichier lisible", title[:70], [(r.get("format"), (r.get("url") or "")[:90]) for r in d.get("resources", [])][:6]); continue
    _, f, url, res = b
    try:
        g = read_any(f, url)
    except Exception as e:
        P("ÉCHEC", title[:70], f, str(e)[:120]); continue
    try:
        if not isinstance(g, gpd.GeoDataFrame) or g._geometry_column_name not in g.columns:
            gc = [c for c in g.columns if str(g[c].dtype) == "geometry"]
            if not gc: P("pas de géométrie", title[:70]); continue
            g = gpd.GeoDataFrame(g, geometry=gc[0])
        if g.crs is None: g = g.set_crs(4326)
        g = g.to_crs(4326)
        g = g[g.geometry.notna() & g.geometry.geom_type.isin(["LineString", "MultiLineString"])]
        if not len(g): P("pas de lignes", title[:70]); continue
        nc, pc = col(g, NAME_COLS), col(g, PRAT_COLS)
        if not nc: P("pas de nom", title[:70], list(g.columns)[:15]); continue
        dc, fc, sc, uc = col(g, DUR_COLS), col(g, DIF_COLS), col(g, DESC_COLS), col(g, URL_COLS)
        if pc is not None:
            g = g[~g[pc].astype(str).str.contains(BAD_PRAT) | g[pc].astype(str).str.contains(r"p[ée]destre|marche|rando", case=False)]
        l93 = g.to_crs(2154)
        groups = defaultdict(list)
        for i, row in g.iterrows():
            nm = row[nc]
            if nm is None or (isinstance(nm, float) and math.isnan(nm)): continue
            groups[nice(nm)].append(i)
        n0 = 0
        page = "https://www.data.gouv.fr/datasets/" + d.get("slug", d["id"])
        is_osm = "openstreetmap" in title.lower()
        oc = col(g, ["osm_id", "id_osm", "osmid", "relation_id", "@id", "id"]) if is_osm else None
        if is_osm: P("   colonnes OSM", list(g.columns)[:25])
        for nm, idx in groups.items():
            if len(nm) < 4 or GENERIC.match(nm) or re.fullmatch(r"[\d\s.\-–—#n°]+", nm): continue
            geo = unary_union(list(g.loc[idx].geometry))
            if geo.geom_type == "MultiLineString": geo = linemerge(geo)
            ln = unary_union(list(l93.loc[idx].geometry)).length
            if not (1500 <= ln <= 40000): continue
            parts = list(geo.geoms) if geo.geom_type == "MultiLineString" else [geo]
            parts.sort(key=lambda p: -p.length)
            main = parts[0]
            if main.length * 1.0 < 0.55 * sum(p.length for p in parts): pass  # tracé morcelé : on garde quand même toutes les parties
            pts = []
            for p in parts[:6]:
                s = p.simplify(0.00018)
                pts.append([[round(c[1], 5), round(c[0], 5)] for c in s.coords])
            st = pts[0][0]; en = pts[0][-1]
            loop = math.hypot((st[0]-en[0]) * 111320, (st[1]-en[1]) * 111320 * math.cos(math.radians(st[0]))) < 500 and len(parts) <= 2
            row = g.loc[idx[0]]
            def val(c):
                if not c: return None
                v = row[c]
                if v is None or (isinstance(v, float) and math.isnan(v)): return None
                return str(v)[:300]
            rid = "d" + hashlib.sha1((d["id"] + nm).encode()).hexdigest()[:10]
            r = {"id": rid, "name": nm, "len": round(ln), "loop": loop, "start": st, "geom": pts, "src": "OpenStreetMap" if is_osm else (org or title[:60]), "page": page}
            if is_osm:
                nw = col(g, ["network"]); 
                if nw and val(nw): r["net"] = val(nw)[:4]
            if is_osm and oc:
                ov = re.sub(r"\D", "", str(row[oc]))
                if ov: r["url"] = "https://www.openstreetmap.org/relation/" + ov
            u = val(uc)
            if u and u.startswith("https://"): r["url"] = u
            if val(dc): r["dur"] = val(dc)[:30]
            if val(fc): r["dif"] = val(fc)[:30]
            if val(sc): r["desc"] = re.sub(r"<[^>]+>", " ", val(sc))[:280]
            routes.append(r); n0 += 1
        stats.append((n0, title[:70], org[:40], f))
        P("ok", n0, "|", title[:70], "|", org[:40], "|", f)
    except Exception as e:
        P("ERREUR", title[:70], traceback.format_exc()[-300:])

# doublons (même nom normalisé et départ à moins de 400 m) : on garde le plus récent jeu lu
keep = {}
for r in routes:
    k = norm(r["name"]) + ":" + str(round(r["start"][0], 2)) + ":" + str(round(r["start"][1], 2))
    keep[k] = r
routes = list(keep.values())
tiles = defaultdict(list)
for r in routes:
    tiles[f"{math.floor(r['start'][0]*2)}_{math.floor(r['start'][1]*2)}"].append(r)
for k, lst in tiles.items():
    json.dump(lst, open(f"{OUT}/t/{k}.json", "w"), ensure_ascii=False, separators=(",", ":"))
json.dump({"tuiles": {k: len(v) for k, v in tiles.items()}, "total": len(routes), "jeux": len([s for s in stats if s[0]])}, open(OUT + "/index.json", "w"), ensure_ascii=False)
P("TOTAL", len(routes), "randos dans", len(tiles), "tuiles, depuis", len([s for s in stats if s[0]]), "jeux de données")
for s in sorted(stats, reverse=True)[:80]: P("  ", s)
