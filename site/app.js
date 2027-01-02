// Descifra data.enc.json con la contraseña del panel y ofrece a los dibujos
// una pequeña API `dash` (datos, cálculos, filtros y dibujos).
//
// La contraseña no se guarda: con «Recordar» se guarda en IndexedDB la clave AES ya
// derivada, marcada como no extraíble (el navegador puede usarla, pero ni la página
// ni una extensión pueden leer sus bytes).
(() => {
  const CLAVE_ANTIGUA = 'pe-clave';     // versiones anteriores guardaban la contraseña: se borra
  const OBJ_KEY = 'pe-objetivos';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } }
  };

  // --- Clave guardada en IndexedDB ---------------------------------------------
  const idb = (modo, f) => new Promise((ok, mal) => {
    let req;
    try { req = indexedDB.open('panel-entreno', 1); } catch (e) { mal(e); return; }
    req.onupgradeneeded = () => req.result.createObjectStore('claves');
    req.onerror = () => mal(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction('claves', modo), r = f(tx.objectStore('claves'));
      tx.oncomplete = () => { ok(r && 'result' in r ? r.result : undefined); req.result.close(); };
      tx.onerror = () => mal(tx.error);
    };
  });
  const claveGuardada = (id) => idb('readonly', (s) => s.get(id)).catch(() => null);
  const guardarClave = (id, key) => idb('readwrite', (s) => s.put(key, id)).catch(() => null);
  const borrarClaves = () => idb('readwrite', (s) => s.clear()).catch(() => null);

  const D = {};
  const calcs = {};
  const draws = new Map();
  const onData = [];
  let cache = {};
  const thisYear = new Date().getFullYear();
  let params = {inicio: `${thisYear}-01-01T00:00:00`, fin: `${thisYear}-12-31T23:59:59`};

  const run = () => {
    cache = {};
    for (const f of onData) { try { f(); } catch (e) { console.error(e); } }
    for (const [name, f] of draws) {
      for (const el of document.querySelectorAll(`[data-draw="${name}"]`)) { try { f(el); } catch (e) { console.error(name, e); } }
    }
  };

  // Fecha local (no UTC) en formato AAAA-MM-DD: las actividades de Strava vienen en hora local.
  const hoyLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  window.dash = {
    colors: ['#fc5200', '#2f6fde', '#16a37a', '#8b5cf6', '#d6a20b', '#e0457b', '#64748b', '#0ea5e9', '#a3a3a3'],
    params: () => ({...params}),
    setParams(p) { params = {...params, ...p}; run(); },
    calc(id, o) { calcs[id] = o; },
    onData(f) { onData.push(f); },
    hoyLocal,
    redibujar: run,
    draw(name, f) {
      if (f) { draws.set(name, f); return; }
      const g = draws.get(name);
      if (g) for (const el of document.querySelectorAll(`[data-draw="${name}"]`)) g(el);
    },
    data(id) {
      if (id in cache) return cache[id];
      let out;
      if (id === 'objetivos') {
        let o = [];
        try { const s = store.get(OBJ_KEY); if (s) o = [JSON.parse(s)]; } catch { o = []; }
        out = {status: 'ok', data: o};
      } else if (id === 'todas') {
        out = {status: 'ok', data: D.actividades || []};
      } else if (id === 'actividades') {
        const y = params.inicio.slice(0, 4);
        out = {status: 'ok', data: (D.actividades || []).filter((a) => String(a.fecha).startsWith(y))};
      } else if (calcs[id]) {
        const c = calcs[id];
        out = {status: 'ok', data: c.fn(...c.inputs.map((i) => dash.data(i).data))};
      } else {
        out = {status: D[id] ? 'ok' : 'error', data: D[id] || []};
      }
      cache[id] = out;
      return out;
    },
    saveObjetivos(row) { const ok = store.set(OBJ_KEY, JSON.stringify(row)); run(); return ok; }
  };

  // --- Descifrado ----------------------------------------------------------------
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const idClave = (env) => `${env.salt}:${env.iter}`;
  async function derivar(env, clave) {
    if (!window.crypto || !crypto.subtle) throw new Error('Este navegador no puede descifrar (hace falta abrir la web por https).');
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: b64(env.salt), iterations: env.iter},
      base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  }
  async function abrir(env, key) {
    const plano = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(env.iv)}, key, b64(env.data));
    let bytes = new Uint8Array(plano);
    if (env.gz) {
      if (!('DecompressionStream' in window)) throw new Error('Actualiza el navegador para ver el panel.');
      bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  // Actividades por columnas → filas.
  const deColumnas = (t) => (t && Array.isArray(t.cols) ? t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]]))) : t);

  const show = (id) => { for (const s of ['acceso', 'sin-datos', 'cargando', 'panel']) document.getElementById(s).hidden = s !== id; };

  function mostrar(datos) {
    const ds = datos.datasets || {};
    const todas = deColumnas(ds.actividades) || [];
    // Las actividades grabadas dos veces no suman: se quedan fuera de todos los cálculos.
    Object.assign(D, ds, {actividades: todas.filter((a) => !a.dup), duplicadas: todas.filter((a) => a.dup)});
    // Las carreras opcionales (prioridad O, sin decidir) solo salen en la lista del calendario:
    // el plan, la puesta a punto y las guías no las ven.
    const cal = ds.calendario || [];
    Object.assign(D, {calendario: cal.filter((r) => r.prioridad !== 'O'), opcionales: cal.filter((r) => r.prioridad === 'O')});
    const years = [...new Set(D.actividades.map((a) => Number(String(a.fecha).slice(0, 4))))].sort((a, b) => b - a);
    const y = years.includes(thisYear) ? thisYear : (years[0] || thisYear);
    params = {inicio: `${y}-01-01T00:00:00`, fin: `${y}-12-31T23:59:59`};
    const nombre = (D.perfil && D.perfil[0] && D.perfil[0].nombre_completo) || '';
    if (nombre) for (const n of document.querySelectorAll('.pe-nombre')) n.textContent = nombre;
    const sel = document.getElementById('anio');
    sel.replaceChildren(...years.map((v) => new Option(String(v), String(v))));
    sel.value = String(y);
    const d = new Date(datos.generado);
    document.getElementById('actualizado').textContent = d.toLocaleString('es-ES', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'}) +
      (datos.pendientes > 0 ? ` (aún descargando el detalle de ${datos.pendientes} actividades)` : '') +
      (D.duplicadas.length ? ` · ${D.duplicadas.length === 1 ? '1 actividad duplicada no se cuenta' : `${D.duplicadas.length} actividades duplicadas no se cuentan`}` : '');
    show('panel');
    run();
    // Solo se redibuja si cambia el ancho (no al abrir un desplegable o cambiar el alto).
    let t, ancho = document.body.clientWidth;
    new ResizeObserver(() => {
      if (document.body.clientWidth === ancho) return;
      ancho = document.body.clientWidth;
      clearTimeout(t); t = setTimeout(run, 150);
    }).observe(document.body);
    document.body.dataset.ready = '1';
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  }

  window.dashBoot = async () => {
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
    // Hasta 3 intentos: con cobertura floja la primera descarga puede cortarse.
    let env = null, fallo = '';
    for (let i = 0; i < 3 && !env; i++) {
      if (i) await new Promise((ok) => setTimeout(ok, 1500 * i));
      try {
        const r = await fetch('data.enc.json', {cache: 'no-cache'});
        if (r.status === 404) { fallo = '404'; break; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        env = await r.json();
      } catch (e) { fallo = e?.message || 'red'; }
    }
    if (!env) {
      // 404: de verdad no hay datos publicados. Otro fallo: problema de conexión.
      const red = fallo !== '404';
      for (const e of document.querySelectorAll('.pe-sin-nada')) e.hidden = red;
      for (const e of document.querySelectorAll('.pe-sin-red')) e.hidden = !red;
      const det = document.getElementById('sin-datos-det');
      if (det) det.textContent = red ? `Detalle: ${fallo}` : '';
      show('sin-datos');
      return;
    }

    // 1) Clave ya guardada en este dispositivo.
    const key = await claveGuardada(idClave(env));
    if (key) {
      let datos = null;
      try { datos = await abrir(env, key); } catch { datos = null; }
      if (datos) { mostrar(datos); return; }
    }
    // 2) Versiones anteriores guardaban la contraseña en claro: se usa una vez y se borra.
    const antigua = store.get(CLAVE_ANTIGUA);
    store.del(CLAVE_ANTIGUA);
    if (antigua) {
      try {
        const k = await derivar(env, antigua), datos = await abrir(env, k);
        await guardarClave(idClave(env), k);
        mostrar(datos); return;
      } catch { /* contraseña cambiada: se pide de nuevo */ }
    }
    show('acceso');
    document.getElementById('form-acceso').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = ev.target.querySelector('button'); btn.disabled = true;
      let datos = null, k = null;
      try { k = await derivar(env, document.getElementById('clave').value); datos = await abrir(env, k); } catch { datos = null; }
      btn.disabled = false;
      if (!datos) { document.getElementById('clave-mal').hidden = false; return; }
      if (document.getElementById('recordar').checked) await guardarClave(idClave(env), k);
      mostrar(datos);
    });
  };

  document.addEventListener('click', async (ev) => {
    if (ev.target && ev.target.id === 'salir') { ev.preventDefault(); store.del(CLAVE_ANTIGUA); await borrarClaves(); location.reload(); }
  });
})();
