// Formatos, cálculos y controles del panel. Los datos ya llegan con forma de filas
// desde data.enc.json (ver scripts/actualizar-datos.mjs).
{
  const LOC = d3.formatLocale({decimal: ',', thousands: '.', grouping: [3], currency: ['', ' €']});
  const fInt = LOC.format(',.0f');
  const f1 = LOC.format(',.1f');
  const f2 = LOC.format(',.2f');
  const DEP = {GravelRide: 'Gravel', MountainBikeRide: 'MTB', Ride: 'Carretera', VirtualRide: 'Rodillo', EBikeRide: 'E-bike', EMountainBikeRide: 'E-MTB', Walk: 'Caminata', Hike: 'Senderismo', Run: 'Carrera', TrailRun: 'Trail', WeightTraining: 'Fuerza', Swim: 'Natación', Workout: 'Entreno', Yoga: 'Yoga'};
  const ORDER = ['GravelRide', 'MountainBikeRide', 'Ride', 'VirtualRide', 'Walk', 'Hike', 'Run', 'TrailRun', 'WeightTraining'];
  const dep = (s) => DEP[s] || s;
  // Colores por disciplina y por métrica como variables CSS: se adaptan solos al tema claro u oscuro.
  const colOf = (s) => { const i = ORDER.indexOf(s); return `var(--cat-${((i < 0 ? ORDER.length : i) % 9) + 1})`; };
  const MC = {km: 'var(--m-km)', desnivel_m: 'var(--m-des)', horas: 'var(--m-h)', actividades: 'var(--m-act)'};
  const parse = (s) => new Date(String(s).slice(0, 19) + 'Z');
  const fDia = d3.utcFormat('%d/%m');
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fFecha = (d) => `${d.getUTCDate()} ${MES[d.getUTCMonth()]}`;
  const year = () => Number(String(dash.params().inicio || '').slice(0, 4)) || new Date().getFullYear();
  const UNIT = {km: 'km', desnivel_m: 'm', horas: 'h', actividades: ''};
  window.pe = {LOC, fInt, f1, f2, dep, colOf, MC, parse, fDia, fFecha, year, ORDER, UNIT, MES, metric: 'km', metrics: {acum: 'km', historial: 'km', meses: 'km', zonas: 'zfc'}};

  // Objetivos por defecto si no has guardado los tuyos en este navegador.
  const OBJETIVOS = {km: 14000, desnivel_m: 250000, horas: 700, actividades: 420};

  dash.calc('resumen', {
    inputs: ['actividades'],
    fn: (actividades) => {
      const t = {actividades: 0, km: 0, desnivel_m: 0, horas: 0, kudos: 0, prs: 0, km_28d: 0, km_28d_prev: 0};
      const now = Date.now(), d28 = 28 * 864e5;
      for (const a of actividades) {
        t.actividades++; t.km += +a.km || 0; t.desnivel_m += +a.desnivel_m || 0; t.horas += +a.horas || 0;
        t.kudos += +a.kudos || 0; t.prs += +a.prs || 0;
        const age = now - parse(a.fecha).getTime();
        if (age >= 0 && age < d28) t.km_28d += +a.km || 0; else if (age >= d28 && age < 2 * d28) t.km_28d_prev += +a.km || 0;
      }
      for (const k in t) t[k] = Math.round(t[k]);
      return [t];
    }
  });

  dash.calc('progreso', {
    inputs: ['actividades', 'objetivos'],
    fn: (actividades, objetivos) => {
      const y = year();
      const g = {...OBJETIVOS};
      for (const o of objetivos || []) for (const k in g) if (Number(o[k]) > 0) g[k] = Number(o[k]);
      const ini = Date.UTC(y, 0, 1), fin = Date.UTC(y + 1, 0, 1), now = Date.now();
      const frac = Math.min(1, Math.max(0, (now - ini) / (fin - ini)));
      const tot = {km: 0, desnivel_m: 0, horas: 0, actividades: 0};
      for (const a of actividades) { tot.km += +a.km || 0; tot.desnivel_m += +a.desnivel_m || 0; tot.horas += +a.horas || 0; tot.actividades += 1; }
      const semanas = Math.max(0, (fin - Math.max(now, ini)) / (7 * 864e5));
      return Object.keys(g).map((m) => ({metrica: m, actual: Math.round(tot[m]), meta: g[m], pct: Math.round(tot[m] / g[m] * 100),
        esperado_pct: Math.round(frac * 100), proyeccion: frac > 0 ? Math.round(tot[m] / frac) : 0,
        por_semana: semanas >= 1 ? Math.round(Math.max(0, g[m] - tot[m]) / semanas) : 0}));
    }
  });

  dash.calc('por_deporte', {
    inputs: ['actividades'],
    fn: (actividades) => {
      const m = new Map();
      for (const a of actividades) {
        const r = m.get(a.deporte) || {deporte: dep(a.deporte), tipo: a.deporte, actividades: 0, km: 0, desnivel_m: 0, horas: 0};
        r.actividades++; r.km += +a.km || 0; r.desnivel_m += +a.desnivel_m || 0; r.horas += +a.horas || 0;
        m.set(a.deporte, r);
      }
      return [...m.values()].map((r) => ({...r, km: Math.round(r.km), desnivel_m: Math.round(r.desnivel_m), horas: Math.round(r.horas)})).sort((a, b) => b.horas - a.horas);
    }
  });

  // Mejores salidas del año, sacadas de las actividades (la API pública de Strava
  // no da las mejores potencias por duración).
  dash.calc('mejores', {
    inputs: ['actividades'],
    fn: (actividades) => {
      const bici = actividades.filter((a) => /Ride$/.test(a.deporte));
      const top = (arr, k) => arr.filter((a) => Number(a[k]) > 0).sort((a, b) => b[k] - a[k])[0];
      const out = [];
      const add = (tipo, a, k) => { if (a) out.push({tipo, deporte: a.deporte, valor: Number(a[k]), fecha: a.fecha, nombre: a.nombre}); };
      add('larga', top(bici, 'km'), 'km');
      add('desnivel', top(bici, 'desnivel_m'), 'desnivel_m');
      add('np', top(bici.filter((a) => a.horas >= 1), 'np'), 'np');
      // Descarta entradas manuales (p. ej. rodillo con 1 s de duración) que dan velocidades imposibles.
      add('rapida', top(bici.filter((a) => a.km >= 50 && a.horas >= 1 && a.vel_kmh <= 70), 'vel_kmh'), 'vel_kmh');
      add('esfuerzo', top(actividades, 'esfuerzo'), 'esfuerzo');
      return out;
    }
  });

  // Hasta qué día del año comparar: hoy si es la temporada en curso, el año entero si no.
  const corte = (y) => {
    const hoy = new Date();
    return y === hoy.getFullYear() ? `${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}T23:59:59` : '12-31T23:59:59';
  };
  const sumar = (arr) => {
    const t = {km: 0, desnivel_m: 0, horas: 0, actividades: 0};
    for (const a of arr) { t.km += +a.km || 0; t.desnivel_m += +a.desnivel_m || 0; t.horas += +a.horas || 0; t.actividades += 1; }
    return t;
  };

  // Temporada elegida frente a la anterior, ambas hasta la misma fecha.
  dash.calc('comparativa', {
    inputs: ['todas'],
    fn: (todas) => {
      const y = year(), c = corte(y);
      const enRango = (yy) => todas.filter((a) => a.fecha.startsWith(String(yy)) && a.fecha.slice(5) <= c);
      const act = sumar(enRango(y)), ant = sumar(enRango(y - 1));
      return Object.keys(act).map((m) => ({metrica: m, anio_anterior: y - 1, actual: Math.round(act[m]), anterior: Math.round(ant[m]),
        dif_pct: ant[m] > 0 ? Math.round((act[m] / ant[m] - 1) * 100) : null}));
    }
  });

  dash.calc('por_anio', {
    inputs: ['todas'],
    fn: (todas) => {
      const m = new Map();
      for (const a of todas) {
        const y = Number(a.fecha.slice(0, 4));
        const t = m.get(y) || {anio: y, km: 0, desnivel_m: 0, horas: 0, actividades: 0};
        t.km += +a.km || 0; t.desnivel_m += +a.desnivel_m || 0; t.horas += +a.horas || 0; t.actividades++;
        m.set(y, t);
      }
      const hoy = new Date(), yh = hoy.getFullYear();
      const frac = (hoy - new Date(yh, 0, 1)) / (new Date(yh + 1, 0, 1) - new Date(yh, 0, 1));
      return [...m.values()].sort((a, b) => a.anio - b.anio).map((t) => {
        const r = {anio: t.anio, km: Math.round(t.km), desnivel_m: Math.round(t.desnivel_m), horas: Math.round(t.horas), actividades: t.actividades};
        if (t.anio === yh && frac > 0) for (const k of ['km', 'desnivel_m', 'horas']) r[k + '_proy'] = Math.round(t[k] / frac);
        return r;
      });
    }
  });

  dash.calc('por_mes', {
    inputs: ['todas'],
    fn: (todas) => {
      const y = year();
      const rows = Array.from({length: 12}, (_, i) => ({mes: i + 1, km: 0, desnivel_m: 0, horas: 0, km_ant: 0, desnivel_m_ant: 0, horas_ant: 0}));
      for (const a of todas) {
        const yy = Number(a.fecha.slice(0, 4)), mm = Number(a.fecha.slice(5, 7)) - 1;
        const suf = yy === y ? '' : yy === y - 1 ? '_ant' : null;
        if (suf === null) continue;
        rows[mm]['km' + suf] += +a.km || 0; rows[mm]['desnivel_m' + suf] += +a.desnivel_m || 0; rows[mm]['horas' + suf] += +a.horas || 0;
      }
      return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v)])));
    }
  });

  dash.calc('bicis', {
    inputs: ['actividades', 'material'],
    fn: (actividades, material) => {
      const nombres = new Map(material.map((g) => [g.id, g.nombre]));
      const m = new Map();
      for (const a of actividades) {
        if (!/Ride$/.test(a.deporte)) continue;
        const id = a.material || 'sin';
        const r = m.get(id) || {id, nombre: id === 'sin' ? 'Sin bici asignada' : (nombres.get(id) || 'Bici retirada'), km: 0, salidas: 0};
        r.km += +a.km || 0; r.salidas++;
        m.set(id, r);
      }
      return [...m.values()].map((r) => ({...r, km: Math.round(r.km)})).sort((a, b) => b.km - a.km);
    }
  });

  // Forma (CTL), fatiga (ATL) y frescura (TSB) con el esfuerzo relativo como carga diaria.
  dash.calc('carga', {
    inputs: ['todas'],
    fn: (todas) => {
      const dia = new Map();
      for (const a of todas) { const k = a.fecha.slice(0, 10); dia.set(k, (dia.get(k) || 0) + (+a.esfuerzo || 0)); }
      if (!dia.size) return [];
      const ini = new Date([...dia.keys()].sort()[0] + 'T00:00:00Z'), hoy = new Date();
      const fin = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()));
      let ctl = 0, atl = 0;
      const out = [];
      for (let d = ini; d <= fin; d = new Date(d.getTime() + 864e5)) {
        const k = d.toISOString().slice(0, 10), c = dia.get(k) || 0;
        const tsb = ctl - atl;
        ctl += (c - ctl) / 42; atl += (c - atl) / 7;
        out.push({fecha: k, carga: c, forma: Math.round(ctl), fatiga: Math.round(atl), frescura: Math.round(tsb)});
      }
      return out.slice(-182);
    }
  });

  const DUR = [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600, 5400, 7200, 10800];
  dash.calc('curva', {
    inputs: ['detalles', 'perfil'],
    fn: (detalles, perfil) => {
      const y = String(year()), hace42 = new Date(Date.now() - 42 * 864e5).toISOString().slice(0, 19);
      const kg = Number(perfil[0]?.peso_kg) || null;
      const n = {temporada: 0, reciente: 0};
      const best = Object.fromEntries(DUR.map((d) => [d, {d, temporada: null, t_fecha: null, reciente: null, wkg: null}]));
      for (const a of detalles) {
        if (!a.curva) continue;
        const enT = a.fecha.startsWith(y), enR = a.fecha >= hace42;
        if (enT) n.temporada++;
        if (enR) n.reciente++;
        for (const d of DUR) {
          const v = a.curva[d];
          if (!v) continue;
          if (enT && v > (best[d].temporada || 0)) { best[d].temporada = v; best[d].t_fecha = a.fecha; }
          if (enR && v > (best[d].reciente || 0)) best[d].reciente = v;
        }
      }
      return DUR.map((d) => ({...best[d], wkg: kg && best[d].temporada ? Math.round(best[d].temporada / kg * 100) / 100 : null, n_temporada: n.temporada, n_reciente: n.reciente}));
    }
  });

  dash.calc('zonas_sem', {
    inputs: ['detalles'],
    fn: (detalles) => {
      const lunes = (s) => { const d = new Date(s.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
      const hoy = new Date().toISOString().slice(0, 10);
      const semanas = [];
      for (let i = 11; i >= 0; i--) { const d = new Date(lunes(hoy) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 7 * i); semanas.push(d.toISOString().slice(0, 10)); }
      const m = new Map(semanas.map((s) => [s, {semana: s, zfc: [], zw: []}]));
      for (const a of detalles) {
        const r = m.get(lunes(a.fecha));
        if (!r) continue;
        for (const k of ['zfc', 'zw']) (a[k] || []).forEach((v, i) => { r[k][i] = (r[k][i] || 0) + v / 3600; });
      }
      return [...m.values()];
    }
  });

  dash.calc('logros', {
    inputs: ['segmentos'],
    fn: (segmentos) => [...segmentos].sort((a, b) => b.fecha.localeCompare(a.fecha) || (a.kom_rank || 99) - (b.kom_rank || 99))
  });

  // Carreras de la temporada elegida (las de todos los años están en 'carreras').
  dash.calc('carreras_temp', {
    inputs: ['carreras'],
    fn: (carreras) => {
      const y = String(year());
      return carreras.filter((c) => c.fecha.startsWith(y)).sort((a, b) => b.fecha.localeCompare(a.fecha));
    }
  });

  dash.calc('wkg', {
    inputs: ['zonas', 'perfil'],
    fn: (zonas, perfil) => {
      const ftp = Number(zonas[0]?.ftp), kg = Number(perfil[0]?.peso_kg);
      return ftp > 0 && kg > 0 ? Math.round(ftp / kg * 100) / 100 : null;
    }
  });

  for (const sel of document.querySelectorAll('#anio')) {
    sel.value = String(year());
    sel.addEventListener('change', () => {
      const y = Number(sel.value);
      dash.setParams({inicio: `${y}-01-01T00:00:00`, fin: `${y}-12-31T23:59:59`});
    });
  }
  for (const g of document.querySelectorAll('.pe-tabs')) {
    const target = g.dataset.for || 'acum';
    for (const b of g.querySelectorAll('button')) {
      b.addEventListener('click', () => {
        window.pe.metrics[target] = b.dataset.m;
        if (target === 'acum') window.pe.metric = b.dataset.m;
        for (const o of g.querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b));
        for (const n of [target, target + '_leyenda', target + '_nota']) dash.draw(n);
      });
    }
  }

  dash.onData(() => {
    const enCurso = year() >= new Date().getFullYear();
    for (const e of document.querySelectorAll('.pe-curso')) e.hidden = !enCurso;
    for (const e of document.querySelectorAll('.pe-pasado')) e.hidden = enCurso;
  });

  for (const d of document.querySelectorAll('#logros-mas')) {
    d.addEventListener('toggle', () => {
      window.pe.logrosTodos = d.open;
      for (const tr of document.querySelectorAll('.pe-extra')) tr.hidden = !d.open;
      d.querySelector('summary').textContent = d.open ? 'Ver menos' : 'Ver más logros';
    });
  }

  // Navegación por secciones: marca el chip de la sección visible y lo mantiene a la vista.
  for (const nav of document.querySelectorAll('.pe-nav')) {
    const links = [...nav.querySelectorAll('a[href^="#"]')];
    const targets = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    const marcar = (a) => {
      if (!a || a.getAttribute('aria-current') === 'true') return;
      for (const o of links) o.toggleAttribute('aria-current', o === a);
      a.setAttribute('aria-current', 'true');
      const l = a.offsetLeft - nav.offsetLeft, r = l + a.offsetWidth;
      if (l < nav.scrollLeft || r > nav.scrollLeft + nav.clientWidth) nav.scrollTo({left: Math.max(0, l - 16), behavior: 'smooth'});
    };
    for (const a of links) a.addEventListener('click', () => marcar(a));
    let raf = 0;
    const alScroll = () => {
      raf = 0;
      const top = (document.querySelector('.pe-top')?.offsetHeight || 0) + 90;
      let act = targets[0];
      for (const t of targets) if (t.getBoundingClientRect().top <= top) act = t;
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) act = targets[targets.length - 1];
      marcar(links[targets.indexOf(act)]);
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(alScroll); }, {passive: true});
  }

  const ids = {km: 'g-km', desnivel_m: 'g-desnivel', horas: 'g-horas', actividades: 'g-act'};
  dash.onData(() => {
    const p = dash.data('progreso');
    if (p.status !== 'ok' || !p.data) return;
    for (const r of p.data) {
      for (const inp of document.querySelectorAll('#' + ids[r.metrica])) if (document.activeElement !== inp) inp.value = r.meta;
    }
  });
  for (const form of document.querySelectorAll('#form-objetivos')) {
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const row = {};
      for (const k in ids) { const v = Number(form.querySelector('#' + ids[k])?.value); if (v > 0) row[k] = v; }
      const ok = dash.saveObjetivos(row);
      for (const e of document.querySelectorAll('#g-ok')) e.hidden = !ok;
      for (const e of document.querySelectorAll('#g-err')) e.hidden = ok;
    });
  }
}
