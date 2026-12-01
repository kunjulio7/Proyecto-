// Plan de entrenamiento generado por el panel hacia el objetivo A (la carrera con
// prioridad A del calendario): bloques por fases con semanas 3+1, carga semanal que lleva
// tu forma al objetivo, carreras intermedias con su mini puesta a punto, y la semana
// actual día a día, que se reajusta con lo que vas haciendo.
{
  const P = window.pe;
  const {addDias, difDias, lunesDe} = P;
  const SEMANA_DEFECTO = [0, 1.5, 1.5, 1.5, 0, 5, 3.5];
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const r4 = (h) => Math.round(h * 4) / 4;
  const tssDe = (h, iF) => Math.round(h * iF * iF * 100);

  // Tipos de sesión: intensidad media (IF) y zona de vatios en % del FTP.
  const TIPOS = {
    descanso: {n: 'Descanso', iF: 0, d: 'Descanso total o paseo. El cuerpo asimila el trabajo cuando descansa.'},
    recup: {n: 'Recuperación', iF: 0.55, z: [0, 55], d: 'Rodaje muy suave en Z1, piernas sueltas y cadencia alta.'},
    z2: {n: 'Rodaje Z2', iF: 0.68, z: [56, 75], d: 'Resistencia aeróbica constante en Z2, cadencia fluida.'},
    fuerza: {n: 'Z2 + fuerza', iF: 0.7, z: [76, 90], d: 'Base en Z2 con 5 × 5 min en subida a 50–60 rpm en Z3 (fuerza en bici).'},
    tempo: {n: 'Tempo', iF: 0.76, z: [76, 90], d: '2–3 × 20 min en Z3, 5 min suaves entre bloques.'},
    ss: {n: 'Sweet spot', iF: 0.8, z: [88, 94], d: '3 × 15 min al 88–94 % del FTP, 5 min suaves entre series.'},
    umbral: {n: 'Umbral', iF: 0.83, z: [95, 105], d: '2 × 20 min (o 4 × 8 min) al 95–105 % del FTP, recuperando la mitad.'},
    vo2: {n: 'VO2 máx', iF: 0.8, z: [110, 120], d: '5 × 4 min al 110–120 % del FTP con 4 min suaves entre series.'},
    fondo: {n: 'Fondo largo', iF: 0.7, z: [56, 75], d: 'Salida larga en Z2 con desnivel. Come cada 30–40 min y bebe a menudo.'},
    medio: {n: 'Fondo medio', iF: 0.7, z: [56, 85], d: 'Z2 con las subidas en tempo, sin pasar a umbral.'},
    simulacro: {n: 'Simulacro de carrera', iF: 0.73, z: [65, 85], d: 'Muy larga con mucho desnivel a ritmo de carrera. Prueba material, comida y bebida como el día de la carrera.'},
    activacion: {n: 'Activación', iF: 0.68, z: [56, 110], d: '45–60 min suaves con 3 × 1 min fuerte para despertar las piernas.'},
    carrera: {n: 'Carrera', iF: 0.75, d: 'Día de carrera. Sal a tu ritmo, come desde el principio y disfruta.'}
  };
  P.TIPOS_PLAN = TIPOS;

  // Fase según los días que faltan para la carrera A (contados desde el jueves de la semana).
  const faseDe = (dias) => (dias >= 113 ? 'Base' : dias >= 57 ? 'Construcción' : dias >= 22 ? 'Específico' : dias >= 11 ? 'Pico' : 'Puesta a punto');
  const CALIDAD = {
    Base: ['fuerza', 'tempo'], Construcción: ['ss', 'umbral'], Específico: ['umbral', 'vo2'], Pico: ['vo2', 'umbral'], 'Puesta a punto': ['activacion']
  };
  const FOCO = {
    Base: 'Volumen en Z2, fuerza en bici y técnica. Subir la carga poco a poco.',
    Construcción: 'Sweet spot y umbral entre semana, fondos largos con desnivel el fin de semana.',
    Específico: 'Simulacros largos a ritmo de carrera, VO2 para subir el techo, nutrición de carrera.',
    Pico: 'Últimas semanas duras y la última salida muy larga. Cuidar el descanso.',
    'Puesta a punto': 'Bajar el volumen un 40–50 % con toques cortos de intensidad para llegar fresco.',
    Descarga: 'Semana suave: −40 % de carga para asimilar el bloque.'
  };
  P.FOCO_PLAN = FOCO;

  // Sesiones de una semana. `target` es la carga (TSS) deseada; `dispo` las horas por día;
  // `carreras` las del calendario que caen esta semana; `dias` [desde, hasta] (0–6) los
  // días a planificar (para reajustar el resto de la semana en curso).
  const construir = ({lunes, fase, tipo, target, dispo, carreras = [], durCarrera = () => 4, dias = [0, 6], fijos = {}, ajustes = null}) => {
    const S = Array.from({length: 7}, (_, i) => ({fecha: addDias(lunes, i), i, dispo: dispo[i] || 0, tipo: null, h: 0, tss: 0}));
    const activo = (i) => i >= dias[0] && i <= dias[1];
    // Ajustes hechos en la revisión: el día queda fijo con ese tipo (y duración, si la trae).
    for (const s of S) {
      const a = ajustes?.get(s.fecha);
      if (a && TIPOS[a.tipo] && a.tipo !== 'carrera') Object.assign(s, {tipo: a.tipo, h: a.h || 0, ajustado: true, dispo: Math.max(s.dispo, a.h || 0)});
    }
    for (const [i, s] of Object.entries(fijos)) Object.assign(S[i], s);
    // Carreras y sus días de alrededor.
    for (const c of carreras) {
      const i = difDias(lunes, c.fecha);
      if (i < 0 || i > 6) continue;
      const h = durCarrera(c), iF = h > 5 ? 0.72 : h > 2.5 ? 0.78 : 0.85;
      Object.assign(S[i], {tipo: 'carrera', h, tss: tssDe(h, iF), carrera: c});
      if (c.prioridad !== 'C') {
        if (i >= 1 && !S[i - 1].tipo) Object.assign(S[i - 1], {tipo: 'activacion', h: Math.min(1, Math.max(0.75, S[i - 1].dispo || 0.75))});
        if (i >= 2 && !S[i - 2].tipo) Object.assign(S[i - 2], S[i - 2].dispo ? {tipo: 'recup', h: Math.min(1, S[i - 2].dispo)} : {tipo: 'descanso'});
      }
      if (i <= 5 && !S[i + 1].tipo) Object.assign(S[i + 1], S[i + 1].dispo ? {tipo: 'recup', h: Math.min(1.25, S[i + 1].dispo)} : {tipo: 'descanso'});
    }
    const libres = () => S.filter((s) => !s.tipo && activo(s.i));
    for (const s of S) if (!s.tipo && !s.dispo) s.tipo = 'descanso';
    // Fondo largo: el día del fin de semana con más tiempo; el otro, fondo medio.
    const finde = libres().filter((s) => s.i >= 5).sort((a, b) => b.dispo - a.dispo);
    const larga = tipo === 'descarga' || fase === 'Puesta a punto' ? 'medio' : fase === 'Específico' ? 'simulacro' : 'fondo';
    if (finde[0]) finde[0].tipo = larga;
    if (finde[1]) finde[1].tipo = 'medio';
    // Sesiones de calidad entre semana, sin dos días seguidos.
    const nCal = tipo === 'descarga' ? 0 : fase === 'Base' || fase === 'Puesta a punto' ? (fase === 'Base' ? 1 : 1) : 2;
    const cand = libres().filter((s) => s.i <= 4).sort((a, b) => b.dispo - a.dispo || a.i - b.i);
    const elegidos = [];
    for (const s of cand) {
      if (elegidos.length >= nCal) break;
      if (elegidos.some((e) => Math.abs(e.i - s.i) < 2)) continue;
      elegidos.push(s);
    }
    elegidos.sort((a, b) => a.i - b.i).forEach((s, k) => { s.tipo = CALIDAD[fase][k % CALIDAD[fase].length]; });
    if (fase === 'Base' && elegidos.length === 1 && target > 0) elegidos[0].tipo = 'fuerza';
    // El resto, rodaje Z2 (recuperación si va detrás de una carrera o un fondo).
    for (const s of libres()) s.tipo = S[s.i - 1] && ['carrera', 'simulacro'].includes(S[s.i - 1].tipo) ? 'recup' : 'z2';
    // Duraciones: calidad y recuperación fijas; Z2 y fondos escalan para cuadrar la carga.
    const variables = [];
    for (const s of S) {
      if (!activo(s.i) || s.h || s.tipo === 'descanso' || s.tipo === 'carrera') continue;
      if (['ss', 'umbral', 'vo2', 'tempo', 'fuerza'].includes(s.tipo)) s.h = Math.min(s.dispo, s.tipo === 'vo2' ? 1.25 : 1.5);
      else if (s.tipo === 'recup') s.h = Math.min(s.dispo, 1);
      else if (s.tipo === 'activacion') s.h = Math.min(s.dispo, 1);
      else variables.push(s);
    }
    const fijo = S.filter((s) => activo(s.i) && !variables.includes(s)).reduce((a, s) => a + (s.tss || tssDe(s.h, TIPOS[s.tipo].iF)), 0);
    const fuera = S.filter((s) => !activo(s.i)).reduce((a, s) => a + (s.tss || 0), 0);
    const minH = (s) => (s.tipo === 'simulacro' ? Math.max(s.dispo, Math.min(7, 0.55 * durCarrera({nombre: ''}, true))) : 0);
    const conEscala = (k) => variables.reduce((a, s) => a + tssDe(Math.max(minH(s), Math.max(0.75, s.dispo * k)), TIPOS[s.tipo].iF), 0);
    let lo = 0.3, hi = 1;
    const resto = target - fijo - fuera;
    if (conEscala(hi) <= resto) lo = hi;
    else for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (conEscala(m) > resto) hi = m; else lo = m; }
    for (const s of variables) s.h = Math.max(minH(s), Math.max(0.75, s.dispo * lo));
    for (const s of S) {
      if (s.tipo === 'descanso') { s.h = 0; s.tss = 0; continue; }
      s.h = r4(s.h);
      if (s.tipo !== 'carrera' && activo(s.i)) s.tss = tssDe(s.h, TIPOS[s.tipo].iF);
    }
    return S;
  };
  P.construirSemana = construir;
  const sumar = (S) => S.reduce((a, s) => a + (s.tss || 0), 0);
  const capacidad = (args) => sumar(construir({...args, target: 1e6}));

  dash.calc('plan', {
    inputs: ['camino', 'carga_total', 'todas', 'tss', 'semana', 'carreras_grp', 'ajustes'],
    fn: (c, C, todas, T, sem, grupos, aj) => {
      const ajustes = new Map((Array.isArray(aj) ? aj : []).filter((a) => a && a.fecha && a.tipo).map((a) => [a.fecha, a]));
      if (!c || c.sinA || !C.length) return null;
      const dispo = Array.isArray(sem?.[0]?.horas) && sem[0].horas.length === 7 ? sem[0].horas.map(Number) : SEMANA_DEFECTO;
      const hoy = dash.hoyLocal(), lunes0 = lunesDe(hoy), A = c.A;
      const lunesA = lunesDe(A.fecha), nSem = difDias(lunes0, lunesA) / 7 + 1;
      const cal = [...(c.hitos || []), A];
      const durCarrera = (r, esA) => {
        if (esA || r === A) return c.durCarrera || 10;
        const e = P.ediciones(r.nombre, r.fecha, grupos).find((x) => !x.dnf && x.horas);
        return e ? Math.min(14, e.horas) : r.prioridad === 'A' ? 10 : 4;
      };
      // Semanas: fase, tipo (carga, descarga, carrera o puesta a punto) y factor de carga.
      let k = 0;
      const semanas = [];
      for (let i = 0; i < nSem; i++) {
        const lunes = addDias(lunes0, 7 * i), domingo = addDias(lunes, 6);
        const dA = difDias(addDias(lunes, 3), A.fecha), fase = faseDe(dA);
        const carreras = cal.filter((r) => r.fecha >= lunes && r.fecha <= domingo);
        const hayB = carreras.some((r) => r.prioridad === 'B');
        // Carga de las carreras de la semana, que se suma a la del entrenamiento.
        const tssCarreras = carreras.filter((r) => r !== A || lunes === lunesA).reduce((a, r) => { const h = durCarrera(r); return a + tssDe(h, h > 5 ? 0.72 : h > 2.5 ? 0.78 : 0.85); }, 0);
        let tipo = 'carga', f = 1;
        if (lunes === lunesA) { tipo = 'puesta'; f = 0.5; }
        else if (difDias(domingo, A.fecha) <= 10) { tipo = 'puesta'; f = 0.75; }
        else if (hayB) { tipo = 'carrera'; f = 0.55; k = 0; }
        else if (k % 4 === 3) { tipo = 'descarga'; f = 0.6; k++; }
        else { k++; f = [1, 1.05, 1.1][(k - 1) % 4] || 1; }
        semanas.push({lunes, fase, tipo, f, carreras, tssCarreras});
      }
      // Carga base de las semanas de carga: sube en línea recta desde tu forma actual
      // hasta la que lleva la forma al objetivo justo antes de la puesta a punto.
      const b0 = Math.max(150, 7 * c.hoy.ctl);
      const iniTaper = semanas.findIndex((s) => s.tipo === 'puesta');
      const nCarga = iniTaper < 0 ? semanas.length : iniTaper;
      const capa = semanas.map((s) => capacidad({lunes: s.lunes, fase: s.fase, tipo: s.tipo, dispo, carreras: s.carreras, durCarrera, ajustes}));
      // Lo máximo que cabe en tus horas con una semana normal de carga de esa fase: las
      // semanas de descarga y de carrera se calculan sobre eso, no sobre lo imposible.
      const capaCarga = semanas.map((s) => capacidad({lunes: s.lunes, fase: s.fase === 'Puesta a punto' ? 'Pico' : s.fase, tipo: 'carga', dispo, carreras: [], durCarrera}));
      const planDe = (b1) => semanas.map((s, i) => {
        const base = s.tipo === 'puesta' ? b1 : b0 + (b1 - b0) * (nCarga > 1 ? Math.min(1, i / (nCarga - 1)) : 1);
        return Math.min(capa[i], Math.min(base, capaCarga[i]) * s.f + s.tssCarreras);
      });
      const ctlAntesTaper = (cargas) => {
        let ctl = c.hoy.ctl;
        const dias = Math.max(0, difDias(hoy, addDias(lunes0, 7 * nCarga)) - 1);
        for (let d = 1; d <= dias; d++) ctl += (cargas[Math.floor((difDias(lunes0, hoy) + d) / 7)] / 7 - ctl) / 42;
        return ctl;
      };
      let lo = b0, hi = b0 * 3;
      for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (ctlAntesTaper(planDe(m)) < c.objetivo) lo = m; else hi = m; }
      const limitado = ctlAntesTaper(planDe(hi)) < c.objetivo - 2;
      // Sesiones de cada semana y forma prevista (forma y frescura de la mañana de la carrera).
      const simularPlan = (cargas) => {
        let ctl = c.hoy.ctl, atl = c.hoy.atl, llegada = null;
        const out = semanas.map((s, i) => {
          const S = construir({lunes: s.lunes, fase: s.fase, tipo: s.tipo, target: cargas[i], dispo, carreras: s.carreras, durCarrera, ajustes});
          for (const d of S) {
            if (d.fecha === A.fecha) llegada = {ctl: Math.round(ctl), tsb: Math.round(ctl - atl), tsbExacta: ctl - atl};
            if (d.fecha > hoy) { ctl += (d.tss - ctl) / 42; atl += (d.tss - atl) / 7; }
          }
          return {...s, tss: sumar(S), h: S.reduce((a, d) => a + d.h, 0), sesiones: S, ctl: Math.round(ctl), tsb: Math.round(ctl - atl), capacidad: Math.round(capa[i])};
        });
        return {out, llegada};
      };
      // Puesta a punto: la carga de las dos últimas semanas que deja la frescura del día de
      // la carrera en +10 (entre el 30 % y el 100 % de la carga habitual).
      const puesta = semanas.filter((s) => s.tipo === 'puesta');
      const conTaper = (fp) => { for (const s of puesta) s.f = s.lunes === lunesA ? fp * 0.65 : fp; return simularPlan(planDe(hi)); };
      let flo = 0.3, fhi = 1;
      if (puesta.length) for (let it = 0; it < 14; it++) { const m = (flo + fhi) / 2; const r = conTaper(m).llegada; if (r && r.tsbExacta > 10) flo = m; else fhi = m; }
      const {out, llegada} = conTaper((flo + fhi) / 2);
      // Semana en curso: lo hecho cada día frente a lo previsto y reajuste del resto.
      const real = new Map();
      for (const a of todas) {
        const f = a.fecha.slice(0, 10);
        if (f < lunes0 || f > addDias(lunes0, 6)) continue;
        const r = real.get(f) || {tss: 0, h: 0, acts: []};
        r.tss += T.porId.get(a.id)?.tss || 0; r.h += +a.horas || 0; r.acts.push(a);
        real.set(f, r);
      }
      const s0 = out[0], iHoy = difDias(lunes0, hoy);
      const hecho = [...real.values()].reduce((a, r) => a + r.tss, 0);
      const hoyHecho = real.has(hoy);
      const desde = iHoy + (hoyHecho ? 1 : 0);
      let ajuste = null;
      if (desde <= 6) {
        const previstoResto = s0.sesiones.filter((d) => d.i >= desde).reduce((a, d) => a + d.tss, 0);
        const objetivoResto = Math.max(previstoResto * 0.6, Math.min(previstoResto * 1.15, s0.tss - hecho));
        const fijos = {};
        for (const d of s0.sesiones) if (d.i < desde) fijos[d.i] = {tipo: d.tipo, h: d.h, tss: real.get(d.fecha)?.tss || 0};
        const A2 = construir({lunes: lunes0, fase: s0.fase, tipo: s0.tipo, target: objetivoResto + hecho, dispo, carreras: s0.carreras, durCarrera, dias: [desde, 6], fijos, ajustes});
        if (Math.abs(objetivoResto - previstoResto) > Math.max(25, previstoResto * 0.1)) ajuste = {previsto: Math.round(previstoResto), nuevo: Math.round(objetivoResto), sesiones: A2};
      }
      const dias = s0.sesiones.map((d) => {
        const r = real.get(d.fecha) || null, aj = ajuste?.sesiones[d.i];
        let estado = null;
        if (d.fecha < hoy || (d.fecha === hoy && r)) {
          if (!d.tss) estado = r && r.tss > 20 ? 'extra' : 'descanso';
          else if (!r) estado = 'no';
          else estado = r.tss >= d.tss * 1.3 ? 'mas' : r.tss >= d.tss * 0.8 ? 'hecho' : r.tss >= d.tss * 0.4 ? 'medias' : 'poco';
        }
        const nuevo = aj && d.fecha >= hoy && !estado && (aj.tipo !== d.tipo || Math.abs(aj.h - d.h) >= 0.25) ? {tipo: aj.tipo, h: aj.h, tss: aj.tss} : null;
        return {...d, dia: DIAS[d.i], real: r ? {tss: Math.round(r.tss), h: r.h, acts: r.acts} : null, estado, nuevo, hoy: d.fecha === hoy};
      });
      // Historia: carga real de las 8 semanas anteriores.
      const historia = [];
      for (let i = 8; i >= 1; i--) {
        const l = addDias(lunes0, -7 * i), fin = addDias(l, 6);
        historia.push({lunes: l, real: Math.round(C.filter((r) => r.fecha >= l && r.fecha <= fin).reduce((a, r) => a + r.carga, 0)), ctl: Math.round(C.find((r) => r.fecha === fin)?.forma ?? 0)});
      }
      // Bloques consecutivos de la misma fase.
      const bloques = [];
      for (const s of out) {
        const u = bloques[bloques.length - 1];
        if (u && u.fase === s.fase) { u.hasta = addDias(s.lunes, 6); u.semanas.push(s); } else bloques.push({fase: s.fase, desde: s.lunes, hasta: addDias(s.lunes, 6), semanas: [s]});
      }
      for (const b of bloques) {
        const carga = b.semanas.filter((s) => s.tipo === 'carga');
        b.horas = carga.length ? carga.reduce((a, s) => a + s.h, 0) / carga.length : b.semanas.reduce((a, s) => a + s.h, 0) / b.semanas.length;
        b.tss = carga.length ? carga.reduce((a, s) => a + s.tss, 0) / carga.length : b.semanas.reduce((a, s) => a + s.tss, 0) / b.semanas.length;
        b.foco = FOCO[b.fase];
      }
      return {A, hoy, dispo, horasDispo: dispo.reduce((a, x) => a + x, 0), objetivo: c.objetivo, limitado,
        semana: {...s0, hecho: Math.round(hecho), dias, ajuste: ajuste && {previsto: ajuste.previsto, nuevo: ajuste.nuevo}},
        semanas: out.map(({sesiones, ...s}) => ({...s, largo: Math.max(0, ...sesiones.map((d) => (d.tipo === 'carrera' ? 0 : d.h))), claves: sesiones.filter((d) => !['descanso', 'z2', 'recup'].includes(d.tipo)).map((d) => d.tipo)})),
        historia, bloques, llegada: llegada ? {ctl: llegada.ctl, tsb: llegada.tsb} : {ctl: Math.round(c.hoy.ctl), tsb: Math.round(c.hoy.tsb)}};
    }
  });

  // ---------- Dibujos ------------------------------------------------------------------
  const COL_FASE = {Base: 'var(--cat-2)', Construcción: 'var(--cat-5)', Específico: 'var(--accent)', Pico: 'var(--cat-6)', 'Puesta a punto': 'var(--cat-3)'};
  const ESTADO = {hecho: ['Hecho', 'pe-ok'], mas: ['Más de lo previsto', 'pe-warn'], medias: ['A medias', 'pe-warn'], poco: ['Muy corto', 'pe-bad'], no: ['No hecho', 'pe-bad'], descanso: ['Descansado', 'pe-ok'], extra: ['Entreno extra', 'pe-warn']};
  const plan = () => { const p = dash.data('plan'); return p.status === 'ok' ? p.data : null; };
  const fH = (h) => { const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}` : `${m} min`; };
  const ftpHoy = () => Number(dash.data('zonas').data?.[0]?.ftp) || null;
  const vatios = (tipo) => { const z = TIPOS[tipo]?.z, f = ftpHoy(); return z && f ? (z[0] ? `${Math.round(z[0] * f / 100)}–${Math.round(z[1] * f / 100)} W` : `< ${Math.round(z[1] * f / 100)} W`) : null; };
  const nSemana = (p, lunes) => P.difDias(p.semanas[0].lunes, lunes) / 7 + 1;
  const vacio = (el, msg) => el.replaceChildren(P.nodo('div', 'pe-empty', msg));
  const stat = (k, v, u, sub, cls) => {
    const c = P.nodo('div', 'pe-stat'), pv = P.nodo('p', 'pe-v');
    pv.append(P.nodo('span', null, v)); if (u) pv.append(P.nodo('small', null, u));
    c.append(P.nodo('p', 'pe-k', k), pv, P.nodo('p', 'pe-s' + (cls ? ' ' + cls : ''), sub));
    return c;
  };
  const tipoSemana = (s) => (s.tipo === 'descarga' ? 'Descarga' : s.tipo === 'carrera' ? 'Semana de carrera' : s.tipo === 'puesta' ? 'Puesta a punto' : 'Carga');

  const fichaSesion = (d, s) => {
    const t = TIPOS[d.tipo], bloques = [];
    if (d.real?.acts?.length) {
      const ul = P.nodo('div', 'pe-plan-acts');
      for (const a of d.real.acts) ul.append(P.enlaceStrava(a.id, `${a.nombre} · ${fH(+a.horas || 0)}`));
      bloques.push(P.nodo('p', 'pe-s', 'Lo que hiciste:'), ul);
    }
    P.ficha({titulo: d.carrera ? d.carrera.nombre : t.n, sub: `${d.dia} ${P.fFecha(P.parse(d.fecha))} · Fase ${s.fase.toLowerCase()} · ${tipoSemana(s).toLowerCase()}`,
      datos: [['Qué hacer', t.d], ['Duración', d.h ? fH(d.h) : null], ['Vatios', vatios(d.tipo)], ['Carga prevista', d.tss ? `${d.tss} TSS` : null],
        ['Reajustado', d.nuevo ? `${TIPOS[d.nuevo.tipo].n} · ${fH(d.nuevo.h)} · ${d.nuevo.tss} TSS` : null],
        ['Ajuste', d.ajustado ? 'Cambiado en tu revisión semanal' : null], ['Hecho', d.real ? `${fH(d.real.h)} · ${d.real.tss} TSS` : null], ['Estado', d.estado ? ESTADO[d.estado][0] : null]], bloques});
  };

  dash.draw('plan_sub', (el) => {
    const p = plan();
    el.textContent = p ? `Generado con tu forma, tu FTP y ${P.f1(p.horasDispo).replace(',0', '')} h por semana hasta la ${p.A.nombre}. Se recalcula con cada actualización.` : '';
  });

  dash.draw('plan', (el) => {
    const p = plan();
    if (!p) return vacio(el, 'El plan aparece cuando hay una carrera con prioridad A en el calendario (secreto PANEL_CARRERAS).');
    el.replaceChildren();
    if ((P.metrics.plan || 'semana') === 'semana') semana(el, p); else largo(el, p);
  });

  function semana(el, p) {
    const s = p.semana, pct = s.tss ? Math.min(100, Math.round(s.hecho / s.tss * 100)) : 0;
    const tiles = P.nodo('div', 'pe-stats3');
    const carga = stat('Carga de la semana', P.fInt(s.hecho), `/ ${P.fInt(s.tss)}`, `TSS · ${pct} % hecho`, pct >= 90 ? 'pe-ok' : '');
    const barra = P.nodo('div', 'pe-plan-bar'), relleno = P.nodo('i'); relleno.style.width = pct + '%'; barra.append(relleno); carga.append(barra);
    tiles.append(stat(`Semana ${nSemana(p, s.lunes)} de ${p.semanas.length}`, s.fase, '', tipoSemana(s)), carga,
      stat('Horas previstas', P.f1(s.h).replace(',0', ''), 'h', `Larga: ${fH(Math.max(...s.dias.filter((d) => d.tipo !== 'carrera').map((d) => d.h)))}`));
    el.append(tiles);
    if (s.ajuste) el.append(P.nodo('p', 'pe-alerta pe-alerta-warn', s.ajuste.nuevo < s.ajuste.previsto
      ? `Llevas más carga de la prevista: el resto de la semana baja de ${s.ajuste.previsto} a ${s.ajuste.nuevo} TSS.`
      : `Vas por detrás: el resto de la semana sube de ${s.ajuste.previsto} a ${s.ajuste.nuevo} TSS, sin pasarte de tus horas.`));
    el.append(P.nodo('p', 'pe-s pe-plan-foco', FOCO[s.tipo === 'descarga' ? 'Descarga' : s.fase]));
    const lista = P.nodo('div', 'pe-plan-dias');
    for (const d of s.dias) {
      const t = TIPOS[d.nuevo?.tipo || d.tipo], hh = d.nuevo ? d.nuevo.h : d.h, tss = d.nuevo ? d.nuevo.tss : d.tss;
      const c = P.nodo('div', `pe-plan-dia pe-plan-${d.tipo}${d.hoy ? ' pe-plan-hoy' : ''}${d.estado ? ' pe-plan-pasado' : ''}`);
      const top = P.nodo('p', 'pe-plan-top');
      top.append(P.nodo('b', null, `${d.dia.slice(0, 3)} ${P.parse(d.fecha).getUTCDate()}`), P.nodo('span', 'pe-badge' + (['descanso', 'recup', 'z2'].includes(d.nuevo?.tipo || d.tipo) ? ' pe-badge-b' : ''), d.carrera ? d.carrera.nombre : t.n));
      if (d.hoy) top.append(P.nodo('span', 'pe-plan-chip', 'Hoy'));
      c.append(top);
      const linea = [hh ? fH(hh) : null, tss ? `${tss} TSS` : null, d.tipo !== 'carrera' ? vatios(d.nuevo?.tipo || d.tipo) : null].filter(Boolean).join(' · ');
      if (linea) c.append(P.nodo('p', 'pe-plan-l', linea));
      if (d.ajustado) c.append(P.nodo('p', 'pe-s pe-plan-aj', 'Ajustado en tu revisión semanal'));
      if (d.nuevo) c.append(P.nodo('p', 'pe-s pe-plan-aj', `Reajustado (antes: ${TIPOS[d.tipo].n.toLowerCase()}${d.h ? `, ${fH(d.h)}` : ''})`));
      if (d.estado) {
        const [txt, cls] = ESTADO[d.estado];
        c.append(P.nodo('p', `pe-s ${cls}`, d.real ? `${txt}: ${fH(d.real.h)} · ${d.real.tss} TSS` : txt));
      }
      c.tabIndex = 0; c.classList.add('pe-fila');
      c.addEventListener('click', () => fichaSesion(d, s));
      c.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fichaSesion(d, s); } });
      lista.append(c);
    }
    el.append(lista);
  }

  function largo(el, p) {
    const tiles = P.nodo('div', 'pe-stats3');
    const pico = Math.max(...p.semanas.map((s) => s.tss));
    tiles.append(stat('Semanas hasta la carrera', String(p.semanas.length), '', `${p.bloques.length} bloques · descarga cada 4 semanas`),
      stat('Semana más cargada', P.fInt(pico), 'TSS', `${fH(p.semanas.find((s) => s.tss === pico).h)} de entreno`),
      stat('Llegada prevista', `${P.fInt(p.llegada.ctl)} · ${p.llegada.tsb > 0 ? '+' : ''}${P.fInt(p.llegada.tsb)}`, '', 'Forma · frescura el día de la carrera', p.llegada.tsb >= 3 && p.llegada.tsb <= 20 ? 'pe-ok' : 'pe-warn'));
    el.append(tiles);
    if (p.limitado) el.append(P.nodo('p', 'pe-alerta pe-alerta-warn', `Con ${P.f1(p.horasDispo).replace(',0', '')} h por semana no llegas a la forma objetivo (${p.objetivo}). Si puedes, añade horas en el secreto PANEL_SEMANA, sobre todo el fin de semana.`));
    const fig = P.nodo('div', 'pe-fig pe-plan-fig'); el.append(fig);
    grafico(fig, p);
    const ley = P.nodo('p', 'pe-sub pe-plan-ley');
    for (const [f, c] of Object.entries(COL_FASE)) { const k = P.nodo('span', 'pe-sw'); k.style.background = c; ley.append(k, f + ' '); }
    const kr = P.nodo('span', 'pe-sw'); kr.style.background = 'var(--ref)'; ley.append(kr, 'Hecho ');
    const kl = P.nodo('span', 'pe-key-l'); kl.style.setProperty('--c', 'var(--c-forma)'); ley.append(kl, 'Forma prevista');
    el.append(ley);
    const bl = P.nodo('div', 'pe-hitos pe-plan-bloques');
    for (const b of p.bloques) {
      const h = P.nodo('div', 'pe-hito'); h.style.boxShadow = `inset 3px 0 0 ${COL_FASE[b.fase]}`;
      const t = P.nodo('p', 'pe-hito-t'); t.append(P.nodo('b', null, b.fase), ` · ${P.fFecha(P.parse(b.desde))} – ${P.fFecha(P.parse(b.hasta))}`);
      const carreras = b.semanas.flatMap((s) => s.carreras).map((c) => c.nombre);
      h.append(t, P.nodo('p', 'pe-s', `${b.semanas.length} ${b.semanas.length === 1 ? 'semana' : 'semanas'} · unas ${P.f1(b.horas).replace(',0', '')} h y ${P.fInt(b.tss)} TSS por semana · ${b.foco}${carreras.length ? ` Carreras: ${carreras.join(', ')}.` : ''}`));
      bl.append(h);
    }
    el.append(P.nodo('h3', 'pe-h3', 'Bloques'), bl);
  }

  function grafico(el, p) {
    const filas = [...p.historia.map((h) => ({lunes: h.lunes, real: h.real, ctl: h.ctl, pasado: true})),
      ...p.semanas.map((s, i) => ({...s, real: i === 0 ? p.semana.hecho : null}))];
    const W = el.clientWidth || 600, H = Math.max(220, Math.min(300, W * 0.5)), mg = {t: 30, r: 34, b: 24, l: 40};
    const x = d3.scaleBand(filas.map((f) => f.lunes), [mg.l, W - mg.r]).padding(0.18);
    const yS = d3.scaleLinear([0, d3.max(filas, (f) => Math.max(f.tss || 0, f.real || 0)) * 1.1 || 1], [H - mg.b, mg.t]).nice();
    const yC = d3.scaleLinear([0, d3.max(filas, (f) => f.ctl || 0) * 1.15 || 1], [H - mg.b, mg.t]).nice();
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Carga semanal prevista hasta la ${p.A.nombre}`);
    const g = svg.append('g').attr('class', 'grid');
    for (const t of yS.ticks(4)) {
      g.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', Math.round(yS(t)) + 0.5).attr('y2', Math.round(yS(t)) + 0.5);
      svg.append('text').attr('x', mg.l - 6).attr('y', yS(t) + 4).attr('text-anchor', 'end').text(t);
    }
    for (const t of yC.ticks(3)) svg.append('text').attr('x', W - mg.r + 6).attr('y', yC(t) + 4).style('fill', 'var(--c-forma)').text(t);
    const bw = x.bandwidth();
    for (const f of filas) {
      if (f.tss != null) svg.append('rect').attr('x', x(f.lunes)).attr('width', bw).attr('y', yS(f.tss)).attr('height', yS(0) - yS(f.tss)).attr('rx', 2)
        .style('fill', COL_FASE[f.fase]).style('fill-opacity', f.tipo === 'descarga' || f.tipo === 'puesta' ? 0.4 : 0.8);
      if (f.real != null) svg.append('rect').attr('x', x(f.lunes) + (f.pasado ? 0 : bw * 0.25)).attr('width', f.pasado ? bw : bw * 0.5).attr('y', yS(f.real)).attr('height', yS(0) - yS(f.real)).attr('rx', 2).style('fill', 'var(--ref)');
      for (const c of f.carreras || []) {
        const cx = x(f.lunes) + bw * (P.difDias(f.lunes, c.fecha) + 0.5) / 7;
        svg.append('path').attr('d', d3.symbol(d3.symbolTriangle, c.prioridad === 'A' ? 70 : 40)()).attr('transform', `translate(${cx},${mg.t - 12}) rotate(180)`).style('fill', c.prioridad === 'A' ? 'var(--accent)' : 'var(--fg)');
        if (c.prioridad === 'A' || W >= 560) svg.append('text').attr('class', 'halo' + (c.prioridad === 'A' ? ' lbl' : '')).attr('x', cx).attr('y', mg.t - 20).attr('text-anchor', cx > W - 60 ? 'end' : 'middle').text(c.nombre.split(' ').slice(0, c.prioridad === 'A' ? 3 : 1).join(' '));
      }
    }
    const linea = filas.filter((f) => f.ctl);
    svg.append('path').attr('d', d3.line().x((f) => x(f.lunes) + bw / 2).y((f) => yC(f.ctl)).curve(d3.curveMonotoneX)(linea)).style('fill', 'none').style('stroke', 'var(--c-forma)').style('stroke-width', 2.25);
    const hoyX = x(p.semanas[0].lunes) - x.step() * x.paddingInner() / 2;
    svg.append('line').attr('x1', hoyX).attr('x2', hoyX).attr('y1', mg.t).attr('y2', H - mg.b).style('stroke', 'var(--line)');
    const meses = filas.filter((f, i) => i === 0 || f.lunes.slice(5, 7) !== filas[i - 1].lunes.slice(5, 7));
    svg.append('g').selectAll('text').data(meses.filter((f, i) => W >= 560 || i % 2 === 0)).join('text').attr('x', (f) => x(f.lunes)).attr('y', H - 6).text((f) => P.MES[Number(f.lunes.slice(5, 7)) - 1]);
    el.replaceChildren(svg.node());
    const t = P.nodo('div', 'pe-tip'); t.hidden = true; el.append(t);
    const mostrar = (px) => {
      const i = Math.max(0, Math.min(filas.length - 1, Math.floor((px - mg.l) / x.step()))), f = filas[i];
      t.replaceChildren(P.nodo('b', null, `Semana del ${P.fFecha(P.parse(f.lunes))}${f.fase ? ` · ${f.fase}` : ''}`));
      const fila = (col, k, v) => { const s = P.nodo('span'); const ii = P.nodo('i'); ii.style.background = col; s.append(ii, k, P.nodo('em', null, v)); t.append(s); };
      if (f.tss != null) fila(COL_FASE[f.fase], tipoSemana(f), `${f.tss} TSS · ${fH(f.h)}`);
      if (f.real != null) fila('var(--ref)', 'Hecho', `${f.real} TSS`);
      if (f.ctl) fila('var(--c-forma)', f.pasado ? 'Forma' : 'Forma prevista', P.fInt(f.ctl));
      for (const c of f.carreras || []) fila('var(--accent)', c.nombre, P.fFecha(P.parse(c.fecha)));
      t.hidden = false;
      const w = t.offsetWidth; t.style.left = Math.max(0, Math.min(W - w, x(f.lunes) + bw / 2 - w / 2)) + 'px'; t.style.top = mg.t + 'px';
    };
    let px = null;
    svg.attr('tabindex', 0).classed('pe-interactivo', true)
      .on('pointermove pointerdown', (ev) => { px = d3.pointer(ev)[0]; mostrar(px); })
      .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') t.hidden = true; })
      .on('keydown', (ev) => { if (ev.key === 'Escape') t.hidden = true; if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); px = Math.max(mg.l, Math.min(W - mg.r - 1, (px ?? x(p.semanas[0].lunes)) + (ev.key === 'ArrowRight' ? 1 : -1) * x.step())); mostrar(px); } })
      .on('blur', () => { t.hidden = true; });
  }
}
