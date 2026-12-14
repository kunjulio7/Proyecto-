// Formulario «Anotar cómo estás»: cifra la nota en el navegador con la clave pública
// del panel (X25519 + AES-GCM, el mismo formato que scripts/sensaciones-chat.mjs) y la
// añade a plan/sensaciones.cifrado con la API de GitHub. El token de GitHub se guarda
// solo en este dispositivo (localStorage) y nunca sale hacia otro sitio que api.github.com.
(() => {
  const P = window.pe || (window.pe = {});
  const TOKEN = 'pe-gh-token', RUTA = 'plan/sensaciones.cifrado';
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

  // "AAAA-MM-DD | piernas 2 · energía 5 · dormí 7 h · sueño 6"
  P.textoSens = ({dia, piernas, energia, sueno, horas}) => {
    const partes = [];
    if (piernas) partes.push(`piernas ${piernas}`);
    if (energia) partes.push(`energía ${energia}`);
    // Las horas antes que la nota de sueño: el lector se queda con la primera nota sin unidad.
    if (horas) partes.push(`dormí ${String(horas).replace(',', '.')} h`);
    if (sueno) partes.push(`sueño ${sueno}`);
    return `${dia} | ${partes.join(' · ')}`;
  };

  async function guardarEnGithub(repo, token, linea) {
    const url = `https://api.github.com/repos/${repo}/contents/${RUTA}`;
    const h = {Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'};
    for (let intento = 0; intento < 2; intento++) {
      const r = await fetch(`${url}?ref=main`, {headers: h, cache: 'no-store'});
      if (r.status === 401) throw new Error('token');
      if (!r.ok && r.status !== 404) throw new Error(r.status === 403 ? 'permiso' : 'red');
      const actual = r.ok ? await r.json() : null;
      let texto = actual ? new TextDecoder().decode(deB64(actual.content.replace(/\s/g, ''))) : '# Sensaciones cifradas (una nota por línea). Ver scripts/sensaciones-chat.mjs.\n';
      if (!texto.endsWith('\n')) texto += '\n';
      const cuerpo = {message: 'Sensaciones (cifradas)', branch: 'main', content: b64(enc.encode(texto + linea + '\n'))};
      if (actual) cuerpo.sha = actual.sha;
      const w = await fetch(url, {method: 'PUT', headers: {...h, 'Content-Type': 'application/json'}, body: JSON.stringify(cuerpo)});
      if (w.ok) return;
      if (w.status === 401) throw new Error('token');
      if (w.status === 403 || w.status === 404) throw new Error('permiso');
      if (w.status !== 409 && w.status !== 422) throw new Error('red');
    }
    throw new Error('red');
  }
  P.guardarSensGithub = guardarEnGithub;

  const $ = (id) => document.getElementById(id);
  if (typeof document === 'undefined') return;
  const caja = $('sens-form');
  if (!caja || !window.dash) return;
  const store = {get: () => { try { return localStorage.getItem(TOKEN); } catch { return null; } },
    set: (v) => { try { localStorage.setItem(TOKEN, v); } catch { /* sin almacenamiento */ } },
    del: () => { try { localStorage.removeItem(TOKEN); } catch { /* sin almacenamiento */ } }};
  for (const id of ['sens-piernas', 'sens-energia', 'sens-sueno']) {
    const s = $(id);
    s.append(new Option('—', ''));
    for (let i = 10; i >= 1; i--) s.append(new Option(String(i), String(i)));
  }
  const msg = (t, mal) => { $('sens-msg').textContent = t; $('sens-msg').classList.toggle('pe-bad', !!mal); };
  const vista = () => {
    const hay = !!store.get();
    $('sens-anotar').hidden = !hay; $('sens-token').hidden = hay; $('sens-olvidar').hidden = !hay;
    if (!$('sens-dia').value) $('sens-dia').value = window.dash.hoyLocal ? window.dash.hoyLocal() : new Date().toISOString().slice(0, 10);
  };
  let cfg = null;
  window.dash.onData(() => {
    cfg = (window.dash.data('sens_chat')?.data || [])[0] || null;
    caja.hidden = !(cfg && cfg.pub && cfg.repo && crypto?.subtle);
    if (!caja.hidden) vista();
  });
  $('sens-token').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = $('sens-token-v').value.trim();
    if (!/^(github_pat_|ghp_)\w{20,}$/.test(t)) { msg('Ese token no parece de GitHub: empieza por github_pat_.', true); return; }
    store.set(t); $('sens-token-v').value = ''; msg(''); vista();
  });
  $('sens-olvidar').addEventListener('click', () => { store.del(); msg('Token borrado de este dispositivo.'); vista(); });
  $('sens-anotar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = {dia: $('sens-dia').value, piernas: $('sens-piernas').value, energia: $('sens-energia').value, sueno: $('sens-sueno').value, horas: $('sens-horas').value};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.dia) || !(v.piernas || v.energia || v.sueno)) { msg('Elige el día y al menos una nota.', true); return; }
    const btn = e.submitter || $('sens-anotar').querySelector('button');
    btn.disabled = true; msg('Guardando…');
    try {
      await guardarEnGithub(cfg.repo, store.get(), await cifrarSens(cfg.pub, P.textoSens(v)));
      msg('Guardado. Aparecerá en el gráfico en unos minutos, cuando termine la publicación.');
      for (const id of ['sens-piernas', 'sens-energia', 'sens-sueno', 'sens-horas']) $(id).value = '';
    } catch (err) {
      msg(err.message === 'token' ? 'GitHub no acepta el token (¿caducado?). Bórralo y pega uno nuevo.'
        : err.message === 'permiso' ? 'El token no tiene permiso de escritura en el repositorio del panel.'
        : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.', true);
    } finally { btn.disabled = false; }
  });
})();
