// Scenario dans le vrai WebView Android (telephone virtuel) : fluidite, profil CPU, randos en France
const WebSocket = require('ws');
const fs = require('fs'), { execSync } = require('child_process');
const OUT = process.argv[2] || 'out';
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
const shot = n => { try { fs.writeFileSync(`${OUT}/${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 6e7 })); } catch (e) { log('shot ' + n + ' ' + e.message); } };

(async () => {
  const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  const tg = list.find(t => t.type === 'page' && /appassets/.test(t.url)) || list[0];
  log('cible', tg && tg.url);
  const ws = new WebSocket(tg.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 512 * 1024 * 1024 });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let seq = 0; const waiting = {};
  ws.on('message', m => { const d = JSON.parse(m); if (d.id && waiting[d.id]) { const w = waiting[d.id]; delete waiting[d.id]; d.error ? w[1](new Error(JSON.stringify(d.error))) : w[0](d.result); }
    else if (d.method === 'Runtime.consoleAPICalled') { const t = d.params.args.map(a => a.value ?? a.description ?? '').join(' '); if (/error|BRUME|uncaught/i.test(t)) log('console: ' + t.slice(0, 300)); }
    else if (d.method === 'Runtime.exceptionThrown') log('exception: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 400)); });
  const send = (method, params) => new Promise((r, j) => { const id = ++seq; waiting[id] = [r, j]; ws.send(JSON.stringify({ id, method, params: params || {} })); });
  await send('Runtime.enable');
  const cdp = { send };
  await new Promise(r => setTimeout(r, 1));
  const p = {
    evaluate: async (fn, arg) => { const r = await send('Runtime.evaluate', { expression: '(' + fn.toString() + ')(' + JSON.stringify(arg === undefined ? null : arg) + ')', awaitPromise: true, returnByValue: true, timeout: 600000 });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; },
    waitForTimeout: ms => new Promise(r => setTimeout(r, ms)),
    waitForFunction: async (fn, _a, o) => { const t0 = Date.now(); while (Date.now() - t0 < (o && o.timeout || 30000)) { try { if (await p.evaluate(fn)) return; } catch (e) {} await new Promise(r => setTimeout(r, 1000)); } throw new Error('attente trop longue'); }
  };
  await p.waitForFunction(() => typeof map !== 'undefined' && map.loaded() && mapReady, null, { timeout: 90000 });
  await p.evaluate(() => { const n = document.querySelector('#splash'); if (n) n.remove(); document.querySelectorAll('.sheet').forEach(s => s.hidden = true); });
  log('carte prete', await p.evaluate(() => ({ cells: cells.size, pois: Object.keys(pois).length, routes: Object.keys(routes).length, dpr: devicePixelRatio, w: innerWidth, h: innerHeight })));
  await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 500 });

  async function perf(name, secs, zoom) {
    await cdp.send('Profiler.start');
    const r = await p.evaluate(async ([secs, zoom]) => {
      const ft = []; let last = performance.now(), run = true;
      const f = () => { const n = performance.now(); ft.push(n - last); last = n; if (run) requestAnimationFrame(f); };
      requestAnimationFrame(f);
      const c = map.getCenter(), lt = []; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) lt.push(e.duration); });
      try { po.observe({ type: 'longtask', buffered: false }); } catch (e) {}
      for (let i = 0; i < secs; i++) { map.easeTo({ center: [c.lng + Math.sin(i) * 0.004 * 2 ** (16 - zoom), c.lat + Math.cos(i) * 0.0025 * 2 ** (16 - zoom)], zoom: zoom + (i % 3) * 0.5, bearing: i * 15, pitch: 50, duration: 950 }); await new Promise(r => setTimeout(r, 1000)); }
      run = false; po.disconnect(); map.jumpTo({ center: c });
      ft.shift(); ft.sort((a, b) => a - b);
      return { images_par_s: +(ft.length / secs).toFixed(1), mediane_ms: +ft[ft.length >> 1].toFixed(1), p95_ms: +ft[Math.floor(ft.length * .95)].toFixed(1), max_ms: Math.round(ft[ft.length - 1]), images_lentes: ft.filter(x => x > 50).length, taches_longues: lt.length, taches_longues_ms: Math.round(lt.reduce((a, b) => a + b, 0)) };
    }, [secs, zoom]);
    const { profile } = await cdp.send('Profiler.stop');
    const self = {}, dt = {}, byId = {};
    for (const n of profile.nodes) byId[n.id] = n;
    for (let i = 0; i < profile.samples.length; i++) { const id = profile.samples[i]; dt[id] = (dt[id] || 0) + (profile.timeDeltas[i] || 0); }
    for (const [id, us] of Object.entries(dt)) { const n = byId[id], cf = n.callFrame; const k = (cf.functionName || '(anonyme)') + ' ' + (cf.url ? cf.url.split('/').pop() : '') + ':' + (cf.lineNumber + 1); self[k] = (self[k] || 0) + us / 1000; }
    const top = Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => [k, Math.round(v)]);
    log('PERF ' + name, r); log('PROFIL ' + name, top);
    return r;
  }

  // A. tel quel
  await p.evaluate(() => { setFollow(false); map.jumpTo({ center: [2.2945, 48.8584], zoom: 16, pitch: 50 }); });
  await p.waitForTimeout(4000); shot('01-carte');
  // meme scenario, meme machine : 40 epingles, relief actif, avec et sans la correction
  log('epingles', await p.evaluate(() => { if (!map.getTerrain() && map.getSource('relief')) map.setTerrain({ source: 'relief', exaggeration: 1.35 }); const c = map.getCenter(); window.__pins = []; for (let i = 0; i < 40; i++) { const d = document.createElement('div'); d.className = 'pin unknown'; d.textContent = '?'; window.__pins.push(new maplibregl.Marker({ element: d }).setLngLat([c.lng + (Math.random() - .5) * 0.01, c.lat + (Math.random() - .5) * 0.006]).addTo(map)); } return { relief: !!map.getTerrain(), epingles: document.querySelectorAll('.maplibregl-marker').length }; }));
  await p.evaluate(() => { const P = maplibregl.Marker.prototype; window.__fix = P._updateOpacity; P._updateOpacity = P.__uoMaplibre; });
  await perf('A0 SANS correction (MapLibre d origine)', 10, 16);
  await p.evaluate(() => { maplibregl.Marker.prototype._updateOpacity = window.__fix; });
  await perf('A1 AVEC correction', 10, 16);
  await p.evaluate(() => { map.setTerrain(null); });
  await perf('A2 sans relief', 10, 16);
  await p.evaluate(() => { map.setTerrain({ source: 'relief', exaggeration: 1.35 }); window.__pins.forEach(m => m.remove()); });

  // B. gros explorateur : ~120 000 cases devoilees (des centaines de km de chemins)
  log('injection', await p.evaluate(() => {
    let la = 48.8584, lo = 2.2945, a = 0, n0 = cells.size;
    for (let s = 0; s < 9000; s++) { a += (Math.random() - .5) * .7; la += Math.cos(a) * 0.00018; lo += Math.sin(a) * 0.00026;
      if (Math.abs(la - 48.8584) > 0.06) a += Math.PI; if (Math.abs(lo - 2.2945) > 0.09) a += Math.PI;
      for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) cells.add(cellKey(la + di * CELL, lo + dj * CELL * 1.5)); }
    map.triggerRepaint(); return { avant: n0, apres: cells.size };
  }));
  await p.waitForTimeout(2000); shot('02-beaucoup-de-brume');
  await perf('B 120k cases z16', 12, 16);
  await perf('B2 120k cases z13', 10, 13);
  await perf('B3 120k cases z11 (dezoom)', 10, 11);
  log('apres B3', await p.evaluate(() => ({ relief: !!map.getTerrain(), gare: reliefParked, zoom: +map.getZoom().toFixed(1) })));
  await perf('B4 120k cases z9 (tres large)', 8, 9);
  log('apres B4', await p.evaluate(() => ({ relief: !!map.getTerrain(), gare: reliefParked, zoom: +map.getZoom().toFixed(1) })));
  await p.evaluate(() => { map.jumpTo({ zoom: 9 }); map.setTerrain({ source: 'relief', exaggeration: 1.35 }); reliefParked = true; });
  await perf('B5 z9 relief FORCE (comparaison)', 8, 9);
  await p.evaluate(() => { map.setTerrain(null); });
  log('sauvegarde', await p.evaluate(() => { const t = performance.now(); saveAll(true); return Math.round(performance.now() - t) + ' ms'; }));

  // C. randos en France
  const spots = [['Nevers', 46.99, 3.16], ['Chateau-Chinon (Morvan)', 47.06, 3.93], ['Perigueux', 45.18, 0.72], ['Annecy', 45.90, 6.13], ['Fontainebleau', 48.40, 2.70], ['Monts d Or (Lyon)', 45.83, 4.80], ['Crozon', 48.25, -4.49], ['Gerardmer', 48.07, 6.88], ['Cauterets', 42.89, -0.11], ['Paris', 48.85, 2.35], ['Vercors (Villard)', 45.07, 5.55], ['Etretat', 49.71, 0.20], ['Chamonix', 45.92, 6.87]];
  for (const [nm, la, lo] of spots) {
    const r = await p.evaluate(async ([la, lo]) => {
      const t0 = performance.now(), before = new Set(Object.keys(routes)), err = [];
      let raw = null;
      try { const dLa = 10000 / 111320, dLo = dLa / Math.cos(la * Math.PI / 180), a = toMerc(la - dLa, lo - dLo), b = toMerc(la + dLa, lo + dLo);
        const j = await getJSON(`${WMT}/list/by_area?bbox=${Math.round(a[0])},${Math.round(a[1])},${Math.round(b[0])},${Math.round(b[1])}&limit=100`);
        const g = {}; for (const x of j.results || []) g[x.group] = (g[x.group] || 0) + 1; raw = { total: (j.results || []).length, groupes: g, bons_noms: (j.results || []).filter(x => goodName(x.name, x.ref)).length };
      } catch (e) { err.push('liste ' + e.message); }
      try { await fetchHikes(la, lo, 10000); } catch (e) { err.push(e.message); }
      const nw = Object.keys(routes).filter(k => !before.has(k)).map(k => routes[k]).filter(r => r.kind === 'hike');
      const src = {}; for (const r of nw) src[r.source] = (src[r.source] || 0) + 1;
      return { s: Math.round((performance.now() - t0) / 1000), nouvelles: nw.length, sources: src, brut_waymarked: raw, err, ex: nw.slice(0, 4).map(r => r.name + ' ' + (r.len / 1000).toFixed(1) + ' km' + (r.loop ? ' boucle' : '')) };
    }, [la, lo]);
    log('RANDOS ' + nm, r);
  }
  await p.evaluate(() => { routeGroupsKey = ''; map.jumpTo({ center: [6.13, 45.90], zoom: 12, pitch: 0 }); drawRoutes(); });
  await p.waitForTimeout(6000); shot('03-randos-annecy');
  await perf('C randos affichees z12', 8, 12);
  log('fin');
  process.exit(0);
})().catch(e => { log('ERREUR ' + e.stack); process.exit(1); });
