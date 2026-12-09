// Test de l'appli avec les vraies sources (Open-Meteo, OSRM, Photon, radar, cartes).
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'out';
const URL = 'http://localhost:8000/index.html';
let ok = 0, ko = 0;
const check = (name, cond, info = '') => { cond ? ok++ : ko++; console.log((cond ? 'OK   ' : 'ECHEC') + ' ' + name + (info ? ' : ' + info : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function pick(pg, id, text) {
  await pg.fill('#' + id, '');
  await pg.type('#' + id, text, { delay: 40 });
  try { await pg.waitForSelector('.sug div[data-i]', { timeout: 20000 }); }
  catch (e) { await pg.fill('#' + id, ''); await sleep(3000); await pg.type('#' + id, text, { delay: 40 }); await pg.waitForSelector('.sug div[data-i]', { timeout: 30000 }); }
  const first = await pg.locator('.sug div[data-i]').first().innerText();
  await pg.locator('.sug div[data-i]').first().click();
  return first;
}
async function compare(pg) {
  const t0 = Date.now();
  await pg.click('#go');
  await pg.waitForFunction(() => document.querySelector('.card') || document.querySelector('.msg.err'), null, { timeout: 90000 });
  return (Date.now() - t0) / 1000;
}

(async () => {
  const b = await chromium.launch();
  /* contrôle direct des deux serveurs d'itinéraires (depuis une page, donc avec les règles CORS du navigateur) */
  { const c = await b.newContext(); const p = await c.newPage(); await p.goto(URL);
    const r = await p.evaluate(async () => { const o = {}; for (const [n, u] of [['osrm', 'https://router.project-osrm.org/route/v1/driving/6.14,46.20;6.97,45.79?overview=false'], ['fossgis', 'https://routing.openstreetmap.de/routed-car/route/v1/driving/6.14,46.20;6.97,45.79?overview=false'], ['fossgis-peage', 'https://routing.openstreetmap.de/routed-car/route/v1/driving/6.14,46.20;6.97,45.79?overview=false&exclude=toll'], ['osrm-peage', 'https://router.project-osrm.org/route/v1/driving/6.14,46.20;6.97,45.79?overview=false&exclude=toll'], ['valhalla-sans-peage', 'https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify({ locations: [{ lat: 46.2, lon: 6.14 }, { lat: 45.79, lon: 6.97 }], costing: 'auto', costing_options: { auto: { use_tolls: 0 } } }))], ['meteo-100-points', 'https://api.open-meteo.com/v1/forecast?latitude=' + Array(50).fill(46.2).join(',') + '&longitude=' + Array(50).fill(6.14).join(',') + '&hourly=temperature_2m&forecast_hours=1']]) {
      try { const x = await fetch(u); const j = await x.json(); o[n] = x.status + ' ' + (j.code || (j.trip ? 'trajet ' + Math.round(j.trip.summary.length) + ' km' : '') || (Array.isArray(j) ? j.length + ' points' : j.reason || '')); } catch (e) { o[n] = 'bloqué : ' + e.message; } await new Promise(r => setTimeout(r, 1200)); } return o; });
    for (const k in r) console.log('     serveur ' + k + ' : ' + r[k]); await c.close(); }
  for (const dev of ['telephone', 'ordinateur']) {
    if (dev === 'ordinateur') await sleep(60000); // laisser souffler les serveurs publics entre les deux séries
    console.log('\n=== ' + dev);
    const ctx = await b.newContext(dev === 'telephone'
      ? { viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'fr-FR' }
      : { viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
    const pg = await ctx.newPage(); const errs = [], bad = [];
    pg.on('requestfailed', r => bad.push('échec ' + r.url().slice(0, 70) + ' ' + (r.failure() || {}).errorText));
    pg.on('response', r => { if (r.status() >= 400 && !/tile|arcgis/.test(r.url())) bad.push(r.status() + ' ' + r.url().slice(0, 70)); });
    pg.on('pageerror', e => errs.push(String(e)));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await sleep(4000);
    const stamp = await pg.textContent('#stamp');
    check('radar en direct', /Radar : \d/.test(stamp), stamp);
    const tiles = await pg.evaluate(() => [...document.querySelectorAll('.leaflet-tile-loaded')].length);
    check('fond de carte chargé', tiles > 4, tiles + ' tuiles');

    // 1. Genève -> Courmayeur (tunnel du Mont-Blanc)
    const s1 = await pick(pg, 'from', 'Genève'); const s2 = await pick(pg, 'to', 'Courmayeur');
    check('recherche de lieux', /Gen[eè]v/i.test(s1) && /Courmayeur/i.test(s2), s1 + ' / ' + s2);
    let sec = await compare(pg);
    const n = await pg.locator('.card').count();
    check('itinéraires trouvés', n >= 1, n + ' itinéraires en ' + sec.toFixed(1) + ' s' + (n ? '' : ' / ' + (await pg.locator('#out').innerText()).slice(0, 150)));
    if (!n) { await pg.screenshot({ path: `${OUT}/web-${dev}-echec.png` }); console.log('     requêtes en échec : ' + [...new Set(bad)].slice(0, 12).join(' || ')); console.log('     erreurs : ' + errs.slice(0, 5).join(' || ')); continue; }
    check('rapide (< 20 s)', sec < 20, sec.toFixed(1) + ' s');
    const c1 = n ? await pg.locator('.card').first().innerText() : '';
    console.log('     ' + c1.split('\n').slice(0, 4).join(' | '));
    const hi = +((c1.match(/point haut ~(\d+)/) || [])[1] || 0);
    check('tunnel du Mont-Blanc ignoré (point haut < 1 500 m)', hi > 0 && hi < 1500, hi + ' m');
    check('profil du trajet dessiné', await pg.locator('#prof svg').count() === 1);
    const deps = await pg.locator('.dep .bar').count();
    check('heures de départ comparées', deps >= 4, deps + ' horaires');
    check('conseil d\'équipement', /Pneus|Chaînes|équipement/i.test(await pg.locator('.equip').innerText()));
    const gm = await pg.locator('.card.sel .gm').getAttribute('href');
    check('lien Google Maps', /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&travelmode=driving&origin=[\d.,-]+&destination=[\d.,-]+&waypoints=/.test(gm));
    await pg.screenshot({ path: `${OUT}/web-${dev}-1-geneve-courmayeur.png` });

    // 2. sélection d'une autre option + enregistrement + partage
    if (n > 1) { await pg.locator('.card').nth(1).click({ position: { x: 30, y: 15 } }); await sleep(500);
      check('changer d\'itinéraire', (await pg.locator('.card.sel').getAttribute('data-i')) === '1'); }
    await pg.locator('#save').scrollIntoViewIfNeeded(); await pg.click('#save'); await sleep(400);
    check('trajet enregistré', await pg.locator('.chip').count() === 1);

    // 3. panneau glissant (téléphone) / repli (ordinateur)
    const H = () => pg.evaluate(() => Math.round(document.querySelector('.panel').getBoundingClientRect().height));
    if (dev === 'telephone') {
      const h0 = await H(); const box = await pg.locator('.grab').boundingBox();
      const x = box.x + box.width / 2, y = box.y + 2;
      await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, y - 200, { steps: 10 }); await pg.mouse.move(x, y - 420, { steps: 10 }); await pg.mouse.up(); await sleep(600);
      const h1 = await H();
      check('glisser vers le haut : plein écran', h1 > h0 + 150, h0 + ' -> ' + h1 + ' px');
      await pg.screenshot({ path: `${OUT}/web-${dev}-2-plein-ecran.png` });
      const b2 = await pg.locator('.grab').boundingBox();
      await pg.mouse.move(x, b2.y + 2); await pg.mouse.down(); await pg.mouse.move(x, b2.y + 300, { steps: 10 }); await pg.mouse.move(x, b2.y + 800, { steps: 10 }); await pg.mouse.up(); await sleep(600);
      const h2 = await H();
      check('glisser vers le bas : replié', h2 < 120, h2 + ' px');
      await pg.screenshot({ path: `${OUT}/web-${dev}-3-replie.png` });
      await pg.locator('#ttl').click(); await sleep(600);
      check('toucher le titre : formulaire rouvert', await pg.locator('#from').isVisible());
    } else {
      await pg.click('#ttl'); await sleep(500);
      check('panneau caché', await pg.locator('#reopen').isVisible());
      await pg.click('#reopen'); await sleep(500);
      check('panneau rouvert', !(await pg.locator('#reopen').isVisible()));
    }

    // 4. Lyon -> Turin, péages évités (tunnel du Fréjus, autoroutes payantes)
    if (dev === 'ordinateur') {
      await pick(pg, 'from', 'Lyon'); await pick(pg, 'to', 'Torino');
      sec = await compare(pg);
      const a = await pg.locator('.card').first().innerText();
      const hi2 = +((a.match(/point haut ~(\d+)/) || [])[1] || 0);
      check('Lyon -> Turin, tunnel du Fréjus ignoré', hi2 > 0 && hi2 < 1700, hi2 + ' m, ' + sec.toFixed(1) + ' s');
      const km1 = +((a.match(/· (\d+) km ·/) || [])[1] || 0);
      await pg.check('#notoll'); sec = await compare(pg);
      const body = await pg.locator('#out').innerText();
      const ignored = /ne permet pas d'éviter les péages/.test(body);
      const km2 = +((body.match(/· (\d+) km ·/) || [])[1] || 0);
      check('option éviter les péages (Valhalla)', !ignored && km2 > 0, ignored ? 'service sans péages indisponible (message affiché)' : 'avec péages ' + km1 + ' km, sans péages ' + km2 + ' km');
      await pg.screenshot({ path: `${OUT}/web-${dev}-4-lyon-turin-sans-peage.png` });
      await pg.uncheck('#notoll');
    }

    // 5. point sur la carte
    if (dev === 'telephone') { const bx = await pg.locator('.grab').boundingBox(); await pg.mouse.move(196, bx.y + 2); await pg.mouse.down(); await pg.mouse.move(196, bx.y + 600, { steps: 12 }); await pg.mouse.up(); await sleep(700); }
    await pg.mouse.click(dev === 'telephone' ? 200 : 900, dev === 'telephone' ? 300 : 200); await sleep(3500);
    const pop = await pg.locator('.leaflet-popup-content').innerText().catch(() => '');
    check('conditions en un point', /°C/.test(pop), pop.replace(/\n/g, ' ').slice(0, 90));

    // 6. après redémarrage : trajet enregistré toujours là
    await pg.reload(); await sleep(2500);
    check('trajet enregistré conservé', await pg.locator('.chip').count() === 1);
    const real = errs.filter(e => !/favicon|Failed to load resource/i.test(e)); // codes HTTP refusés (ex. option péage) : gérés par l'appli
    check('aucune erreur JavaScript', real.length === 0, real.slice(0, 3).join(' / '));
    await ctx.close();
  }
  await b.close();
  console.log(`\nBILAN WEB : ${ok} OK, ${ko} échec(s)`);
})().catch(e => { console.log('ECHEC fatal : ' + e); process.exit(0); });
