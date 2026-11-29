// Test complet de l'interface dans Chromium (geolocalisation simulee), captures dans out/
const { chromium } = require("playwright");
const fs = require("fs");
const out = process.argv[2] || "out"; fs.mkdirSync(out, { recursive: true });
const R = { ok: true, checks: [], errors: [] };
const check = (name, cond, info) => { R.checks.push({ name, ok: !!cond, info }); if (!cond) R.ok = false; console.log((cond ? "OK  " : "FAIL") + " " + name + (info !== undefined ? " -> " + JSON.stringify(info) : "")); };

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const ctx = await b.newContext({ viewport: { width: 412, height: 870 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    geolocation: { latitude: 48.8584, longitude: 2.2945, accuracy: 10 }, permissions: ["geolocation"], locale: "fr-FR" });
  const p = await ctx.newPage();
  p.on("pageerror", e => R.errors.push("pageerror: " + e.message));
  p.on("console", m => { if (m.type() === "error") R.errors.push("console: " + m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${n}.png` });

  await p.goto("http://localhost:8000/index.html", { waitUntil: "load" });
  await p.waitForTimeout(3000);
  check("maplibre charge", await p.evaluate(() => !!window.maplibregl));
  check("ecran d'accueil visible", await p.isVisible("#intro"));
  await shot("01-accueil");

  await p.tap("#bStart");
  await p.waitForTimeout(800);
  check("accueil masque apres le bouton", !(await p.isVisible("#intro")));
  await p.waitForTimeout(9000);
  await shot("02-carte-3d");
  check("brouillard dessine (cases revelees)", await p.evaluate(() => cells.size), await p.evaluate(() => cells.size));
  const fogInfo = await p.evaluate(() => { const f = document.getElementById("fog"); const c = f.getContext("2d").getImageData(Math.floor(f.width/2), 40, 1, 1).data; return { w: f.clientWidth, h: f.clientHeight, alphaTop: c[3] }; });
  check("brouillard visible a l'ecran", fogInfo.h > 500 && fogInfo.alphaTop > 150, fogInfo);
  check("position du joueur", await p.evaluate(() => !!me), await p.evaluate(() => me));

  // marche simulee ~300 m vers l'est
  for (let i = 1; i <= 15; i++) {
    await ctx.setGeolocation({ latitude: 48.8584 + i * 0.00005, longitude: 2.2945 + i * 0.00025, accuracy: 8 });
    await p.waitForTimeout(700);
  }
  await p.waitForTimeout(2000);
  const st = await p.evaluate(() => ({ cells: cells.size, dist: Math.round(today().dist), est: Math.round(today().estSteps) }));
  check("la marche devoile le brouillard", st.cells > 40, st);
  check("distance comptee", st.dist > 200, st.dist);

  // lieux Overpass
  await p.waitForFunction(() => Object.keys(pois).length > 0, null, { timeout: 40000 }).catch(() => {});
  const n = await p.evaluate(() => Object.keys(pois).length);
  check("lieux trouves autour (Overpass)", n > 0, n);
  await shot("03-apres-marche");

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

  // tiroirs
  for (const [btn, sheet, name] of [["#bDay", "#sDay", "06-journees"], ["#bJournal", "#sJournal", "07-carnet"], ["#bMenu", "#sMenu", "08-reglages"]]) {
    await p.tap(btn); await p.waitForTimeout(700);
    check("ouverture " + sheet, await p.isVisible(sheet));
    await shot(name);
    await p.tap(sheet + " .close"); await p.waitForTimeout(400);
    check("fermeture " + sheet, !(await p.isVisible(sheet)));
  }

  // mode test : toucher la carte
  await p.tap("#bMenu"); await p.waitForTimeout(400);
  await p.evaluate(() => { const d = document.getElementById("demo"); d.checked = true; });
  await p.tap("#sMenu .close"); await p.waitForTimeout(300);
  const before = await p.evaluate(() => cells.size);
  await p.mouse.click(206, 330); await p.waitForTimeout(1200);
  check("mode test : toucher la carte deplace", (await p.evaluate(() => cells.size)) > before);

  // relance : la progression est gardee et l'accueil ne revient pas
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(4000);
  check("progression sauvegardee", (await p.evaluate(() => cells.size)) > 40, await p.evaluate(() => cells.size));
  check("accueil pas reaffiche", !(await p.isVisible("#intro")));
  await shot("09-relance");

  const fatal = R.errors.filter(e => !/favicon|ERR_|Failed to load resource|tile|sprite|glyph/i.test(e));
  check("aucune erreur JavaScript", fatal.length === 0, fatal);
  R.errs = await p.evaluate(() => window.__errs || []);
  fs.writeFileSync(`${out}/web-results.json`, JSON.stringify(R, null, 2));
  await b.close();
  process.exit(0);
})().catch(e => { R.ok = false; R.errors.push("crash: " + e.message); fs.writeFileSync(`${out}/web-results.json`, JSON.stringify(R, null, 2)); console.error(e); process.exit(0); });
