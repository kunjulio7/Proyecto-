// Abre el panel con datos de prueba en Chromium (iPhone y escritorio) y busca fallos visibles:
// errores de JavaScript, textos con NaN/undefined/Invalid Date, desbordes horizontales y
// gráficos vacíos. Con SAFARI=1 sustituye Date por uno estricto que, como Safari, no
// entiende fechas fuera del formato ISO (p. ej. "2026-12-01 10:00").
// Uso: [NAVEGADORES=chromium,webkit] node test/e2e/auditar.mjs [carpeta-capturas]
import {createRequire} from 'node:module';
const pw = createRequire(import.meta.url)('playwright');
const {devices} = pw;
// NAVEGADORES=chromium,webkit (webkit es el motor de Safari; en CI se instalan los dos).
const motores = (process.env.NAVEGADORES || 'chromium').split(',').map((s) => s.trim()).filter(Boolean);
import {createServer} from 'node:http';
import {readFileSync, existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {extname, join} from 'node:path';
import {cifrarPanel} from '../../scripts/cifrado.mjs';
import {datosPrueba, tiempoPrueba, TOKEN_PRUEBA} from './datos-prueba.mjs';

const SITE = new URL('../../site/', import.meta.url).pathname;
const CLAVE = 'prueba';
const capturas = process.argv[2];
if (capturas) mkdirSync(capturas, {recursive: true});
const tipos = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'};

const escenarios = [
  {nombre: 'normal', hoy: '2026-12-01', ahora: '2026-12-01T21:00:00+01:00'},
  {nombre: 'año-nuevo', hoy: '2027-01-01', ahora: '2027-01-01T10:00:00+01:00'},
  {nombre: 'año-nuevo-sin-salida', hoy: '2026-12-31', ahora: '2027-01-01T08:00:00+01:00'},
  {nombre: 'víspera-gigante', hoy: '2027-06-03', ahora: '2027-06-03T20:00:00+02:00'},
  {nombre: 'día-gigante', hoy: '2027-06-04', ahora: '2027-06-05T07:00:00+02:00'},
  {nombre: 'tras-gigante', hoy: '2027-06-10', ahora: '2027-06-10T20:00:00+02:00'},
  {nombre: 'sin-actividades', hoy: '2026-12-01', ahora: '2026-12-01T21:00:00+01:00', vacio: true}
];
const vistas = [
  {nombre: 'iphone', ctx: {...devices['iPhone 13']}},
  {nombre: 'escritorio', ctx: {viewport: {width: 1440, height: 900}}}
];

// Date estricto: solo AAAA-MM-DD y AAAA-MM-DDTHH:MM(:SS(.mmm))(Z|±HH:MM), como exige el estándar.
const fechaEstricta = () => {
  const R = Date, ok = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;
  const p = (s) => (ok.test(s) ? R.parse(s) : NaN);
  function D(...a) {
    if (!new.target) return new R().toString();
    if (a.length === 1 && typeof a[0] === 'string') return new R(p(a[0]));
    return new R(...a);
  }
  D.prototype = R.prototype; D.now = R.now; D.UTC = R.UTC; D.parse = p;
  window.Date = D;
};

const fallos = [];
const nota = (esc, vista, txt) => fallos.push(`[${esc}/${vista}] ${txt}`);

for (const esc of escenarios) {
  const sobre = JSON.stringify(cifrarPanel(datosPrueba(esc), CLAVE, 'prueba/panel'));
  const srv = createServer((req, res) => {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta === '/data.enc.json') { res.writeHead(200, {'content-type': 'application/json'}); res.end(sobre); return; }
    const f = join(SITE, ruta.endsWith('/') ? ruta + 'index.html' : ruta);
    if (!f.startsWith(SITE) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'content-type': tipos[extname(f)] || 'application/octet-stream'}); res.end(readFileSync(f));
  }).listen(0);
  const url = `http://localhost:${srv.address().port}/`;
  for (const motor of motores) {
  const browser = await pw[motor].launch();
  for (const v of vistas) for (const safari of [false, true]) {
    if (safari && motor === 'webkit') continue;   // webkit ya es Safari de verdad
    const etiqueta = `${motor}/${v.nombre}${safari ? '+fechas-estrictas' : ''}`;
    const {defaultBrowserType, ...dispositivo} = v.ctx;
    const ctx = await browser.newContext({...dispositivo, ...(motor === 'firefox' ? {isMobile: undefined} : {}), timezoneId: 'Europe/Madrid', locale: 'es-ES'});
    await ctx.clock.install({time: new Date(esc.ahora)});
    await ctx.clock.resume();
    const page = await ctx.newPage();
    if (safari) await page.addInitScript(fechaEstricta);
    // Parte del tiempo inventado: sin red real y siempre igual.
    await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({contentType: 'application/json', headers: {'access-control-allow-origin': '*'},
      body: JSON.stringify(tiempoPrueba(esc.ahora.slice(0, 10)))}));
    page.on('pageerror', (e) => nota(esc.nombre, etiqueta, `Error JS: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') nota(esc.nombre, etiqueta, `console.error: ${m.text().slice(0, 200)}`); });
    await page.goto(url);
    await page.fill('#clave', CLAVE);
    await page.click('#form-acceso button');
    // Descifrar (PBKDF2 de 600.000 vueltas) puede tardar en una máquina de CI lenta.
    try { await page.waitForSelector('body[data-ready="1"]', {timeout: 150000}); }
    catch {
      const estado = await page.evaluate(() => ['acceso', 'sin-datos', 'cargando', 'panel'].filter((id) => !document.getElementById(id)?.hidden).join(',') + (document.getElementById('clave-mal')?.hidden === false ? ' (contraseña rechazada)' : '')).catch(() => '?');
      nota(esc.nombre, etiqueta, `El panel no llega a mostrarse (visible: ${estado})`); await ctx.close(); continue;
    }
    await page.waitForTimeout(500);
    // El token guardado (cifrado) en el panel llega solo al dispositivo que lo abre.
    const tok = await page.evaluate(() => [localStorage.getItem('pe-gh-token'), document.getElementById('sens-token')?.hidden]).catch(() => [null]);
    if (tok[0] !== TOKEN_PRUEBA || tok[1] !== true) nota(esc.nombre, etiqueta, `el token del panel no llegó al dispositivo (${tok[0] ? 'otro' : 'ninguno'})`);
    const r = await page.evaluate(() => {
      const out = {malos: [], anchos: [], vacios: []};
      const W = document.documentElement.clientWidth;
      const visible = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
      const tw = document.createTreeWalker(document.getElementById('panel'), NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode());) {
        const t = n.textContent;
        if (/\bNaN\b|undefined|Invalid Date|\bInfinity\b|\bnull\b|\[object/.test(t) && n.parentElement && visible(n.parentElement)) {
          const sec = n.parentElement.closest('section,[id]');
          out.malos.push(`${sec ? '#' + (sec.id || sec.tagName) : ''} «${t.trim().slice(0, 80)}»`);
        }
      }
      for (const a of document.querySelectorAll('svg text, svg title')) if (/NaN|undefined|Invalid/.test(a.textContent)) out.malos.push(`svg «${a.textContent.slice(0, 60)}»`);
      for (const a of document.querySelectorAll('svg [d],svg [x],svg [cx],svg [width],svg [transform]')) {
        const s = ['d', 'x', 'cx', 'width', 'transform', 'y', 'height'].map((k) => a.getAttribute(k) || '').join(' ');
        if (/NaN/.test(s)) { out.malos.push(`svg con NaN en ${a.tagName} (${a.closest('[data-draw]')?.dataset.draw})`); break; }
      }
      if (document.documentElement.scrollWidth > W + 1) out.anchos.push(`la página mide ${document.documentElement.scrollWidth}px (pantalla ${W}px)`);
      for (const el of document.querySelectorAll('[data-draw]')) {
        if (!visible(el)) continue;
        const b = el.getBoundingClientRect();
        if (b.right > W + 1 && !el.closest('[class*=scroll],[style*=overflow]')) {
          let p = el.parentElement, scroll = false;
          while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { scroll = true; break; } p = p.parentElement; }
          if (!scroll) out.anchos.push(`${el.dataset.draw} se sale ${Math.round(b.right - W)}px`);
        }
        if (!el.textContent.trim() && !el.querySelector('svg,canvas,img')) out.vacios.push(el.dataset.draw);
      }
      return out;
    });
    // Gráficos de salidas (como Durabilidad): tocar un punto marca esa salida con una línea
    // y anillos en su sitio, y abre su ficha.
    for (const k of ['resistencia', 'mitades', 'hidratos']) {
      const fig = page.locator(`[data-draw="${k}"] svg`);
      if (!(await fig.count()) || !(await fig.isVisible())) continue;
      await fig.scrollIntoViewIfNeeded();
      const pts = await fig.evaluate((s) => [...s.querySelectorAll('g:not([pointer-events]) circle, g:not([pointer-events]) rect')].map((c) => {
        const b = c.getBBox(); return [b.x + b.width / 2, b.y + Math.min(b.height / 2, 4)];
      }).filter(([x]) => x > 0));
      const caja = await fig.boundingBox();
      for (const [cx, cy] of pts.slice(-2)) {
        await page.mouse.click(caja.x + cx, caja.y + cy);
        const linea = await fig.evaluate((s) => { const l = s.querySelector('g[pointer-events="none"] line'); return l && Number(l.getAttribute('x1')); });
        const abierta = await page.evaluate(() => document.getElementById('ficha')?.hidden === false);
        if (linea == null || Math.abs(linea - cx) > 2) { nota(esc.nombre, etiqueta, `${k}: al tocar un punto se marca otra salida`); break; }
        if (!abierta) { nota(esc.nombre, etiqueta, `${k}: al tocar un punto no se abre la ficha`); break; }
        await page.keyboard.press('Escape');
      }
    }
    for (const m of new Set(r.malos)) nota(esc.nombre, etiqueta, `Texto roto: ${m}`);
    for (const m of r.anchos) nota(esc.nombre, etiqueta, `Desborde: ${m}`);
    if (r.vacios.length && !esc.vacio) nota(esc.nombre, etiqueta, `Bloques vacíos: ${r.vacios.join(', ')}`);
    if (capturas && !safari) await page.screenshot({path: join(capturas, `${esc.nombre}-${motor}-${v.nombre}.png`), fullPage: true, scale: 'css'});
    await ctx.close();
  }
  await browser.close();
  }
  srv.close();
}

const unicos = [...new Set(fallos)];
if (capturas) writeFileSync(join(capturas, 'fallos.txt'), unicos.join('\n') + '\n');
console.log(unicos.length ? unicos.join('\n') : 'Sin fallos visibles.');
process.exitCode = unicos.length ? 1 : 0;
