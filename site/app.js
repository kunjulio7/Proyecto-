// Descifra data.enc.json con la contraseña del panel y ofrece a los dibujos
// una pequeña API `dash` (datos, cálculos, filtros y dibujos).
(() => {
  const CLAVE_KEY = 'pe-clave';
  const OBJ_KEY = 'pe-objetivos';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } }
  };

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

  window.dash = {
    colors: ['#fc5200', '#2f6fde', '#16a37a', '#8b5cf6', '#d6a20b', '#e0457b', '#64748b', '#0ea5e9', '#a3a3a3'],
    params: () => ({...params}),
    setParams(p) { params = {...params, ...p}; run(); },
    calc(id, o) { calcs[id] = o; },
    onData(f) { onData.push(f); },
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

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function descifrar(env, clave) {
    if (!window.crypto || !crypto.subtle) throw new Error('Este navegador no puede descifrar (hace falta abrir la web por https).');
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: b64(env.salt), iterations: env.iter},
      base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
    const plano = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(env.iv)}, key, b64(env.data));
    return JSON.parse(new TextDecoder().decode(plano));
  }

  const show = (id) => { for (const s of ['acceso', 'sin-datos', 'cargando', 'panel']) document.getElementById(s).hidden = s !== id; };

  function mostrar(datos) {
    Object.assign(D, datos.datasets);
    const years = [...new Set((D.actividades || []).map((a) => Number(String(a.fecha).slice(0, 4))))].sort((a, b) => b - a);
    const y = years.includes(thisYear) ? thisYear : (years[0] || thisYear);
    params = {inicio: `${y}-01-01T00:00:00`, fin: `${y}-12-31T23:59:59`};
    const nombre = (D.perfil && D.perfil[0] && D.perfil[0].nombre_completo) || '';
    if (nombre) { const n = document.getElementById('nombre-atleta'); if (n) n.textContent = nombre; }
    const sel = document.getElementById('anio');
    sel.replaceChildren(...years.map((v) => new Option(String(v), String(v))));
    sel.value = String(y);
    const d = new Date(datos.generado);
    document.getElementById('actualizado').textContent = d.toLocaleString('es-ES', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'}) +
      (datos.pendientes > 0 ? ` (aún descargando el detalle de ${datos.pendientes} actividades)` : '');
    show('panel');
    run();
    let t;
    new ResizeObserver(() => { clearTimeout(t); t = setTimeout(run, 150); }).observe(document.body);
    document.body.dataset.ready = '1';
  }

  window.dashBoot = async () => {
    let env;
    try {
      const r = await fetch('data.enc.json', {cache: 'no-cache'});
      if (!r.ok) throw new Error(String(r.status));
      env = await r.json();
    } catch { show('sin-datos'); return; }

    const guardada = store.get(CLAVE_KEY);
    if (guardada) {
      let datos = null;
      try { datos = await descifrar(env, guardada); } catch { store.del(CLAVE_KEY); }
      if (datos) { mostrar(datos); return; }
    }
    show('acceso');
    document.getElementById('form-acceso').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const clave = document.getElementById('clave').value;
      let datos = null;
      try { datos = await descifrar(env, clave); } catch { datos = null; }
      if (!datos) { document.getElementById('clave-mal').hidden = false; return; }
      if (document.getElementById('recordar').checked) store.set(CLAVE_KEY, clave);
      mostrar(datos);
    });
  };

  document.addEventListener('click', (ev) => {
    if (ev.target && ev.target.id === 'salir') { ev.preventDefault(); store.del(CLAVE_KEY); location.reload(); }
  });
})();
