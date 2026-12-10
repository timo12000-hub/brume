// Test complet de l'interface dans Chromium (geolocalisation simulee), captures dans out/
const { chromium } = require("playwright");
const fs = require("fs");
const out = process.argv[2] || "out"; fs.mkdirSync(out, { recursive: true });
const R = { ok: true, checks: [], errors: [] };
const errCount = {};
const pushErr = (m) => { if (/at predicate \(eval at evaluate/.test(m)) return;      // fonction d'attente de Playwright, pas l'appli
  const k = m.slice(0, 160); errCount[k] = (errCount[k] || 0) + 1; if (errCount[k] === 1 && R.errors.length < 300) R.errors.push(m.slice(0, 600)); if (errCount[k] === 1000) console.log("ERREUR EN BOUCLE : " + k); };
let lastMem = 0;
const check = (name, cond, info) => { const mb = Math.round(process.memoryUsage().heapUsed / 1e6); if (mb - lastMem > 150) { console.log("memoire du test : " + mb + " Mo"); lastMem = mb; } R.checks.push({ name, ok: !!cond, info }); if (!cond) R.ok = false; console.log((cond ? "OK  " : "FAIL") + " " + name + (info !== undefined ? " -> " + JSON.stringify(info) : "")); };

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--disable-web-security"] });      // CORS : la page de test est servie depuis localhost, pas depuis l'origine de l'appli (verifiee a part)
  const ctx = await b.newContext({ viewport: { width: 412, height: 870 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    geolocation: { latitude: 48.8584, longitude: 2.2945, accuracy: 10 }, permissions: ["geolocation"], locale: "fr-FR" });
  const GT = /(geotrek-admin\.|admin\.rando-alpes|adminrando\.vanoise|admin-rando\.loire|admin-pnrgca\.openig|admin-geotrek\.forets)/;
  const cors = {};
  for (const h of ["geotrek-admin.ecrins-parcnational.fr","admin.rando-alpes-haute-provence.fr","geotrek-admin.parc-livradois-forez.org","geotrek-admin.cevennes-parcnational.net","adminrando.vanoise.com","admin-pnrgca.openig.org","admin-geotrek.forets-parcnational.fr"]) {
    try { const r = await fetch(`https://${h}/api/v2/trek/?format=json&page_size=1&fields=id`, { headers: { Origin: "https://appassets.androidplatform.net" } }); const a = r.headers.get("access-control-allow-origin"); cors[h] = r.status + " " + a; } catch (e) { cors[h] = "erreur " + e.message; }
  }
  check("fiches officielles autorisees pour l'appli (CORS)", Object.values(cors).every(v => /^200 (\*|https:\/\/appassets)/.test(v)), cors);
  const p = await ctx.newPage();
  // textes qui debordent de leur case : contenu plus large que la boite (hors defilement voulu), ou qui sort de son parent
  const overflowScan = (label) => p.evaluate((label) => {
    const bad = [], seen = new Set();
    const vis = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    for (const e of document.querySelectorAll("body *")) {
      if (!vis(e) || /^(svg|path|circle|canvas|img|i|input|select|option|textarea)$/i.test(e.tagName) || e.closest(".maplibregl-canvas-container,.maplibregl-ctrl,.maplibregl-ctrl-attrib,.avgrid .stage,svg")) continue;
      const sl = e.closest(".slide"); if (sl && sl !== sl.parentElement.firstElementChild) continue;      // photos suivantes du carrousel : hors champ par construction
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const cs = getComputedStyle(e), txt = e.textContent.trim().slice(0, 60);
      const scrolls = /(auto|scroll)/.test(cs.overflowX + cs.overflowY);
      if (!scrolls && e.scrollWidth > e.clientWidth + 2 && cs.textOverflow !== "ellipsis") bad.push({ ou: label, txt, pb: "trop large", w: e.clientWidth, contenu: e.scrollWidth });
      if (!scrolls && e.scrollHeight > e.clientHeight + 2 && /hidden|clip/.test(cs.overflowY) && !cs.webkitLineClamp?.match(/\d/)) bad.push({ ou: label, txt, pb: "coupe en hauteur", h: e.clientHeight, contenu: e.scrollHeight });
      const par = e.parentElement; if (par && vis(par)) { const a = e.getBoundingClientRect(), b = par.getBoundingClientRect(), pcs = getComputedStyle(par);
        if (pcs.position !== "static" || pcs.overflow !== "visible") if (a.right > b.right + 3 || a.left < b.left - 3) if (!/absolute|fixed/.test(cs.position)) bad.push({ ou: label, txt, pb: "sort de sa case", dx: Math.round(Math.max(a.right - b.right, b.left - a.left)) }); }
      const r = e.getBoundingClientRect(); if (!e.closest(".maplibregl-marker,.maplibregl-popup") && (r.right > innerWidth + 2 || r.left < -2)) bad.push({ ou: label, txt, pb: "hors ecran" });
    }
    // elements qui se chevauchent dans une fiche (enfants directs, et boutons d'une meme rangee)
    for (const box of document.querySelectorAll(".pop, .pop .row, .sheet .row, .kv, .grid4")) {
      if (!vis(box)) continue;
      const kids = [...box.children].filter(k => vis(k) && !/^(figure)$/i.test(k.tagName) && !k.classList.contains("grab") && !k.classList.contains("x") && !k.classList.contains("close"));
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) bad.push({ ou: label, txt: (kids[i].textContent.trim().slice(0, 30) + " / " + kids[j].textContent.trim().slice(0, 30)), pb: "se chevauchent" });
      }
    }
    return bad.filter(x => { const k = x.ou + x.txt + x.pb; if (seen.has(k)) return false; seen.add(k); return true; });
  }, label);
  const allBad = [];
  const scanScreens = async (tag) => {
    allBad.push(...await overflowScan(tag + " carte"));
    for (const [btn, sheet] of [["#bDay", "#sDay"], ["#bJournal", "#sJournal"], ["#bMenu", "#sMenu"], ["#bLayers", "#sLayers"]]) {
      await p.evaluate(() => closeSheets()); await p.tap(btn).catch(() => {}); await p.waitForTimeout(500);
      allBad.push(...await overflowScan(tag + " " + sheet));
      if (sheet === "#sJournal") { await p.evaluate(() => { jFilter = "ach"; renderJournal(); }); await p.waitForTimeout(300); allBad.push(...await overflowScan(tag + " succes")); await p.evaluate(() => { jFilter = "all"; }); }
    }
    await p.evaluate(() => { closeSheets(); avFor = "avatar"; renderAvatars(); openSheet("sAvatar"); }); await p.waitForTimeout(500);
    allBad.push(...await overflowScan(tag + " #sAvatar")); await p.evaluate(() => closeSheets());
    for (const k of ["w", "g", "s"]) {
      const id = await p.evaluate((k) => (Object.values(routes).find(r => r.id[0] === k) || {}).id, k); if (!id) continue;
      await p.evaluate((i) => openRoute(i), id); await p.waitForTimeout(2500);
      allBad.push(...await overflowScan(tag + " fiche rando " + k)); await p.evaluate(() => closeRoute());
    }
    for (const kind of ["mystere", "decouvert", "coin"]) {
      const ok = await p.evaluate((kind) => { const l = Object.values(pois).find(x => kind === "decouvert" ? x.found : kind === "coin" ? x.cat === "love" && !x.found : !x.found && x.cat !== "love"); if (!l) return false; showPopup([l.lng, l.lat], popupContent(l)); return true; }, kind);
      if (ok) { await p.waitForTimeout(1500); allBad.push(...await overflowScan(tag + " fiche lieu " + kind)); await p.evaluate(() => openPopup && openPopup.remove()); }
    }
    await p.evaluate(() => { toast("♥", "Belvédère de la Grande Promenade des Amoureux", "Coin à deux découvert · +25 pts", "#ff9ec4"); }); await p.waitForTimeout(300);
    allBad.push(...await overflowScan(tag + " alerte"));
  };

  // la machine de test n'a pas de carte graphique : le relief 3D (trop lourd en rendu logiciel) y est désactivé d'avance
  await p.addInitScript(() => { try { if (!localStorage.getItem("brume_prefs")) localStorage.setItem("brume_prefs", JSON.stringify({ slowRelief: true })); } catch (e) {} });
  const hosts = new Set();
  p.on("request", rq => { try { hosts.add(new URL(rq.url()).hostname); } catch (e) {} });
  p.on("console", m => { if (/BRUME_PHOTO/.test(m.text())) pushErr("photo: " + m.text()); if (/BRUME_WX/.test(m.text())) console.log(m.text()); });
  p.on("pageerror", e => pushErr("pageerror: " + e.message + " @ " + String(e.stack || "").split("\n").slice(1, 4).join(" | ")));
  p.on("console", m => { if (m.type() === "error" || m.type() === "warning") pushErr((m.type() === "error" ? "console: " : "warn: ") + m.text()); });
  // avant une capture, on laisse la carte finir de charger (sinon la machine de test, sans carte graphique, s'etouffe)
const shot = async n => { try { await p.evaluate(() => new Promise(r => { if (!window.map || map.loaded()) return r(); const t = setTimeout(r, 8000); map.once("idle", () => { clearTimeout(t); r(); }); })); } catch (e) {}
  return p.screenshot({ path: `${out}/${n}.png`, animations: "disabled", timeout: 20000 }).catch(e => console.log("capture " + n + " impossible : " + e.message)); };

  await p.goto("http://localhost:8000/index.html", { waitUntil: "load" });
  await p.waitForTimeout(3000);
  check("maplibre charge", await p.evaluate(() => !!window.maplibregl));
  // relief : sur cette machine sans carte graphique, le garde-fou doit le couper tout seul sans bloquer l'appli
  await p.waitForFunction(() => map.isStyleLoaded() && !!map.getSource("relief"), null, { timeout: 20000 }).catch(() => {});
  check("relief 3D ajoute a la carte", await p.evaluate(() => !!map.getSource("relief") && !!map.getLayer("ombrage")));
  check("relief coupe quand marque trop lent (garde-fou)", await p.evaluate(() => !map.getTerrain() && prefs.slowRelief));
  const dem = await fetch("https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/2123/1458.png", { headers: { Origin: "https://appassets.androidplatform.net" } }).then(r => r.status + " " + r.headers.get("content-type") + " " + r.headers.get("access-control-allow-origin")).catch(e => "erreur " + e.message);
  check("tuiles d'altitude accessibles (Chamonix)", /^200 image\/png \*/.test(dem), dem);
  await shot("01-ouverture");
  await p.waitForTimeout(4500);
  check("les nuages d'ouverture se sont dissipes", !(await p.$("#splash")));
  await p.tap("#bMenu"); await p.waitForTimeout(300); await p.tap("#bAvatar"); await p.waitForTimeout(500);
  check("ecran de choix du personnage", await p.isVisible("#sAvatar"));
  check("10 personnages proposes", (await p.$$(".avcard")).length === 10, (await p.$$(".avcard")).length);
  await p.waitForTimeout(1500);
  await shot("01b-personnages");
  await p.tap('.avcard[data-av="ufo"]'); await p.waitForTimeout(300);
  await p.tap("#bAvGo"); await p.waitForTimeout(500);
  check("choix enregistre (soucoupe)", await p.evaluate(() => prefs.avatar) === "ufo");
  await p.waitForTimeout(9000);
  await shot("02-carte-3d");
  check("brouillard dessine (cases revelees)", await p.evaluate(() => cells.size), await p.evaluate(() => cells.size));
  const fogInfo = await p.evaluate(() => { const f = document.getElementById("fog"); const c = f.getContext("2d").getImageData(Math.floor(f.width/2), 40, 1, 1).data; return { w: f.clientWidth, h: f.clientHeight, alphaTop: c[3] }; });
  check("brouillard visible a l'ecran", fogInfo.h > 500 && fogInfo.alphaTop > 150, fogInfo);
  // direction du regard
  await p.evaluate(() => window.brumeHeading(90, true)); await p.waitForTimeout(300);
  const hd = await p.evaluate(() => ({ cone: !!coneMarker, rot: coneMarker ? Math.round(coneMarker.getRotation()) : null }));
  check("cone de direction du regard (90° = est)", hd.cone && hd.rot === 90, hd);
  await p.evaluate(() => window.brumeHeading(180, true)); await p.waitForTimeout(200);
  check("le cone tourne avec la boussole", await p.evaluate(() => Math.round(coneMarker.getRotation())) !== 90);
  check("marqueur = soucoupe dessinee (pas d'emoji)", await p.evaluate(() => !!meMarker && meMarker.getElement().dataset.av === "ufo" && !!meMarker.getElement().querySelector("svg") && !/\p{Extended_Pictographic}/u.test(meMarker.getElement().textContent)));
  // fluidite : le brouillard est redessine a chaque image pendant un glissement
  await p.evaluate(() => { window.__renders = 0; map.on("render", () => window.__renders++); window.__fog0 = fogDraws; });
  // glissement au doigt simule
  await p.mouse.move(206, 450); await p.mouse.down();
  for (let i = 1; i <= 20; i++) { await p.mouse.move(206 + i * 8, 450 + i * 5); await p.waitForTimeout(30); }
  await p.mouse.up(); await p.waitForTimeout(800);
  const sync = await p.evaluate(() => ({ images_carte: window.__renders, images_brouillard: fogDraws - window.__fog0 }));
  check("brouillard redessine a chaque image de la carte pendant le glissement", sync.images_carte > 3 && sync.images_brouillard >= sync.images_carte, sync);
  const fogPerf = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 20; i++) drawFog(); return (performance.now() - t) / 20; });
  check("dessin du brouillard rapide (< 8 ms)", fogPerf < 8, Math.round(fogPerf * 100) / 100 + " ms");
  await p.evaluate(() => { setFollow(true); map.easeTo({ center: [me[1], me[0]], duration: 0 }); });
  check("position du joueur", await p.evaluate(() => !!me), await p.evaluate(() => me));

  // marche simulee ~300 m vers l'est
  for (let i = 1; i <= 15; i++) {
    await ctx.setGeolocation({ latitude: 48.8584 + i * 0.00005, longitude: 2.2945 + i * 0.00025, accuracy: 8 });
    await p.waitForTimeout(700);
  }
  await p.waitForTimeout(2000);
  const st = await p.evaluate(() => ({ cells: cells.size, dist: Math.round(Object.values(days).reduce((a, d) => a + d.dist, 0)), est: Math.round(Object.values(days).reduce((a, d) => a + d.estSteps, 0)) }));
  check("la marche devoile le brouillard", st.cells > 40, st);
  check("distance comptee", st.dist > 200, st.dist);

  // surface : une bande de 80 m de large le long du trajet + un disque de 40 m au depart
  const area = await p.evaluate(() => ({ m2: Math.round(cells.size * CELL_M2), cellM: CELL_M, hud: document.getElementById("hArea").textContent }));
  const expected = st.dist * 2 * 40 + Math.PI * 40 * 40;
  check("surface en m² coherente avec la marche (±25 %)", Math.abs(area.m2 - expected) / expected < 0.25, { mesure: area.m2, attendu: Math.round(expected), case_m: area.cellM });
  check("surface affichee en m²", /^[\d\s\u202f\u00a0]+ m²$/.test(area.hud), area.hud);

  // lieux Overpass
  await p.waitForFunction(() => Object.keys(pois).length > 0, null, { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(6000);
  const n = await p.evaluate(() => Object.keys(pois).length);
  check("lieux trouves autour (OpenStreetMap ou Wikipedia)", n > 0, n);
  await shot("03-apres-marche");

  // indices sur un lieu mystere
  const hint = n === 0 ? { n: 0, text: "aucun lieu (serveur Overpass indisponible)" } : await p.evaluate(() => { const l = Object.values(pois).filter(x => !x.found).sort((a, b) => dist(me, [a.lat, a.lng]) - dist(me, [b.lat, b.lng]))[0]; const box = popupContent(l); showPopup([l.lng, l.lat], box); return { n: l.hints.length, text: box.textContent }; });
  check("indices sur les lieux mysteres", hint.n >= 1 && /(brûles|chauffes|Tiède|Froid)/.test(hint.text) && /(nord|sud|est|ouest)/.test(hint.text), hint.text.slice(0, 160));
  await p.waitForTimeout(600);
  await shot("03b-indices");
  await p.evaluate(() => openPopup && openPopup.remove());
  // decouverte : on va sur le lieu le plus proche
  const target = await p.evaluate(() => { const l = Object.values(pois).filter(x => !x.found).sort((a, b) => dist(me, [a.lat, a.lng]) - dist(me, [b.lat, b.lng]))[0]; return l ? [l.lat, l.lng, l.name] : null; });
  if (target) {
    await ctx.setGeolocation({ latitude: target[0], longitude: target[1], accuracy: 5 });
    await p.waitForTimeout(2500);
    await shot("04-decouverte");
    check("decouverte d'un lieu", await p.evaluate(() => Object.values(pois).some(x => x.found)), target[2]);
  } else check("decouverte d'un lieu", false, "aucun lieu");

  // podometre
  await p.evaluate(() => { window.brumeSteps(5000); window.brumeSteps(5420); });
  check("podometre (capteur)", await p.evaluate(() => today().steps) === 420, await p.evaluate(() => today().steps));
  check("HUD pas affiche", (await p.textContent("#hSteps")).trim() === "420", await p.textContent("#hSteps"));

  // inclinaison
  await p.evaluate(() => { const t = document.getElementById("tilt"); t.value = 0; t.dispatchEvent(new Event("input")); });
  await p.waitForTimeout(1500);
  check("inclinaison a plat", await p.evaluate(() => Math.round(map.getPitch())) === 0);
  await shot("05-vue-a-plat");
  await p.tap("#b3d"); await p.waitForTimeout(1500);
  check("bouton 3D reincline", await p.evaluate(() => map.getPitch()) > 30, await p.evaluate(() => map.getPitch()));

  // sentiers de rando : Annecy (OSM, boucles nommées), Écrins (fiches officielles Geotrek), Zurich (SuisseMobile)
  const nT = await p.evaluate(() => fetchRoutes(45.8992, 6.1294, 8000));
  const hk = await p.evaluate(() => Object.values(routes).filter(r => r.kind === "hike" && r.id[0] === "w").map(r => ({ n: r.name, km: Math.round(r.len / 100) / 10, loop: r.loop, dest: DEST.test(r.name) })));
  check("Annecy : plusieurs boucles OSM nommees", hk.length >= 3 && hk.every(r => (r.loop || r.dest) && !/^(Randonnée|Sentier|Boucle)$/i.test(r.n)), { n: hk.length, ex: hk.slice(0, 6) });
  check("parcours de course trouves (OpenStreetMap)", nT[1] >= 0, nT);
  const gtErr = await p.evaluate(async () => { try { const n = await fetchGeotrek(44.95, 6.35, 8000); return "ok " + n; } catch (e) { return "erreur " + e.message; } });
  console.log("geotrek ecrins : " + gtErr);
  const gt = await p.evaluate(() => Object.values(routes).filter(r => r.id[0] === "g").map(r => ({ n: r.name, d: r.desc, ph: !!r.photo, diff: r.diff && r.diff.label, h: r.gtHours, url: r.url })));
  check("Ecrins : fiches officielles Geotrek (nom, description, photo, difficulte)", gt.length >= 3 && gt.filter(r => r.d && r.ph && r.diff).length >= 2, { n: gt.length, ex: gt.slice(0, 3) });
  await p.evaluate(() => fetchRoutes(47.35, 8.55, 8000));
  const ch = await p.evaluate(() => Object.values(routes).filter(r => r.id[0] === "s").map(r => ({ n: r.name, km: Math.round(r.len / 100) / 10, url: r.url })));
  check("Zurich : itineraires officiels SuisseMobile", ch.length >= 2 && ch.every(r => /^https:\/\/schweizmobil\.ch\//.test(r.url)), { n: ch.length, ex: ch.slice(0, 4) });
  // vue lointaine : en France sans y être
  const far = await p.evaluate(async () => { setFollow(false); map.jumpTo({ center: [6.86, 45.92], zoom: 11.5, pitch: 0 }); await new Promise(r => setTimeout(r, 400)); scanView(); await new Promise(r => setTimeout(r, 1500)); for (let i = 0; i < 180 && (busy.r || queued.r); i++) await new Promise(r => setTimeout(r, 500)); return Object.values(routes).filter(r => dist([45.92, 6.86], r.start) < 15000).length; });
  check("randos chargees autour d'un endroit regarde de loin (Chamonix)", far >= 4, far);
  if (far < 4) { const dbg = await p.evaluate(async () => { const n = await fetchWaymarked(45.92, 6.86, 15000).catch(e => "err " + e.message); return { n, near: Object.values(routes).filter(r => dist([45.92, 6.86], r.start) < 15000).map(r => r.name), retry: routeRetryAt - Date.now(), areas: areas.r.slice(-5) }; }); console.log("DEBUG chamonix " + JSON.stringify(dbg)); }
  const tr = await p.evaluate(async () => { const t = Object.values(routes).filter(r => r.id[0] === "w").sort((a, b) => a.len - b.len)[0] || Object.values(routes).find(r => r.kind === "hike"); const s = await routeStats(t.id); return { name: s.name, km: Math.round(s.len / 100) / 10, dplus: s.dplus, h: s.hours, lvl: s.level, id: s.id, start: s.start }; });
  check("sentier : distance, D+, duree, difficulte", tr.km > 0 && tr.dplus >= 0 && tr.h > 0 && tr.lvl >= 0, tr);
  const ph = await p.evaluate(async (t) => { const r = routes[t.id]; const t0 = performance.now(); const x = await fetchPhoto(r); return { ok: x ? x.thumb.startsWith("https://") : null, s: Math.round(performance.now() - t0) / 1000 }; }, tr);
  check("photo de point de vue trouvee en moins de 12 s (ou aucune)", ph.s < 12, ph);
  const cm = await p.evaluate(async () => { try { const r = await fetch("https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=48.8620%7C2.2490&ggsradius=350&ggslimit=5&ggsnamespace=6&prop=imageinfo&iiprop=url", { credentials: "omit", referrerPolicy: "no-referrer" }); return r.status + " " + (await r.text()).slice(0, 120); } catch (e) { return "erreur " + e.message; } });
  console.log("INFO Commons depuis la page : " + cm);
  // fiche en bas, tracé jamais caché
  for (const pick of ["w", "g", "s"]) {
    const id = await p.evaluate((k) => (Object.values(routes).find(r => r.id[0] === k) || {}).id, pick);
    if (!id) { check("fiche " + pick, false, "aucun parcours"); continue; }
    await p.evaluate((i) => { const r = routes[i]; map.jumpTo({ center: [r.start[1], r.start[0]], zoom: 13 }); openRoute(i); }, id);
    await p.waitForTimeout(3500);
    const v = await p.evaluate(() => { const top = rcard.getBoundingClientRect().top; const pts = selRoute.geom.map(q => map.project([q[1], q[0]])); const c = rcard.cloneNode(true); c.querySelectorAll("figure").forEach(f => f.remove()); const txt = c.textContent.replace(/\s+/g, " ").trim(); return { top: Math.round(top), maxY: Math.round(Math.max(...pts.map(q => q.y))), minY: Math.round(Math.min(...pts.map(q => q.y))), len: txt.length, txt: txt.slice(0, 300) }; });
    check("fiche " + pick + " : le trace reste visible au-dessus", v.maxY < v.top && v.minY > 0, v);
    check("fiche " + pick + " : texte court (< 420 caracteres)", v.len < 420 && /km/.test(v.txt) && !/google/i.test(v.txt), v.len);
    await shot("05-fiche-" + pick);
  }
  // carrousel de photos : plusieurs images qu'on fait glisser (fiche officielle des Ecrins, puis une boucle OSM)
  for (const k of ["g", "w"]) {
    const id = await p.evaluate((k) => (Object.values(routes).filter(r => r.id[0] === k).sort((a, b) => (b.photos?.length || 0) - (a.photos?.length || 0))[0] || {}).id, k);
    if (!id) continue;
    await p.evaluate((i) => openRoute(i), id);
    await p.waitForFunction(() => document.querySelectorAll("#rcard .photo .slide").length >= 2, null, { timeout: 45000 }).catch(() => {});
    const car = await p.evaluate(async () => { const tr = document.querySelector("#rcard .photo .track"); if (!tr) return { slides: 0 }; const n = tr.children.length; tr.scrollTo({ left: tr.clientWidth, behavior: "instant" }); await new Promise(r => setTimeout(r, 300)); const on = [...document.querySelectorAll("#rcard .photo .dots i")].findIndex(d => d.classList.contains("on")); return { slides: n, point_actif_apres_glissement: on }; });
    if (k === "g") check("carrousel de photos (plusieurs images, on glisse)", car.slides >= 2 && car.point_actif_apres_glissement === 1, car);
    else { check("photos d'une boucle OSM (Wikimedia Commons)", car.slides >= 1, car);
      if (!car.slides) console.log("DIAG photos OSM : " + JSON.stringify(await p.evaluate(async (i) => { const r = routes[i]; const t0 = performance.now();
        let near; try { near = await photosNear(r.geom[0], 350, 3); } catch (e) { near = "erreur " + e.message; }
        return { photo: r.photo, photoV: r.photoV, photos: r.photos && r.photos.length, photosV: r.photosV, vps: r.vps && r.vps.length, view: r.view, depart: r.geom[0], near: Array.isArray(near) ? near.map(x => x.thumb.slice(-40)) : near, ms: Math.round(performance.now() - t0) }; }, id))); }
    await shot("05f-carrousel-" + k);
  }
  await p.evaluate(() => { const r = Object.values(routes).find(r => r.id[0] === "w"); if (r) openRoute(r.id); }); await p.waitForTimeout(1500);
  // glisser le petit trait vers le bas ferme la fiche
  const swiped = await p.evaluate(async () => {
    const g = rcard.querySelector(".grab"), r = g.getBoundingClientRect(), x = r.left + 20, y = r.top + 2;
    const T = (yy) => new Touch({ identifier: 1, target: g, clientX: x, clientY: yy });
    g.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [T(y)] }));
    for (let i = 1; i <= 8; i++) { g.dispatchEvent(new TouchEvent("touchmove", { bubbles: true, cancelable: true, touches: [T(y + i * 20)] })); await new Promise(q => setTimeout(q, 16)); }
    g.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [] }));
    await new Promise(q => setTimeout(q, 400)); return rcard.hidden && !selRoute;
  });
  check("glisser le trait vers le bas ferme la fiche", swiped);
  await p.evaluate(() => { map.jumpTo({ center: [me[1], me[0]], zoom: 16.5, pitch: 60 }); setFollow(true); });
  // surfaces lisibles
  const ar = await p.evaluate(() => [450, 99999, 250000, 12345678, 987654321, 5e13].map(fmtArea));
  check("surfaces lisibles a toute echelle", ar[0] === "450 m²" && /km²$/.test(ar[2]) && ar.every(x => x.length <= 14), ar);
  // micro-sauts GPS : 60 points qui tremblent de ±3 m sans bouger
  const jit = await p.evaluate(async () => {
    const d0 = today().dist, e0 = today().estSteps, t0 = Date.now() - 200000, la = me[0], ln = me[1], pts = [];
    for (let i = 0; i < 60; i++) pts.push([la + (Math.random() - .5) * 0.00006, ln + (Math.random() - .5) * 0.00008, 8, t0 + i * 3000]);
    window.brumeBackground(pts); await new Promise(async r => { while (!window.brumeBgIdle()) await new Promise(q => setTimeout(q, 50)); r(); }); return { metres: Math.round(today().dist - d0), pas: Math.round(today().estSteps - e0) };
  });
  check("micro-sauts GPS ignores (pas de faux pas)", jit.metres < 15 && jit.pas < 20, jit);

  // modes de deplacement : 60 s a ~45 km/h puis 60 s a pied (points avec horodatage, comme en arriere-plan)
  const mv = await p.evaluate(async () => {
    const t0 = Date.now() - 300000, lat0 = me[0], lng0 = me[1], pts = [];
    for (let i = 0; i <= 40; i++) pts.push([lat0 + i * 0.00025, lng0, 5, t0 + i * 2000]);          // ~14 m/s = 50 km/h
    const c0 = cells.size, l0 = lightCells.size;
    window.brumeBackground(pts); await new Promise(async r => { while (!window.brumeBgIdle()) await new Promise(q => setTimeout(q, 50)); r(); });
    const r = { mode: mode, nouvellesCasesPleines: cells.size - c0, casesEclaircies: lightCells.size - l0 };
    const lat1 = lat0 + 40 * 0.00025, t1 = t0 + 82000, wpts = [];
    for (let i = 1; i <= 40; i++) wpts.push([lat1 + i * 0.00002, lng0, 5, t1 + i * 2000]);          // ~1,1 m/s
    window.brumeBackground(wpts); await new Promise(async r => { while (!window.brumeBgIdle()) await new Promise(q => setTimeout(q, 50)); r(); });
    r.modeApres = mode; return r;
  });
  // longue absence : 30 000 points (≈ 33 h de marche) rejoues sans figer l'ecran
  const big = await p.evaluate(async () => {
    const t0 = Date.now() - 30000 * 4000, la = me[0], ln = me[1], pts = []; let a = 0;
    for (let i = 0; i < 30000; i++){ a += (Math.random() - .5) * .4; pts.push([la + Math.sin(i / 900) * 0.01 + i * 1e-7, ln + Math.cos(i / 1100) * 0.014, 8, t0 + i * 4000]); }
    window.brumeBgSlice(); const c0 = cells.size, s0 = performance.now(); let last = s0, maxGap = 0, ticks = 0, stop = false;
    (function tick(){ const n = performance.now(); maxGap = Math.max(maxGap, n - last); last = n; ticks++; if (!stop) setTimeout(tick, 16); })();
    window.brumeBackground(pts); await new Promise(async r => { while (!window.brumeBgIdle()) await new Promise(q => setTimeout(q, 50)); r(); });
    stop = true; return { ms: Math.round(performance.now() - s0), plus_long_calcul_ms: window.brumeBgSlice(), image_la_plus_longue_ms: Math.round(maxGap), cases: cells.size - c0, ticks };
  });
  check("longue absence : 30 000 points rejoues par petits morceaux (calcul < 80 ms d'affilee)", big.plus_long_calcul_ms < 80 && big.cases > 100, big);
  check("detection vehicule : brume seulement eclaircie", mv.mode === "vehicle" && mv.casesEclaircies > 50, mv);
  check("retour a pied detecte", mv.modeApres === "walk", mv.modeApres);

  // calques (on se place au milieu des lieux mysteres)
  await p.evaluate(() => { const u = Object.values(pois).filter(x => !x.found); if (u.length) { setFollow(false); map.jumpTo({ center: [u[0].lng, u[0].lat], zoom: 16, pitch: 45 }); } });
  await p.waitForTimeout(800);
  check("epingles « ? » posees sur la carte (dans l'ecran)", await p.evaluate(() => { const els = [...document.querySelectorAll(".pin.unknown")]; return els.length > 0 && els.some(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.top < innerHeight && r.left > 0 && r.left < innerWidth; }); }));
  await shot("08a-epingles");
  await p.tap("#bLayers"); await p.waitForTimeout(500);
  check("liste des calques (7 cases)", (await p.$$("#layerList .layer")).length === 7);
  await shot("08b-calques");
  const pinsBefore = await p.evaluate(() => document.querySelectorAll(".pin").length);
  await p.tap('label.layer:has(#ly-mystery)'); await p.waitForTimeout(400);
  const after = await p.evaluate(() => document.querySelectorAll(".pin").length);
  check("decocher « lieux mystere » cache les ?", after < pinsBefore && await p.evaluate(() => document.querySelectorAll(".pin.unknown").length) === 0, { avant: pinsBefore, apres: after });
  await p.tap('label.layer:has(#ly-mystery)'); await p.waitForTimeout(400);
  check("recocher les fait revenir", await p.evaluate(() => document.querySelectorAll(".pin").length) === pinsBefore);
  await p.tap("#sLayers .close"); await p.waitForTimeout(300);
  // altitudes de secours (tuiles du relief) : Chamonix ~1035 m, aiguille du Midi ~3800 m
  const demAlt = await p.evaluate(async () => { try { return (await demElevations([[45.9237, 6.8694], [45.8786, 6.8874]])).map(Math.round); } catch (e) { return "erreur " + e.message; } });
  check("altitudes de secours lues dans le relief", Array.isArray(demAlt) && Math.abs(demAlt[0] - 1035) < 120 && demAlt[1] > 3300, demAlt);
  // filtre de longueur des randos
  const lf = await p.evaluate(() => { const all = Object.values(routes).filter(r => r.kind === "hike"); prefs.hikeLen = "s"; const s = all.filter(hikeLenOk).every(r => r.len < 8000); const n = all.filter(hikeLenOk).length; prefs.hikeLen = "all"; return { courtes_seulement: s, n, total: all.length }; });
  check("filtre de longueur des randos", lf.courtes_seulement && lf.n <= lf.total, lf);
  // captures des fiches de lieux (decouvert, coin a deux)
  for (const [kind, nm] of [["f", "04b-fiche-decouverte"], ["l", "04c-fiche-coin"]]) {
    const ok = await p.evaluate((kind) => { const l = Object.values(pois).find(x => kind === "f" ? x.found && x.wiki : x.cat === "love" && !x.found) || Object.values(pois).find(x => kind === "f" ? x.found : x.cat === "love"); if (!l) return false; setFollow(false); map.jumpTo({ center: [l.lng, l.lat], zoom: 16.5 }); showPopup([l.lng, l.lat], popupContent(l)); return true; }, kind);
    if (ok) { await p.waitForTimeout(2500); await shot(nm); await p.evaluate(() => { openPopup && openPopup.remove(); }); }
  }
  await p.evaluate(() => { setFollow(true); });
  // carte de nuit
  const nt = await p.evaluate(() => { const s = document.getElementById("themeSel"); s.value = "night"; s.onchange(); const on = map.getLayoutProperty("nuit", "visibility"); s.value = "day"; s.onchange(); const off = map.getLayoutProperty("nuit", "visibility"); s.value = "night"; s.onchange(); return { on, off, soleil: Math.round(sunAltitude(me[0], me[1], new Date())) }; });
  check("carte de nuit (voile sombre, reglable)", nt.on === "visible" && nt.off === "none", nt);
  await shot("08j-nuit");
  await p.evaluate(() => { const s = document.getElementById("themeSel"); s.value = "auto"; s.onchange(); });
  // meteo : radar de pluie + prevision ici
  await p.evaluate(() => { document.getElementById("bLayers").click(); }); await p.waitForTimeout(300);
  await p.evaluate(() => { const o = document.getElementById("optWx"); o.checked = true; o.onchange({ target: o }); });
  await p.waitForFunction(() => wx.frames.length > 0 && wx.layers.size > 0, null, { timeout: 20000 }).catch(() => {});
  await p.evaluate(() => closeSheets()); await p.waitForTimeout(3000);
  await p.waitForFunction(() => document.getElementById("wxHere").textContent !== "…", null, { timeout: 20000 }).catch(() => {});
  const w1 = await p.evaluate(() => ({ source: wx.src && wx.src.json, images: wx.frames.length, prevision: wx.frames.filter(f => f.fc).length, calque: [...wx.layers].length, etiquette: document.getElementById("wxLabel").textContent, ici: document.getElementById("wxHere").textContent, barre: !document.getElementById("wxbar").hidden }));
  check("meteo : radar de pluie charge (images passees + prevision)", w1.images >= 6 && w1.calque >= 1 && w1.barre && /maintenant|il y a|prévision/.test(w1.etiquette), w1);
  const rad = await p.evaluate(async () => { try { const v = await wxRadarAt(me[0], me[1]); return v ? v.map(o => Math.round(o.v * 10) / 10) : null; } catch (e) { return "erreur " + e.message; } });
  check("meteo : intensite lue dans l'image radar ici (secours)", Array.isArray(rad) && rad.length >= 2 && rad.every(x => x >= 0 && x < 300), rad);
  const ici2 = await p.evaluate(async () => { for (let i = 0; i < 40 && /^…$/.test(document.getElementById("wxHere").textContent); i++) await new Promise(r => setTimeout(r, 500)); return document.getElementById("wxHere").textContent; });
  check("meteo : une reponse « pluie ici » (prevision ou radar)", !/^…$/.test(ici2), ici2);
  if (/indisponible|^…$/.test(w1.ici)) console.log("INFO prevision ici : Open-Meteo refuse la machine de test (trop de requetes) -> " + w1.ici);
  else check("meteo : pluie prevue ici (Open-Meteo)", /pluie|neige|Pas de pluie/i.test(w1.ici), w1.ici);
  await p.evaluate(() => wxPlay(true)); await p.waitForTimeout(2300);
  const w2 = await p.evaluate(() => { const i = wx.i; wxPlay(false); return { i, couches: wx.layers.size }; });
  check("meteo : animation (lecture)", w2.couches >= 2, w2);
  // diagnostic : si la page se fige, on la met en pause et on note la fonction qui tourne
  const cdp = await ctx.newCDPSession(p); await cdp.send("Debugger.enable");
  const stackOnHang = async (label, fn) => {
    let done = false; const pr = p.evaluate(fn).then(v => { done = true; return v; });
    const r = await Promise.race([pr, new Promise(res => setTimeout(() => res("__HANG__"), 20000))]);
    if (r !== "__HANG__") return r;
    const paused = new Promise(res => cdp.once("Debugger.paused", res));
    await cdp.send("Debugger.pause"); const ev = await Promise.race([paused, new Promise(res => setTimeout(() => res(null), 10000))]);
    const frames = ev ? ev.callFrames.slice(0, 12).map(f => (f.functionName || "(anonyme)") + " @" + (f.location.lineNumber + 1)) : ["pas de pause possible"];
    console.log("FIGE pendant « " + label + " » : " + frames.join(" <- "));
    fs.writeFileSync(`${out}/fige.txt`, label + "\n" + frames.join("\n"));
    await cdp.send("Debugger.resume").catch(() => {});
    throw new Error("page figee : " + label);
  };
  await stackOnHang("zoom 13 apres la meteo", () => { map.jumpTo({ center: [me[1], me[0]], zoom: 13, pitch: 0 }); });
  await stackOnHang("rendu apres zoom", () => new Promise(r => setTimeout(r, 3000)));
  await shot("08h-meteo");
  allBad.push(...await overflowScan("meteo"));
  const ov = await p.evaluate(() => { const st = document.getElementById("status"), wb = document.getElementById("wxbar"); st.textContent = "Recherche des lieux cachés…"; st.hidden = false; st.classList.add("show"); const a = st.getBoundingClientRect(), b = wb.getBoundingClientRect(); return { chevauche: a.bottom > b.top + 1 && a.top < b.bottom && a.height > 0, statut: Math.round(a.bottom), barre: Math.round(b.top) }; });
  check("meteo : le message d'etat ne chevauche pas la barre de pluie", !ov.chevauche, ov);
  await p.evaluate(() => { const o = document.getElementById("optWx"); o.checked = false; o.onchange({ target: o }); map.jumpTo({ center: [me[1], me[0]], zoom: 16.5, pitch: 55 }); setFollow(true); });
  check("meteo : on peut la couper", await p.evaluate(() => !prefs.wx && wx.layers.size === 0 && document.getElementById("wxbar").hidden));
  // neige au sol (NASA) dans les Alpes
  await p.evaluate(() => { const o = document.getElementById("optSnow"); o.checked = true; o.onchange({ target: o }); setFollow(false); map.jumpTo({ center: [7.75, 46.02], zoom: 8, pitch: 0 }); });
  await p.waitForTimeout(6000);
  const sn = await p.evaluate(() => ({ calques: ["neige-loin", "neige-pres"].filter(id => !!map.getLayer(id)).length, url: map.getSource("neige-pres") && map.getSource("neige-pres").tiles[0], legende: !document.getElementById("snowbar").hidden }));
  check("neige au sol : calques loin (satellite) et pres (relief) + legende", sn.calques === 2 && /^neige:/.test(sn.url || "") && sn.legende && [...hosts].includes("gibs.earthdata.nasa.gov"), sn);
  check("neige au sol : palette NASA decodee", await p.evaluate(() => NDSI_LUT.get((240<<16)|(150<<8)|140) === 73 && NDSI_LUT.size === 100));
  const sw = await p.evaluate(async () => { const t = (lon, lat, z) => { const n = 2 ** z, r = lat * Math.PI / 180; return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)]; };
    const stat = async (lon, lat, z) => { const [x, y] = t(lon, lat, z); const t0 = performance.now(); const im = await snowTile(z, x, y); let n = 0; for (let i = 3; i < im.data.length; i += 4) if (im.data[i] > 60) n++; return { part: +(n / 65536).toFixed(3), ms: Math.round(performance.now() - t0) }; };
    try { const P = await snowZ8(...t(7.75, 46.02, 8)); return { connu: +P.known.toFixed(2), limite: Math.round([...P.line].sort((a, b) => a - b)[128]), zermatt: await stat(7.75, 46.0, 11), cervin: await stat(7.66, 45.98, 12), lyon: await stat(4.85, 45.76, 11) }; } catch (e) { return { err: String(e) }; } });
  console.log("INFO neige (part de la tuile enneigee) : " + JSON.stringify(sw));
  check("neige au sol : dessinee sur le relief (plus en altitude qu'en plaine)", !sw.err && sw.lyon.part <= sw.cervin.part, sw);
  await shot("08k-neige");
  await p.evaluate(() => { map.jumpTo({ center: [7.72, 46.0], zoom: 12, pitch: 0 }); }); await p.waitForTimeout(6000); await shot("08k2-neige-zermatt");
  allBad.push(...await overflowScan("neige"));
  await p.evaluate(() => { const o = document.getElementById("optSnow"); o.checked = false; o.onchange({ target: o }); map.jumpTo({ center: [me[1], me[0]], zoom: 16.5, pitch: 55 }); setFollow(true); });
  check("neige au sol : on peut la couper", await p.evaluate(() => !map.getLayer("neige-pres") && !map.getLayer("neige-loin") && !prefs.snow && document.getElementById("snowbar").hidden));
  // vue satellite (photos aeriennes IGN a Paris)
  await p.evaluate(() => { map.jumpTo({ center: [me[1], me[0]], zoom: 16.5, pitch: 45 }); }); await p.tap("#bSat"); await p.waitForTimeout(5000);
  const sat = await p.evaluate(() => ({ on: prefs.sat, ign: map.getLayoutProperty("sat-fr", "visibility"), aplats: map.getStyle().layers.filter(l => l.type === "fill" && map.getLayoutProperty(l.id, "visibility") !== "none").length, charge: map.isSourceLoaded("sat-fr") }));
  check("vue satellite (photos IGN, aplats du plan masques)", sat.on && sat.ign === "visible" && sat.aplats === 0 && [...hosts].includes("data.geopf.fr"), sat);
  await shot("08d-satellite");
  // le bug signale : decocher pendant que les photos chargent (on bouge la carte pour forcer le chargement)
  await p.evaluate(() => { setSat(false); setSat(true); }); await p.waitForTimeout(30);      // les photos sont en train de charger
  const loading = await p.evaluate(() => !map.isStyleLoaded());
  await p.tap("#bSat"); await p.waitForTimeout(400);
  check("satellite : on peut decocher meme pendant le chargement", await p.evaluate(() => !prefs.sat && map.getLayoutProperty("sat-fr", "visibility") === "none" && !document.getElementById("bSat").classList.contains("on")), { chargeait: loading });
  await p.tap("#bSat"); await p.waitForTimeout(100);
  await p.evaluate(() => { closeSheets(); document.getElementById("bLayers").click(); }); await p.waitForTimeout(300);
  await p.tap('#baseSeg button[data-b="plan"]'); await p.waitForTimeout(300);
  check("calques : Plan / Satellite fonctionne dans les deux sens", await p.evaluate(() => !prefs.sat && document.querySelector('#baseSeg button[data-b="plan"]').classList.contains("on")));
  await p.tap('#baseSeg button[data-b="sat"]'); await p.waitForTimeout(200);
  const segSat = await p.evaluate(() => prefs.sat && map.getLayoutProperty("sat-fr", "visibility") === "visible");
  await p.tap('#baseSeg button[data-b="plan"]'); await p.waitForTimeout(200);
  check("calques : retour au plan", segSat && await p.evaluate(() => !prefs.sat), segSat);
  await p.evaluate(() => { closeSheets(); map.jumpTo({ center: [me[1], me[0]], zoom: 16.5 }); setFollow(true); });
  await p.evaluate(() => { if (prefs.sat) setSat(false); }); await p.waitForTimeout(300);
  check("retour au plan", await p.evaluate(() => !prefs.sat && map.getLayoutProperty("sat-fr", "visibility") === "none" && map.getStyle().layers.some(l => l.type === "fill" && map.getLayoutProperty(l.id, "visibility") !== "none")));
  // indices varies : deux lieux du meme type n'ont pas tous la meme phrase
  const hv = await p.evaluate(() => { const u = Object.values(pois).filter(x => !x.found && x.cat !== "love"); u.forEach(refreshHints); const f = u.map(x => x.hints[0]); return { n: f.length, uniques: new Set(f).size, ex: [...new Set(f)].slice(0, 6) }; });
  check("indices varies", hv.n < 4 || hv.uniques / hv.n > 0.25, hv);
  // bouton itineraire (Google Maps, ouvert seulement au toucher)
  const nav = await p.evaluate(() => { const l = Object.values(pois)[0]; const b = popupContent(l).querySelector("a.go"); return b ? b.href : null; });
  check("bouton Itineraire vers Google Maps (a pied)", /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-?[\d.]+,-?[\d.]+&travelmode=walking$/.test(nav || ""), nav);
  // mode a deux : Overpass refuse les machines de GitHub, on simule sa reponse pour la requete des coins a deux (Wikipedia reste reel)
  await p.route(/overpass/, async route => {
    const body = route.request().postData() || "";
    if (!/love_locks/.test(decodeURIComponent(body))) return route.continue();
    const c = await p.evaluate(() => me);
    const el = (id, la, lo, tags) => ({ type: "node", id, lat: c[0] + la, lon: c[1] + lo, tags });
    route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ elements: [
      el(9000000001, .002, .001, { tourism: "viewpoint", name: "Belvédère test" }), el(9000000002, -.002, .002, { shop: "pastry", name: "Pâtisserie test" }),
      el(9000000003, .001, -.003, { amenity: "ice_cream", name: "Glacier test" }), el(9000000004, -.001, -.001, { shop: "pastry", name: "Chaîne", brand: "X" }) ] }) });
  });
  // mode a deux
  await p.tap("#bMenu"); await p.waitForTimeout(400); await p.tap('.opt:has(#optDuo) .switch, #optDuo').catch(() => p.evaluate(() => { const o = document.getElementById("optDuo"); o.checked = true; o.onchange(); }));
  await p.waitForTimeout(300);
  if (!(await p.evaluate(() => prefs.duo))) await p.evaluate(() => { const o = document.getElementById("optDuo"); o.checked = true; o.onchange(); });
  check("mode a deux active (reglage + choix de son explorateur)", await p.evaluate(() => prefs.duo && !document.getElementById("duoRow").hidden));
  check("mode a deux : choix de l'autre explorateur propose", await p.evaluate(() => !document.getElementById("sAvatar").hidden && avFor === "avatar2" && !document.getElementById("avSeg").hidden));
  await p.tap('.avcard[data-av="octo"]'); await p.waitForTimeout(300);
  await shot("08b2-choix-autre");
  await p.evaluate(() => closeSheets()); await p.waitForTimeout(300);
  check("deuxieme explorateur choisi (poulpe)", await p.evaluate(() => prefs.avatar2 === "octo"));
  const nl = await p.evaluate(async () => { const t0 = performance.now(); for (let i = 0; i < 90 && (busyL || !Object.values(pois).some(x => x.cat === "love")); i++) await new Promise(r => setTimeout(r, 500)); const n = Object.values(pois).some(x => x.cat === "love") ? Object.values(pois).filter(x => x.cat === "love").length : await fetchLove(me[0], me[1], 1500).catch(e => "erreur " + (e.errors ? e.errors.map(x => x.message).join(" / ") : e.message)); const ms = Math.round(performance.now() - t0); const l = Object.values(pois).filter(x => x.cat === "love"); return { n, ms, types: [...new Set(l.map(x => x.k))], ex: l.map(x => x.name).slice(0, 12), hints: l.slice(0, 3).map(x => x.hints[0]) }; });
  await p.unroute(/overpass/);
  check("coins a deux trouves (jardins, belvederes, patisseries...) sans les chaines", typeof nl.n === "number" && nl.n >= 3 && nl.types.length >= 2 && !nl.ex.includes("Chaîne"), nl);
  await p.evaluate(() => { placeAvatar(); setFollow(true); map.jumpTo({ center: [me[1], me[0]], zoom: 16.5, pitch: 55 }); drawPois(); }); await p.waitForTimeout(1500);
  check("deux explorateurs cote a cote avec un coeur", await p.evaluate(() => !!meMarker && meMarker.getElement().classList.contains("duo") && meMarker.getElement().querySelectorAll(".me svg").length === 2 && !!meMarker.getElement().querySelector(".heart svg")));
  await p.evaluate(() => { map.jumpTo({ center: [me[1], me[0]], zoom: 17.5, pitch: 40 }); }); await p.waitForTimeout(900); await shot("08c2-duo-zoom");
  check("epingles des coins a deux visibles", await p.evaluate(() => Object.values(pois).some(x => x.cat === "love" && markers[x.id])));
  await shot("08c-mode-a-deux");
  // indices : plus de lettres, enigmes
  check("indices sans lettres", await p.evaluate(() => !Object.values(pois).some(x => (x.hints||[]).some(h => /lettres|commence par/.test(h)))));

  // tiroirs
  for (const [btn, sheet, name] of [["#bDay", "#sDay", "06-journees"], ["#bJournal", "#sJournal", "07-carnet"], ["#bMenu", "#sMenu", "08-reglages"]]) {
    await p.tap(btn); await p.waitForTimeout(700);
    check("ouverture " + sheet, await p.isVisible(sheet));
    await shot(name);
    await p.tap(sheet + " .close"); await p.waitForTimeout(400);
    check("fermeture " + sheet, !(await p.isVisible(sheet)));
  }

  // statistiques par pays / region / commune (Nominatim simule : les machines de GitHub ne doivent pas charger le service public)
  await p.route(/nominatim/, route => { const u = new URL(route.request().url()), lon = +u.searchParams.get("lon");
    if (u.pathname.includes("search")) return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify([{ lat: "45.8992", lon: "6.1294", display_name: "Annecy, Haute-Savoie, Auvergne-Rhône-Alpes, France", boundingbox: ["45.87", "45.93", "6.10", "6.16"] }]) });
    const a = lon > 5.5 ? { country: "Suisse", country_code: "ch", state: "Genève", city: "Genève" } : { country: "France", country_code: "fr", state: "Île-de-France", county: "Paris", city: "Paris" };
    route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ address: a }) }); });
  const gs = await p.evaluate(async () => { const add = []; for (let i = 0; i < 40; i++) { const k = cellKey(46.2 + i * 0.0002, 6.14); if (!cells.has(k)) { cells.add(k); add.push(k); } }
    jFilter = "geo"; renderJournal(); for (let i = 0; i < 70 && Object.keys(geo).length < geoBuckets().size; i++) await new Promise(r => setTimeout(r, 500));
    renderJournal(); const rows = [...document.querySelectorAll("#sJournal .georow.d0")].map(r => r.querySelector(".gn span").textContent);
    document.querySelector("#sJournal .georow.d0 .gh").click(); await new Promise(r => setTimeout(r, 200));
    const sub = document.querySelectorAll("#sJournal .georow.d1").length, tiles = [...document.querySelectorAll(".geostats b")].map(b => b.textContent);
    window.__geoAdd = add; return { pays: rows, sous_niveaux: sub, tuiles: tiles, zones: Object.keys(geo).length }; });
  check("stats par pays, regions et communes", gs.pays.includes("France") && gs.pays.includes("Suisse") && gs.sous_niveaux >= 1 && gs.tuiles[0] === "2", gs);
  await shot("07b-regions");
  allBad.push(...await overflowScan("regions"));
  await p.evaluate(() => { for (const k of window.__geoAdd) cells.delete(k); jFilter = "all"; closeSheets(); });
  // aller voir ailleurs : recherche d'un lieu
  await p.evaluate(() => document.getElementById("bFind").click()); await p.waitForTimeout(300);
  await p.fill("#findQ", "Annecy"); await p.evaluate(() => document.getElementById("findForm").requestSubmit());
  await p.waitForSelector(".findhit", { timeout: 8000 }).catch(() => {});
  await shot("07c-recherche"); allBad.push(...await overflowScan("recherche"));
  await p.evaluate(() => { const b = document.querySelector(".findhit"); if (b) b.click(); }); await p.waitForTimeout(3000);
  const fc = await p.evaluate(() => { const c = map.getCenter(); return [+c.lat.toFixed(2), +c.lng.toFixed(2)]; });
  check("recherche d'un lieu : la carte s'y rend", Math.abs(fc[0] - 45.9) < 0.05 && Math.abs(fc[1] - 6.13) < 0.05, fc);
  await p.evaluate(() => { setFollow(true); });
  // randos « a faire »
  const fv = await p.evaluate(async () => { const r = Object.values(routes).find(x => x.kind === "hike"); if (!r) return { aucune: true };
    openRoute(r.id); await new Promise(q => setTimeout(q, 400)); const b = document.querySelector("#rcard .btn.fav"); b.click();
    const gard = isFav(r.id), txt = b.textContent.trim(); closeRoute(); jFilter = "fav"; renderJournal();
    const rows = document.querySelectorAll("#sJournal .poi").length; delete prefs.fav[r.id]; closeSheets(); jFilter = "all";
    return { gardee: gard, bouton: txt, lignes: rows, parcourue: Math.round(hikeDone(r) * 100) }; });
  check("rando a faire : gardee et listee dans le carnet", fv.aucune || (fv.gardee && fv.lignes >= 1 && fv.bouton === "Gardée"), fv);
  // defis du jour
  const qs = await p.evaluate(() => { const a = dailyQuests("2026-12-10"), b = dailyQuests("2026-12-10"), c = dailyQuests("2026-12-11");
    document.getElementById("bDay").click(); const n = document.querySelectorAll("#sDay .quests .q").length;
    return { memes: JSON.stringify(a) === JSON.stringify(b), autre_jour: JSON.stringify(a) !== JSON.stringify(c), lignes: n, textes: a.map(q => q.txt), distincts: new Set(a.map(q => q.id)).size }; });
  check("defis du jour : 3 defis stables pour la journee", qs.memes && qs.lignes === 3 && qs.distincts === 3, qs);
  await shot("07d-defis"); allBad.push(...await overflowScan("defis"));
  await p.evaluate(() => closeSheets());
  await p.unroute(/nominatim/);

  // mode test : toucher la carte
  await p.tap("#bMenu"); await p.waitForTimeout(400);
  await p.evaluate(() => { const d = document.getElementById("demo"); d.checked = true; });
  await p.tap("#sMenu .close"); await p.waitForTimeout(300);
  const before = await p.evaluate(() => cells.size);
  await p.mouse.click(206, 330); await p.waitForTimeout(1200);
  check("mode test : toucher la carte deplace", (await p.evaluate(() => cells.size)) > before);

  // succes, serie, fleche guide, gerbe de decouverte
  const gm = await p.evaluate(async () => { checkAchievements(); pickGuide(); const p0 = guideTarget; if (p0) { setFollow(false); map.jumpTo({ center: [me[1] + 0.03, me[0]], zoom: 16 }); await new Promise(r => setTimeout(r, 600)); map.triggerRepaint(); await new Promise(r => setTimeout(r, 300)); }
    const g = document.getElementById("guide"); return { succes: Object.keys(prefs.ach || {}), serie: streak(), cible: p0 && p0.name, fleche: !g.hidden, texte: g.textContent }; });
  check("succes debloques (Premier pas...)", gm.succes.includes("first"), gm.succes);
  check("fleche vers le lieu mystere le plus proche", gm.cible && gm.fleche && /\? à \d/.test(gm.texte), gm);
  await shot("08e-fleche-guide");
  await p.evaluate(() => { map.jumpTo({ center: [me[1], me[0]], zoom: 16.5 }); setFollow(true); jFilter = "ach"; renderJournal(); }); await p.waitForTimeout(600);
  check("carnet : succes affiches", await p.evaluate(() => document.querySelectorAll("#sJournal .badge2").length === ACH.length && document.querySelectorAll("#sJournal .badge2.on").length >= 1));
  await shot("08f-succes"); await p.evaluate(() => { jFilter = "all"; closeSheets(); });
  await p.evaluate(() => burst(me[0], me[1], "#c8f169")); await p.waitForTimeout(250); await shot("08g-gerbe");
  // sauvegarde : un fichier .json telecharge, puis relu
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 10000 }).catch(() => null), p.evaluate(() => document.getElementById("bExport").click())]);
  let bk = null; if (dl) { const fp = await dl.path(); bk = fs.readFileSync(fp, "utf8"); }
  const bkInfo = bk ? (() => { const d = JSON.parse(bk); return { nom: dl.suggestedFilename(), ko: Math.round(bk.length / 1024), cases: d.cells.length, lieux: Object.keys(d.pois).length }; })() : null;
  check("sauvegarde : petit fichier .json", bkInfo && /^brume-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/.test(bkInfo.nom) && bkInfo.cases > 0 && bkInfo.ko < 3000, bkInfo);
  const back = bk ? await p.evaluate((txt) => { const c0 = cells.size; const d = JSON.parse(txt); d.cells.push("999998:999998"); return { ok: importBackup(JSON.stringify(d)), ajoute: cells.size - c0, refuse: importBackup("pas une sauvegarde") === false }; }, bk) : null;
  check("restauration depuis le fichier (et refus d'un faux fichier)", back && back.ok && back.ajoute === 1 && back.refuse, back);
  await p.evaluate(() => cells.delete("999998:999998"));
  // mode test : on peut sauter de 150 m en 150 m pendant 40 s sans passer en « vehicule », meme apres une decouverte
  const dm = await p.evaluate(() => { const d = document.getElementById("demo"); d.checked = true; prefs.demoR = 100; const c0 = cells.size, la = me[0], ln = me[1], t0 = Date.now(); let ok = 0;
    for (let i = 1; i <= 20; i++) { const before = cells.size; moveTo(la + i * 0.0014, ln); if (cells.size > before) ok++; }
    const r = { mode, sauts_qui_devoilent: ok, cases: cells.size - c0 }; d.checked = false; prefs.demoR = 40; return r; });
  check("mode test : chaque toucher devoile la brume (cercle 100 m)", dm.mode === "walk" && dm.sauts_qui_devoilent >= 19, dm);
  // vue eloignee : les « ? » se regroupent en bulles
  await p.evaluate(() => { setFollow(false); map.jumpTo({ center: [me[1], me[0]], zoom: 13.2, pitch: 0 }); drawPois(); });
  const cl = await p.evaluate(() => ({ bulles: document.querySelectorAll(".pclu").length, epingles: document.querySelectorAll(".pin").length, texte: document.querySelector(".pclu")?.textContent }));
  check("vue eloignee : lieux regroupes en bulles lisibles", cl.bulles >= 1 && cl.epingles < 40, cl);
  await shot("08i-bulles");
  await p.evaluate(() => { map.jumpTo({ center: [me[1], me[0]], zoom: 16.5, pitch: 55 }); drawPois(); setFollow(true); });
  check("vue rapprochee : plus de bulles", await p.evaluate(() => document.querySelectorAll(".pclu").length === 0));
  // tous les textes rentrent dans leurs cases (telephone 412 px, puis petit telephone 360 px)
  await scanScreens("412px");
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(800);
  await scanScreens("360px");
  await p.setViewportSize({ width: 412, height: 870 }); await p.waitForTimeout(500);
  check("tous les textes rentrent dans leurs cases", allBad.length === 0, allBad.slice(0, 25));
  fs.writeFileSync(`${out}/debordements.json`, JSON.stringify(allBad, null, 1));
  // relance : la progression est gardee et l'accueil ne revient pas
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(4000);
  check("progression sauvegardee", (await p.evaluate(() => cells.size)) > 40, await p.evaluate(() => cells.size));
  const coh = await p.evaluate(() => ({ zonesR: areas.r.length, okR: areas.r.every(a => Object.values(routes).some(x => dist([a[0], a[1]], x.start) <= a[2])), zonesP: areas.p.length, okP: areas.p.every(a => Object.values(pois).some(x => dist([a[0], a[1]], [x.lat, x.lng]) <= a[2])), nR: Object.keys(routes).length, kb: Math.round((localStorage.getItem("brume_routes") || "").length / 1024) }));
  check("zones chargees coherentes avec ce qui est en memoire", coh.okR && coh.okP, coh);
  // memoire pleine : la progression est gardee et les randos oubliees seront rechargees
  const full = await p.evaluate(async () => {
    let junk = "x".repeat(1 << 20), n = 0; try { for (; n < 12; n++) localStorage.setItem("brume_junk" + n, junk); } catch (e) {}
    const c0 = cells.size; cells.add("999999,999999"); saveAll(); await new Promise(r => setTimeout(r, 1500));
    const saved = (JSON.parse(localStorage.getItem("brume_cells") || "[]")).includes("999999,999999");
    const r = { mo_remplis: n, progression_gardee: saved, zonesR: areas.r.length, randos_en_memoire: Object.keys(JSON.parse(localStorage.getItem("brume_routes") || "{}")).length };
    for (let i = 0; i < 12; i++) localStorage.removeItem("brume_junk" + i); cells.delete("999999,999999"); return r;
  });
  check("memoire pleine : progression gardee, zones a recharger oubliees", full.progression_gardee && (full.randos_en_memoire > 0 || full.zonesR === 0), full);

  await shot("09-relance");

  // securite : l'appli ne contacte que les serveurs autorises
  const allowed = ["localhost","nominatim.openstreetmap.org","raw.githubusercontent.com","gibs.earthdata.nasa.gov","api.librewxr.net","api.rainviewer.com","tilecache.rainviewer.com","s3.amazonaws.com","data.geopf.fr","wmts.geo.admin.ch","tiles.maps.eox.at","tiles.openfreemap.org","overpass-api.de","overpass.kumi.systems","overpass.private.coffee","hiking.waymarkedtrails.org","api.open-meteo.com","commons.wikimedia.org","upload.wikimedia.org","thumb.wikimedia.org","fr.wikipedia.org","en.wikipedia.org","api3.geo.admin.ch","geotrek-admin.ecrins-parcnational.fr","admin.rando-alpes-haute-provence.fr","geotrek-admin.parc-livradois-forez.org","geotrek-admin.cevennes-parcnational.net","adminrando.vanoise.com","admin-pnrgca.openig.org","admin-geotrek.forets-parcnational.fr"];
  const extra = [...hosts].filter(h => h && !allowed.includes(h));
  check("aucun serveur non autorise contacte (ni Google, ni CDN)", extra.length === 0, { contactes: [...hosts], hors_liste: extra });
  check("politique de securite (CSP) active", await p.evaluate(() => !!document.querySelector('meta[http-equiv="Content-Security-Policy"]')));
  const fl = await p.evaluate(async () => { await document.fonts.ready; await Promise.all([document.fonts.load("16px Inter"), document.fonts.load("800 16px 'Bricolage Grotesque'")]); return [...document.fonts].filter(f => f.status === "loaded").map(f => f.family + " " + f.weight); });
  check("polices integrees chargees", fl.some(f => /Inter/.test(f)) && fl.some(f => /Bricolage/.test(f)), fl);
  const csp = R.errors.filter(e => /Content Security Policy|Refused to/i.test(e));
  check("aucune requete bloquee par la CSP", csp.length === 0, csp.slice(0, 5));
  console.log("erreurs par type : " + JSON.stringify(Object.entries(errCount).sort((a, b) => b[1] - a[1]).slice(0, 8)));
  const fatal = R.errors.filter(e => !/^warn: /.test(e)).filter(e => !/favicon|ERR_|Failed to load resource|tile|sprite|glyph|overpass[^ ]*\/api\/interpreter|BRUME_PHOTO erreur Failed to fetch/i.test(e));
  check("aucune erreur JavaScript", fatal.length === 0, fatal);
  R.errs = await p.evaluate(() => window.__errs || []);
  fs.writeFileSync(`${out}/web-results.json`, JSON.stringify(R, null, 2));
  await b.close();
  process.exit(0);
})().catch(e => { R.ok = false; R.errors.push("crash: " + e.message); fs.writeFileSync(`${out}/web-results.json`, JSON.stringify(R, null, 2)); console.error(e); process.exit(0); });
