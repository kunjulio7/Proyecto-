// Formulario «Anotar cómo estás»: cifra la nota en el navegador con la clave pública
// del panel (X25519 + AES-GCM, el mismo formato que scripts/sensaciones-chat.mjs) y la
// añade a plan/sensaciones.cifrado con la API de GitHub. El token de GitHub se guarda en
// este dispositivo (localStorage) y, cifrado del mismo modo, en plan/token.cifrado: el
// workflow lo mete en los datos cifrados con la contraseña y así cualquier dispositivo que
// abra el panel lo recibe. En claro solo viaja a api.github.com.
(() => {
  const P = window.pe || (window.pe = {});
  const TOKEN = 'pe-gh-token', OLVIDADO = 'pe-gh-token-olvidado', RUTA = 'plan/sensaciones.cifrado', RUTA_TOKEN = 'plan/token.cifrado';
  const TOKEN_RE = /^(github_pat_|ghp_)\w{20,}$/;
  const enc = new TextEncoder();
  const b64 = (u8) => btoa(String.fromCharCode(...u8));
  const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function cifrarSens(pubB64, texto) {
    const S = crypto.subtle;
    const pub = await S.importKey('raw', deB64(pubB64), {name: 'X25519'}, false, []);
    const eph = await S.generateKey({name: 'X25519'}, true, ['deriveBits']);
    const comun = await S.deriveBits({name: 'X25519', public: pub}, eph.privateKey, 256);
    const epk = new Uint8Array(await S.exportKey('raw', eph.publicKey));
    const ikm = await S.importKey('raw', comun, 'HKDF', false, ['deriveKey']);
    const k = await S.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: epk, info: enc.encode('pe-sensaciones-chat')}, ikm, {name: 'AES-GCM', length: 256}, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await S.encrypt({name: 'AES-GCM', iv}, k, enc.encode(texto)));
    return [epk, iv, ct].map(b64).join('.');
  }
  P.cifrarSens = cifrarSens;

  // "AAAA-MM-DD | piernas 2 · energía 5 · dormí 7 h · sueño 6 · hc 300 g"
  P.textoSens = ({dia, piernas, energia, sueno, horas, hc, estomago}) => {
    const partes = [];
    if (piernas) partes.push(`piernas ${piernas}`);
    if (energia) partes.push(`energía ${energia}`);
    // Las horas antes que la nota de sueño: el lector se queda con la primera nota sin unidad.
    if (horas) partes.push(`dormí ${String(horas).replace(',', '.')} h`);
    if (sueno) partes.push(`sueño ${sueno}`);
    if (hc) partes.push(`hc ${Math.round(Number(String(hc).replace(',', '.')))} g`);
    if (estomago !== '' && estomago != null) partes.push(`estómago ${estomago}`);
    return `${dia} | ${partes.join(' · ')}`;
  };

  // Lee el archivo, lo cambia con `cambiar(texto)` y lo sube (reintenta si otro lo cambió a la vez).
  async function escribirEnGithub(repo, token, ruta, cambiar, mensaje) {
    const url = `https://api.github.com/repos/${repo}/contents/${ruta}`;
    const h = {Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'};
    for (let intento = 0; intento < 2; intento++) {
      const r = await fetch(`${url}?ref=main`, {headers: h, cache: 'no-store'});
      if (r.status === 401) throw new Error('token');
      if (!r.ok && r.status !== 404) throw new Error(r.status === 403 ? 'permiso' : 'red');
      const actual = r.ok ? await r.json() : null;
      const texto = actual ? new TextDecoder().decode(deB64(actual.content.replace(/\s/g, ''))) : null;
      const cuerpo = {message: mensaje, branch: 'main', content: b64(enc.encode(cambiar(texto)))};
      if (actual) cuerpo.sha = actual.sha;
      const w = await fetch(url, {method: 'PUT', headers: {...h, 'Content-Type': 'application/json'}, body: JSON.stringify(cuerpo)});
      if (w.ok) return;
      if (w.status === 401) throw new Error('token');
      if (w.status === 403 || w.status === 404) throw new Error('permiso');
      if (w.status !== 409 && w.status !== 422) throw new Error('red');
    }
    throw new Error('red');
  }
  // Sensaciones: siempre se AÑADE una línea; nunca se reescribe lo anterior.
  const guardarEnGithub = (repo, token, linea) => escribirEnGithub(repo, token, RUTA, (texto) => {
    let t = texto ?? '# Sensaciones cifradas (una nota por línea). Ver scripts/sensaciones-chat.mjs.\n';
    if (!t.endsWith('\n')) t += '\n';
    return t + linea + '\n';
  }, 'Sensaciones (cifradas)');
  // Token: un archivo aparte con una sola línea cifrada; el workflow lo mete en los datos
  // cifrados con la contraseña y así llega a cualquier dispositivo que abra el panel.
  P.guardarTokenGithub = async (repo, pub, token) => {
    const linea = await cifrarSens(pub, `token | ${token}`);
    await escribirEnGithub(repo, token, RUTA_TOKEN, () => `# Token de GitHub del formulario, cifrado. Ver scripts/sensaciones-chat.mjs.\n${linea}\n`, 'Token del formulario (cifrado)');
  };
  P.guardarSensGithub = guardarEnGithub;
  // Copia de los hidratos cifrada para Claude (otra clave, otro archivo, también solo añade).
  const RUTA_HC = 'plan/hidratos-claude.cifrado';
  const guardarHcClaude = (repo, token, linea) => escribirEnGithub(repo, token, RUTA_HC, (texto) => {
    let t = texto ?? '# Hidratos por salida, cifrados para Claude (clave en plan/clave-claude.pub). Ver scripts/sensaciones-chat.mjs.\n';
    if (!t.endsWith('\n')) t += '\n';
    return t + linea + '\n';
  }, 'Hidratos (cifrados)');

  const $ = (id) => document.getElementById(id);
  if (typeof document === 'undefined') return;
  const caja = $('sens-form');
  if (!caja || !window.dash) return;
  const ls = {get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } }};
  const store = {get: () => ls.get(TOKEN), set: (v) => { ls.set(TOKEN, v); ls.del(OLVIDADO); }, del: () => ls.del(TOKEN)};
  // Huella corta del token olvidado: para no volver a ponerlo solo, sin guardarlo en claro.
  const huella = async (t) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t))).slice(0, 9));
  // Sube el token cifrado si el panel aún no lo tiene (o tiene otro). Sin avisos si falla.
  const compartirToken = async () => {
    const t = store.get();
    if (!t || !cfg || cfg.token === t) return true;
    try { await P.guardarTokenGithub(cfg.repo, cfg.pub, t); cfg.token = t; return true; } catch { return false; }
  };
  const opciones = (s, min) => { s.append(new Option('—', '')); for (let i = 10; i >= min; i--) s.append(new Option(String(i), String(i))); };
  for (const id of ['sens-piernas', 'sens-energia', 'sens-sueno']) opciones($(id), 1);
  opciones($('sens-estomago'), 0);
  const msg = (t, mal) => { $('sens-msg').textContent = t; $('sens-msg').classList.toggle('pe-bad', !!mal); };
  const vista = () => {
    const hay = !!store.get();
    $('sens-anotar').hidden = !hay; $('sens-token').hidden = hay; $('sens-olvidar').hidden = !hay;
    if (!$('sens-dia').value) $('sens-dia').value = window.dash.hoyLocal ? window.dash.hoyLocal() : new Date().toISOString().slice(0, 10);
  };
  let cfg = null;
  window.dash.onData(async () => {
    cfg = (window.dash.data('sens_chat')?.data || [])[0] || null;
    caja.hidden = !(cfg && cfg.pub && cfg.repo && crypto?.subtle);
    if (caja.hidden) return;
    // Token guardado en el panel (cifrado con la contraseña): se pone solo en este dispositivo.
    if (!store.get() && cfg.token && TOKEN_RE.test(cfg.token) && ls.get(OLVIDADO) !== await huella(cfg.token)) store.set(cfg.token);
    // Al revés: este dispositivo tiene token y el panel ninguno → se comparte una vez.
    if (store.get() && !cfg.token) compartirToken();
    vista();
  });
  // «Hidratos de tu última salida», a la vista en Hoy: la salida en bici de 1,5 h o más
  // de los últimos 3 días, con una casilla y un botón. Guarda lo mismo que el formulario.
  const recienGuardado = new Map();
  P.cajaHidratos = () => {
    const hoy = window.dash.hoyLocal(), desde = P.addDias(hoy, -2);
    const a = (window.dash.data('todas')?.data || []).filter((x) => /Ride$/.test(x.deporte || '') && x.horas >= 1.5 && x.fecha.slice(0, 10) >= desde && x.fecha.slice(0, 10) <= hoy)
      .sort((x, y) => y.fecha.localeCompare(x.fecha))[0];
    if (!a) return null;
    const dia = a.fecha.slice(0, 10);
    const n = (window.dash.data('sensaciones')?.data || []).find((s) => s.id === a.id) || {};
    const g = recienGuardado.get(dia)?.hc ?? n.hc_g ?? (n.hc_gh ? Math.round(n.hc_gh * a.horas) : null);
    const est = recienGuardado.get(dia)?.estomago ?? n.estomago ?? null;
    const box = P.nodo('form', 'pe-hc');
    box.append(P.nodo('p', 'pe-eyebrow', 'Hidratos de tu última salida'));
    box.append(P.nodo('p', 'pe-s', `${a.nombre} · ${String(Math.round(a.horas * 10) / 10).replace('.', ',')} h${g ? ` · apuntado: ${g} g (${Math.round(g / a.horas)} g/h)` : ''}${est != null ? ` · estómago ${est}/10` : ''}`));
    const fila = P.nodo('div', 'pe-hc-fila');
    const inp = document.createElement('input');
    Object.assign(inp, {type: 'number', inputMode: 'numeric', min: 20, max: 3000, step: 5, placeholder: 'gramos, p. ej. 300'});
    inp.setAttribute('aria-label', 'Gramos de hidratos de la salida');
    const sel = document.createElement('select');
    sel.className = 'dash-select';
    sel.setAttribute('aria-label', 'Cómo te sentó al estómago (10 = perfecto)');
    sel.append(new Option('Estómago', ''));
    for (let i = 10; i >= 0; i--) sel.append(new Option(`${i}${i === 10 ? ' · perfecto' : i === 0 ? ' · fatal' : ''}`, String(i)));
    const btn = P.nodo('button', 'pe-btn', g ? 'Cambiar' : 'Guardar');
    btn.type = 'submit';
    fila.append(inp, sel, btn);
    const m = P.nodo('p', 'pe-s pe-msg', '');
    m.setAttribute('role', 'status');
    box.append(fila, m);
    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = inp.value === '' ? null : Number(inp.value), e2 = sel.value;
      if (v == null && e2 === '') { m.textContent = 'Pon los gramos de la salida, cómo te sentó al estómago o las dos cosas.'; return; }
      if (v != null && !(v >= 20 && v <= 3000)) { m.textContent = 'Pon los gramos totales de la salida, entre 20 y 3000.'; return; }
      if (!cfg || !cfg.pub || !cfg.repo) { m.textContent = 'Todavía no se puede guardar desde aquí: recarga el panel.'; return; }
      if (!store.get()) {
        m.textContent = 'Falta el token de GitHub en este navegador. Pégalo una vez en «Anotar cómo estás».';
        caja.open = true; caja.scrollIntoView({behavior: 'smooth', block: 'center'}); return;
      }
      btn.disabled = true; m.textContent = 'Guardando…';
      try {
        const texto = P.textoSens({dia, hc: v ?? '', estomago: e2});
        await guardarEnGithub(cfg.repo, store.get(), await cifrarSens(cfg.pub, texto));
        if (cfg.pub_claude) { try { await guardarHcClaude(cfg.repo, store.get(), await cifrarSens(cfg.pub_claude, texto)); } catch { /* la nota ya está guardada */ } }
        recienGuardado.set(dia, {hc: v ?? g, estomago: e2 === '' ? est : Number(e2)});
        m.textContent = `Guardado${v != null ? `: ${v} g, unos ${Math.round(v / a.horas)} g/h` : ''}${e2 !== '' ? `${v != null ? ',' : ':'} estómago ${e2}/10` : ''}. En unos minutos sale en el panel.`;
        inp.value = ''; sel.value = ''; btn.textContent = 'Cambiar';
      } catch (err) {
        m.textContent = err.message === 'token' ? 'GitHub no acepta el token (¿caducado?). Cámbialo en «Anotar cómo estás».' : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.';
      } finally { btn.disabled = false; }
    });
    return box;
  };
  $('sens-token').addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = $('sens-token-v').value.trim();
    if (!TOKEN_RE.test(t)) { msg('Ese token no parece de GitHub: empieza por github_pat_.', true); return; }
    store.set(t); $('sens-token-v').value = ''; vista();
    msg('Token guardado. Lo guardo también cifrado para tus otros dispositivos…');
    const ok = await compartirToken();
    msg(ok ? 'Token guardado. En unos minutos tus otros dispositivos lo tendrán solos al abrir el panel.'
      : 'Token guardado en este dispositivo, pero no se pudo copiar para los demás. Se intentará al guardar una nota.', !ok);
  });
  $('sens-olvidar').addEventListener('click', async () => {
    const t = store.get();
    store.del();
    if (t) ls.set(OLVIDADO, await huella(t));
    msg('Token borrado de este dispositivo. Pega uno nuevo y se copiará a los demás.'); vista();
  });
  $('sens-anotar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = {dia: $('sens-dia').value, piernas: $('sens-piernas').value, energia: $('sens-energia').value, sueno: $('sens-sueno').value, horas: $('sens-horas').value, hc: $('sens-hc').value, estomago: $('sens-estomago').value};
    if (v.hc && !(Number(v.hc) >= 20 && Number(v.hc) <= 3000)) { msg('Los hidratos van en gramos totales de la salida, entre 20 y 3000.', true); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.dia) || !(v.piernas || v.energia || v.sueno || v.hc || v.estomago)) { msg('Elige el día y al menos una nota.', true); return; }
    const btn = e.submitter || $('sens-anotar').querySelector('button');
    btn.disabled = true; msg('Guardando…');
    try {
      await guardarEnGithub(cfg.repo, store.get(), await cifrarSens(cfg.pub, P.textoSens(v)));
      if ((v.hc || v.estomago) && cfg.pub_claude) {
        try { await guardarHcClaude(cfg.repo, store.get(), await cifrarSens(cfg.pub_claude, P.textoSens({dia: v.dia, hc: v.hc, estomago: v.estomago}))); } catch { /* la nota ya está guardada */ }
      }
      msg('Guardado. Aparecerá en el gráfico en unos minutos, cuando termine la publicación.');
      compartirToken();
      for (const id of ['sens-piernas', 'sens-energia', 'sens-sueno', 'sens-horas', 'sens-hc', 'sens-estomago']) $(id).value = '';
    } catch (err) {
      msg(err.message === 'token' ? 'GitHub no acepta el token (¿caducado?). Bórralo y pega uno nuevo.'
        : err.message === 'permiso' ? 'El token no tiene permiso de escritura en el repositorio del panel.'
        : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.', true);
    } finally { btn.disabled = false; }
  });
})();
