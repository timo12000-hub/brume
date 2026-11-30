const fs = require("fs");
const bb = "48.84492,2.27411,48.87188,2.31489";
const parts = {
  vp:'node[tourism=viewpoint];', garden:'nwr[leisure=garden][name];', rose:'nwr["garden:type"=rose];', fountain:'node[amenity=fountain][name];',
  fall:'node[natural=waterfall];', picnic:'node[tourism=picnic_site];', pier:'nwr[man_made~"^(pier|lighthouse)$"];', bridge:'way[bridge][highway~"^(footway|pedestrian)$"][name];',
  locks:'nwr[love_locks=yes];', shops:'node[shop~"^(pastry|chocolate|confectionery|tea|florist|books)$"][name][!brand][!"brand:wikidata"];',
  ice:'node[amenity=ice_cream][name][!brand][!"brand:wikidata"];', cafe:'node[amenity=cafe][cuisine~"tea|crepe|ice_cream"][name][!brand][!"brand:wikidata"];',
  carousel:'nwr[attraction=carousel];', beach:'nwr[natural=beach][name];', hide:'node[leisure=bird_hide];', islet:'nwr[place=islet][name];', amour:'nwr[tourism=attraction][name~"amoureux|amour|baiser|cadenas",i];'
};
(async () => {
  let out = "";
  for (const srv of ["https://overpass.kumi.systems/api/interpreter","https://overpass.private.coffee/api/interpreter"]) for (const [k, p] of [["tout", Object.values(parts).join("")], ["bridge", parts.bridge], ["vp", parts.vp]]) {
    const q = `[out:json][timeout:14][bbox:${bb}];(${p});out center tags 400;`, t0 = Date.now();
    try { const r = await fetch(srv, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14) Brume", "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(40000) });
      const t = await r.text(); out += `${srv.slice(8,20)} ${k}: ${r.status} ${Date.now() - t0} ms ${r.ok ? JSON.parse(t).elements.length + " el" : t.slice(0, 200)}\n`;
    } catch (e) { out += `${srv.slice(8,20)} ${k}: erreur ${e.message} ${Date.now() - t0} ms\n`; }
  }
  fs.mkdirSync("out", { recursive: true }); fs.writeFileSync("out/r.txt", out);
})();
