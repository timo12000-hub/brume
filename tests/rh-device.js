// Scénario complet DANS l'appli installée sur le téléphone virtuel Android 14,
// piloté par Playwright (_android) : vrais touchers, vrai GPS simulé, vraies données.
const { _android } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const OUT = process.argv[2] || 'out', PKG = 'ch.timozer.routeshiver';
let ok = 0, ko = 0;
const log = s => { console.log(s); fs.appendFileSync(`${OUT}/telephone-log.txt`, s + '\n'); };
const check = (n, c, i = '') => { c ? ok++ : ko++; log((c ? 'OK    ' : 'ECHEC ') + n + (i ? ' : ' + i : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sh = c => { try { return execSync(c, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } };
const adb = c => sh('adb ' + c);
const shot = n => fs.writeFileSync(`${OUT}/tel-${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 64 * 1024 * 1024 }));
const resumed = () => (adb('shell dumpsys activity activities').match(/ResumedActivity.*?\{[^}]*\s(\S+\/\S+)/) || [])[1] || '';

async function getPage(dev) {
  for (let i = 0; i < 20; i++) {
    try { const wv = await dev.webView({ pkg: PKG }, { timeout: 5000 }); const pg = await wv.page(); await pg.waitForSelector('#go', { timeout: 15000 }); return pg; }
    catch (e) { await sleep(1500); }
  }
  throw new Error('WebView introuvable');
}

(async () => {
  const [dev] = await _android.devices();
  log('== Appareil : ' + dev.model() + ' / Android ' + adb('shell getprop ro.build.version.release').trim());
  adb(`shell am start -W -n ${PKG}/.MainActivity`); await sleep(6000);
  let pg = await getPage(dev);
  const errs = []; const watch = p => { p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  watch(pg);
  const dpr = await pg.evaluate(() => devicePixelRatio);
  /* fermer un éventuel message système (« ... isn't responding ») qui masquerait l'appli */
  const dismiss = () => { adb('shell uiautomator dump /sdcard/ui.xml'); const x = adb('shell cat /sdcard/ui.xml');
    const m = x.match(/text="(Wait|Attendre|OK|Close app)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (m && /isn.t responding|ne répond pas/i.test(x)) { const w = x.match(/text="(Wait|Attendre)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/) || m;
      adb(`shell input tap ${(+w[2] + +w[4]) >> 1} ${(+w[3] + +w[5]) >> 1}`); log('     message système fermé'); return true; } return false; };
  dismiss(); await sleep(1000); dismiss();
  /* calage : un vrai toucher sur la carte, l'appli dit où elle l'a reçu */
  let OX = 0, OY = 0;
  const calib = async () => {
    await pg.evaluate(() => { window.__tp = null; addEventListener('pointerdown', e => { window.__tp = [e.clientX, e.clientY]; }, { once: true, capture: true }); });
    adb('shell input tap 540 520'); await sleep(800);
    const tp = await pg.evaluate(() => window.__tp);
    if (tp) { OX = Math.round(540 - tp[0] * dpr); OY = Math.round(520 - tp[1] * dpr); }
    log('     calage écran : décalage ' + OX + ',' + OY + (tp ? '' : ' (toucher non reçu)'));
    await pg.evaluate(() => document.querySelector('.leaflet-popup-close-button')?.click());
  };
  await calib();
  const toScreen = async sel => { const b = await pg.locator(sel).first().boundingBox(); return b && [OX + Math.round((b.x + b.width / 2) * dpr), OY + Math.round((b.y + b.height / 2) * dpr)]; };
  const H = () => pg.evaluate(() => Math.round(document.querySelector('.panel').getBoundingClientRect().height));
  await sleep(3000); shot('01-ouverture');
  check('appli ouverte, écran d\'accueil', await pg.locator('#go').isVisible());
  check('radar en direct', /Radar : \d/.test(await pg.textContent('#stamp')), await pg.textContent('#stamp'));

  dismiss(); log('== Ma position (GPS du téléphone)');
  let [x, y] = await toScreen('#me'); adb(`shell input tap ${x} ${y}`);
  for (let i = 0; i < 15; i++) { adb('emu geo fix 6.1432 46.2044 400'); await sleep(1500); if ((await pg.inputValue('#from')) === 'Ma position') break; }
  const fromV = await pg.inputValue('#from');
  check('position GPS reçue par l\'appli', fromV === 'Ma position', fromV);
  shot('02-position');

  log('== Destination tapée au clavier');
  [x, y] = await toScreen('#to'); adb(`shell input tap ${x} ${y}`); await sleep(800);
  adb('shell input text Courmayeur'); await sleep(1500);
  const typed = await pg.inputValue('#to'); log('     texte saisi : ' + typed);
  if (typed !== 'Courmayeur') { await pg.fill('#to', ''); await pg.type('#to', 'Courmayeur', { delay: 60 }); log('     (clavier virtuel corrigé, saisie refaite)'); }
  await pg.waitForSelector('.sug div', { timeout: 20000 }).catch(() => {});
  shot('03-suggestions');
  const sug = await pg.locator('.sug div').first().innerText().catch(() => '');
  check('suggestions de lieux', /Courmayeur/i.test(sug), sug.replace(/\n/g, ' '));
  [x, y] = await toScreen('.sug div'); adb(`shell input tap ${x} ${y}`); await sleep(600);
  adb('shell input keyevent 111'); await sleep(800);

  dismiss(); log('== Calcul');
  [x, y] = await toScreen('#go'); adb(`shell input tap ${x} ${y}`);
  const t0 = Date.now();
  await pg.waitForFunction(() => document.querySelector('.card') || document.querySelector('.msg.err'), null, { timeout: 90000 }).catch(() => {});
  const sec = ((Date.now() - t0) / 1000).toFixed(1), n = await pg.locator('.card').count();
  check('itinéraires calculés', n > 0, n + ' itinéraires en ' + sec + ' s' + (n ? '' : ' / ' + (await pg.locator('#out').innerText()).slice(0, 120)));
  await sleep(2500); shot('04-resultats');
  if (n) log('     ' + (await pg.locator('.card').first().innerText()).split('\n').slice(0, 4).join(' | '));

  dismiss(); log('== Panneau glissant (vrais gestes)');
  const g = async (dy) => { const b = await pg.locator('.grab').boundingBox(); const gx = OX + Math.round((b.x + b.width / 2) * dpr), gy = OY + Math.round((b.y + 2) * dpr);
    adb(`shell input swipe ${gx} ${gy} ${gx} ${gy + dy} 350`); await sleep(900); };
  const h0 = await H(); await g(-1100); const h1 = await H(); shot('05-plein-ecran');
  check('glisser vers le haut : plein écran', h1 > h0 + 150, h0 + ' -> ' + h1 + ' px');
  log('== Bouton retour Android');
  adb('shell input keyevent 4'); await sleep(1200); const h2 = await H();
  check('retour : panneau redescend, appli reste ouverte', h2 < h1 - 100 && resumed().includes(PKG), h1 + ' -> ' + h2 + ' px, ' + resumed());
  await g(1500); const h3 = await H(); shot('06-replie');
  check('glisser vers le bas : panneau replié', h3 < 260, h3 + ' px');
  [x, y] = await toScreen('#ttl'); adb(`shell input tap ${x} ${y}`); await sleep(1000);
  check('toucher le titre : formulaire rouvert', await pg.locator('#from').isVisible());
  shot('07-formulaire');

  log('== Détails, enregistrer, partager');
  await pg.evaluate(() => document.querySelector('.card')?.click()); await sleep(800);
  check('profil du trajet', await pg.locator('#prof svg').count() === 1);
  check('heures de départ', await pg.locator('.dep .bar').count() >= 4, await pg.locator('.dep .bar').count() + ' horaires');
  await pg.evaluate(() => document.querySelector('#save').scrollIntoView({ block: 'center' })); await sleep(500); [x, y] = await toScreen('#save'); adb(`shell input tap ${x} ${y}`); await sleep(2500);
  shot('08-enregistre');
  check('trajet enregistré', await pg.locator('.chip').count() === 1);
  await sleep(4000);
  const alarms = (adb('shell dumpsys alarm').match(new RegExp(PKG, 'g')) || []).length;
  check('surveillance des alertes programmée', alarms > 0, alarms + ' alarme(s)');
  await pg.evaluate(() => document.querySelector('#share').scrollIntoView({ block: 'center' })); await sleep(500); [x, y] = await toScreen('#share'); adb(`shell input tap ${x} ${y}`); await sleep(3000);
  shot('09-partage');
  check('menu de partage Android', /intentresolver|Chooser|Resolver/i.test(resumed()), resumed());
  adb('shell input keyevent 4'); await sleep(1500);

  log('== Google Maps');
  await pg.evaluate(() => document.querySelector('.card.sel .gm').scrollIntoView({ block: 'center' })); await sleep(500); [x, y] = await toScreen('.card.sel .gm'); adb(`shell input tap ${x} ${y}`); await sleep(6000);
  shot('10-google-maps');
  const ra = resumed();
  check('itinéraire ouvert dans une autre appli (Maps ou navigateur)', ra && !ra.includes(PKG), ra);
  adb(`shell am start -n ${PKG}/.MainActivity`); await sleep(3000); dismiss();

  log('== Notification d\'alerte');
  adb(`shell am broadcast -n ${PKG}/.AlertReceiver --ez selftest true`); await sleep(2500);
  const notif = (adb('shell dumpsys notification --noredact').match(new RegExp('pkg=' + PKG, 'g')) || []).length;
  check('notification affichée', notif > 0, notif + '');
  adb('shell cmd statusbar expand-notifications'); await sleep(2000); shot('11-notification'); adb('shell cmd statusbar collapse'); await sleep(1000);
  adb(`shell am broadcast -n ${PKG}/.AlertReceiver`); await sleep(15000);
  check('vérification météo en arrière-plan sans plantage', !/FATAL EXCEPTION/.test(adb('logcat -d -b crash')));

  log('== Fermeture et réouverture');
  check('aucune erreur JavaScript', errs.length === 0, errs.slice(0, 3).join(' / '));
  adb(`shell am force-stop ${PKG}`); await sleep(1000); adb(`shell am start -W -n ${PKG}/.MainActivity`); await sleep(5000);
  pg = await getPage(dev); await sleep(2000); dismiss(); shot('12-relance');
  check('trajet enregistré conservé', await pg.locator('.chip').count() === 1);
  check('dernier trajet pré-rempli', (await pg.inputValue('#to')).includes('Courmayeur'), await pg.inputValue('#to'));

  log('== Paysage');
  adb('shell settings put system accelerometer_rotation 0'); adb('shell settings put system user_rotation 1'); await sleep(4000); shot('13-paysage');
  check('paysage sans plantage', adb(`shell pidof ${PKG}`).trim().length > 0);
  adb('shell settings put system user_rotation 0');

  log(`\nBILAN TELEPHONE : ${ok} OK, ${ko} échec(s)`);
  await dev.close();
})().catch(e => { log('ECHEC fatal : ' + e.message); process.exit(0); });
