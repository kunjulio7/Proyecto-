// Cálculos de entrenamiento: carga (TSS), forma/fatiga/frescura, curva de potencia,
// eFTP, zonas, resistencia aeróbica, carreras (etapas y ediciones) y el camino hacia
// el objetivo A de la temporada (la carrera con prioridad A del calendario).
{
  const P = window.pe;
  const DIA = 864e5;
  const addDias = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const difDias = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DIA);
  const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const esBici = (d) => /Ride$/.test(d || '');
  const esAndar = (d) => /^(Walk|Hike)$/.test(d || '');
  Object.assign(P, {addDias, difDias});

  // ---------- Carga por actividad (TSS) ----------------------------------------------
  // Con potencia: TSS = horas · IF² · 100, con IF = potencia normalizada / FTP de esa época.
  // Sin potencia: el esfuerzo relativo de Strava (pulso), pasado a escala TSS con la
  // relación que tienen tus propias salidas con ambos datos. Sin ninguno: estimación por
  // horas y deporte.
  // Antes del primer cambio apuntado se usa el FTP más antiguo conocido, no el actual.
  const ftpEn = (hist, fecha, actual) => { let f = hist?.length ? hist[0].ftp : actual; for (const h of hist || []) if (h.desde <= fecha) f = h.ftp; return f; };
  P.ftpEn = ftpEn;

  dash.calc('tss', {
    inputs: ['todas', 'ftp_hist', 'zonas'],
    fn: (todas, hist, zonas) => {
      const actual = Number(zonas[0]?.ftp) || null;
      const umbralFc = Number(zonas[0]?.fc_zonas?.[3]) || null;
      const base = todas.map((a) => {
        const ftp = ftpEn(hist, a.fecha.slice(0, 10), actual);
        if (a.np && a.horas > 0 && ftp) { const iF = a.np / ftp; return {a, ftp, iF, tss: a.horas * iF * iF * 100, fuente: 'potencia'}; }
        return {a, ftp, iF: null, tss: null, fuente: null};
      });
      const ratios = base.filter((b) => b.tss != null && b.a.esfuerzo > 0 && b.a.horas >= 0.75).map((b) => b.tss / b.a.esfuerzo);
      const k = ratios.length >= 10 ? clamp(mediana(ratios), 0.4, 2.5) : 1;
      const porId = new Map();
      for (const b of base) {
        let {tss, fuente} = b;
        const a = b.a;
        // Caminatas: con pulso, hrTSS (reserva de pulso entre 60 lpm y tu umbral, el inicio
        // de tu zona 4 de Strava); sin pulso, 15 por hora.
        if (tss == null && esAndar(a.deporte) && a.horas > 0) {
          if (a.fc && umbralFc > 60) { const iF = clamp((a.fc - 60) / (umbralFc - 60), 0, 1.1); tss = a.horas * iF * iF * 100; fuente = 'pulso'; }
          else { tss = a.horas * 15; fuente = 'estimada'; }
        }
        if (tss == null && a.esfuerzo > 0) { tss = a.esfuerzo * k; fuente = 'pulso'; }
        if (tss == null && a.horas > 0) { tss = a.horas * (esBici(a.deporte) ? 45 : a.deporte === 'WeightTraining' ? 35 : 25); fuente = 'estimada'; }
        porId.set(a.id, {tss: Math.round(Math.min(tss || 0, 900)), if: b.iF ? Math.round(b.iF * 100) / 100 : null, fuente, ftp: b.ftp});
      }
      return {porId, k, n_potencia: ratios.length};
    }
  });

  // Forma (CTL, 42 días), fatiga (ATL, 7 días) y frescura (TSB = CTL − ATL del día
  // anterior, como TrainingPeaks), día a día desde la primera actividad hasta hoy.
  dash.calc('carga_total', {
    inputs: ['todas', 'tss'],
    fn: (todas, T) => {
      const dia = new Map();
      for (const a of todas) { const k = a.fecha.slice(0, 10); dia.set(k, (dia.get(k) || 0) + (T.porId.get(a.id)?.tss || 0)); }
      if (!dia.size) return [];
      const hoy = dash.hoyLocal();
      let ctl = 0, atl = 0;
      const out = [];
      for (let d = [...dia.keys()].sort()[0]; d <= hoy; d = addDias(d, 1)) {
        const c = dia.get(d) || 0, tsb = ctl - atl;
        ctl += (c - ctl) / 42; atl += (c - atl) / 7;
        out.push({fecha: d, carga: c, forma: ctl, fatiga: atl, frescura: tsb});
      }
      return out;
    }
  });
  const redondeo = (r) => ({fecha: r.fecha, carga: Math.round(r.carga), forma: Math.round(r.forma), fatiga: Math.round(r.fatiga), frescura: Math.round(r.frescura)});
  dash.calc('carga', {inputs: ['carga_total'], fn: (C) => C.slice(-182).map(redondeo)});

  // Estado de hoy: forma, rampa semanal y alertas.
  dash.calc('hoy', {
    inputs: ['carga_total'],
    fn: (C) => {
      if (!C.length) return null;
      const h = C[C.length - 1], s7 = C[Math.max(0, C.length - 8)], s28 = C.slice(-28);
      const rampa = h.forma - s7.forma, ratio = h.forma > 1 ? h.fatiga / h.forma : null;
      const alertas = [];
      if (rampa > 8) alertas.push(['bad', `Tu forma sube ${Math.round(rampa)} puntos por semana: por encima de 8 crece el riesgo de sobrecarga o lesión.`]);
      else if (rampa > 6) alertas.push(['warn', `Subida de carga fuerte (+${Math.round(rampa)} por semana). Asegura el descanso.`]);
      if (h.frescura < -30) alertas.push(['bad', `Frescura de ${Math.round(h.frescura)}: mucha fatiga acumulada. Mete 2–3 días suaves.`]);
      if (ratio && ratio > 1.5) alertas.push(['warn', `La fatiga es ${ratio.toFixed(1).replace('.', ',')} veces tu forma: pico de carga muy alto para tu nivel actual.`]);
      if (rampa < -4 && h.forma > 20) alertas.push(['warn', `Estás perdiendo forma (−${Math.round(-rampa)} por semana). Normal en descanso de fin de temporada; si no, sube la carga.`]);
      const estado = h.frescura > 15 ? ['Muy fresco (perdiendo forma)', 'warn'] : h.frescura > 5 ? ['Fresco: listo para competir', 'ok'] : h.frescura >= -10 ? ['Equilibrado', ''] :
        h.frescura >= -30 ? ['Cargando: zona productiva', 'ok'] : ['Riesgo de sobrecarga', 'bad'];
      return {forma: h.forma, fatiga: h.fatiga, frescura: h.frescura, rampa, ratio, media28: media(s28.map((r) => r.carga)), estado, alertas};
    }
  });

  // Semáforo del día: combina la carga (frescura, rampa, fatiga frente a forma) con tus
  // últimas sensaciones (de hoy o de ayer). Rojo si hay una señal fuerte o tres flojas,
  // ámbar con una o dos flojas, verde si no hay ninguna.
  dash.calc('semaforo', {
    inputs: ['hoy', 'sens'],
    fn: (H, S) => {
      if (!H) return null;
      const hoy = dash.hoyLocal(), ayer = addDias(hoy, -1);
      const recientes = (S?.acts || []).filter((a) => a.dia === hoy || a.dia === ayer);
      const ult = (k) => { for (let i = recientes.length - 1; i >= 0; i--) if (recientes[i][k] != null) return recientes[i][k]; return null; };
      const n = {piernas: ult('piernas'), sueno: ult('sueno'), animo: ult('animo')};
      const fuertes = [], flojas = [];
      const f1 = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
      if (n.piernas != null) { if (n.piernas <= 3) fuertes.push(`piernas a ${f1(n.piernas)}`); else if (n.piernas <= 5) flojas.push(`piernas a ${f1(n.piernas)}`); }
      if (n.sueno != null) { if (n.sueno <= 3) fuertes.push(`sueño a ${f1(n.sueno)}`); else if (n.sueno <= 5) flojas.push(`sueño a ${f1(n.sueno)}`); }
      if (n.animo != null && n.animo <= 4) flojas.push(`energía a ${f1(n.animo)}`);
      if (H.frescura < -30) fuertes.push(`frescura muy baja (${Math.round(H.frescura)})`);
      else if (H.frescura < -20) flojas.push(`frescura baja (${Math.round(H.frescura)})`);
      if (H.rampa > 8) flojas.push(`carga subiendo rápido (+${Math.round(H.rampa)} por semana)`);
      if (H.ratio && H.ratio > 1.5) flojas.push('fatiga muy por encima de tu forma');
      const color = fuertes.length || flojas.length >= 3 ? 'rojo' : flojas.length ? 'ambar' : 'verde';
      return {color, motivos: [...fuertes, ...flojas], notas: n, sinNotas: n.piernas == null && n.sueno == null && n.animo == null};
    }
  });

  // ---------- Potencia ----------------------------------------------------------------
  const DUR = [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600, 5400, 7200, 10800];
  P.DUR = DUR;
  // Curva de la temporada elegida, de la anterior y (si es la temporada en curso) de las últimas 6 semanas.
  dash.calc('curva', {
    inputs: ['detalles', 'perfil'],
    fn: (detalles, perfil) => {
      const y = P.year(), enCurso = y >= new Date().getFullYear();
      const hace42 = (() => { const d = new Date(); d.setDate(d.getDate() - 42); return dash.hoyLocal(d); })();
      const kg = Number(perfil[0]?.peso_kg) || null;
      const n = {temporada: 0, anterior: 0, reciente: 0};
      const best = Object.fromEntries(DUR.map((d) => [d, {d, temporada: null, t_fecha: null, t_id: null, anterior: null, reciente: null}]));
      for (const a of detalles) {
        if (!a.curva) continue;
        const enT = a.fecha.startsWith(String(y)), enA = a.fecha.startsWith(String(y - 1)), enR = enCurso && a.fecha.slice(0, 10) >= hace42;
        if (enT) n.temporada++; if (enA) n.anterior++; if (enR) n.reciente++;
        for (const d of DUR) {
          const v = a.curva[d];
          if (!v) continue;
          if (enT && v > (best[d].temporada || 0)) Object.assign(best[d], {temporada: v, t_fecha: a.fecha, t_id: a.id});
          if (enA && v > (best[d].anterior || 0)) best[d].anterior = v;
          if (enR && v > (best[d].reciente || 0)) best[d].reciente = v;
        }
      }
      return DUR.map((d) => ({...best[d], wkg: kg && best[d].temporada ? Math.round(best[d].temporada / kg * 100) / 100 : null,
        n_temporada: n.temporada, n_anterior: n.anterior, n_reciente: n.reciente, en_curso: enCurso}));
    }
  });

  // FTP estimado (eFTP) con tus mejores potencias recientes: el mayor entre el 95 % de
  // 20 min, la potencia crítica del modelo 5/20 min y tu mejor hora.
  dash.calc('eftp', {
    inputs: ['detalles', 'zonas'],
    fn: (detalles, zonas) => {
      const ftp = Number(zonas[0]?.ftp) || null;
      const est = (desde, hasta = '9999') => {
        const b = {300: 0, 1200: 0, 3600: 0}; let n = 0;
        for (const a of detalles) if (a.curva && a.fecha.slice(0, 10) >= desde && a.fecha.slice(0, 10) <= hasta) { n++; for (const d in b) b[d] = Math.max(b[d], a.curva[d] || 0); }
        if (!b[1200]) return null;
        const cp = b[300] ? (b[1200] * 1200 - b[300] * 300) / 900 : 0;
        return {eftp: Math.round(Math.max(0.95 * b[1200], Math.min(cp, b[1200]), b[3600])), p20: b[1200], p5: b[300], p60: b[3600], n};
      };
      const y = P.year();
      if (y < new Date().getFullYear()) {
        // Temporada pasada: con lo mejor de ese año.
        const r = est(`${y}-01-01`, `${y}-12-31`);
        return r ? {...r, anio: y, pasado: true, ftp: null, dif_pct: null} : null;
      }
      const d = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return dash.hoyLocal(x); };
      const r = est(d(42)) || est(d(90));
      if (!r) return null;
      return {...r, ftp, dif_pct: ftp ? Math.round((r.eftp / ftp - 1) * 100) : null};
    }
  });

  const lunesDe = (s) => { const d = new Date(s.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  P.lunesDe = lunesDe;

  // Horas en cada zona por semana: las 12 últimas de la temporada elegida (hasta hoy si
  // es la temporada en curso), con la fecha local.
  dash.calc('zonas_sem', {
    inputs: ['detalles'],
    fn: (detalles) => {
      const y = P.year(), hoy = dash.hoyLocal();
      const fin = y >= Number(hoy.slice(0, 4)) ? hoy : `${y}-12-31`;
      const semanas = [];
      for (let i = 11; i >= 0; i--) semanas.push(addDias(lunesDe(fin), -7 * i));
      const m = new Map(semanas.map((s) => [s, {semana: s, zfc: [], zw: []}]));
      for (const a of detalles) {
        const r = m.get(lunesDe(a.fecha));
        if (!r) continue;
        for (const k of ['zfc', 'zw']) (a[k] || []).forEach((v, i) => { r[k][i] = (r[k][i] || 0) + v / 3600; });
      }
      return [...m.values()];
    }
  });

  // Resistencia aeróbica: desacoplamiento Pw:HR de las salidas de 1 h o más.
  dash.calc('resistencia', {
    inputs: ['detalles', 'todas'],
    fn: (detalles, todas) => {
      const y = String(P.year()), porId = new Map(todas.map((a) => [a.id, a]));
      return detalles.filter((d) => d.dec != null && d.fecha.startsWith(y) && porId.has(d.id))
        .map((d) => ({id: d.id, fecha: d.fecha, dec: d.dec, nombre: porId.get(d.id).nombre, horas: porId.get(d.id).horas, np: porId.get(d.id).np}))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
    }
  });

  // Ventana de las tarjetas de salidas largas: los últimos 12 meses en la temporada en
  // curso (para ver la evolución hacia la carrera) y el año natural en las pasadas.
  const ventana = () => {
    const y = P.year(), hoy = dash.hoyLocal();
    return y >= Number(hoy.slice(0, 4)) ? [addDias(hoy, -365), hoy] : [`${y}-01-01`, `${y}-12-31`];
  };
  P.ventanaLargas = ventana;
  // Durabilidad: potencia de 20 min (o 5 min) que aún sacas tras 2.000 y 3.000 kJ, en %
  // de tu mejor potencia fresca de los 90 días anteriores a esa salida. Último año.
  dash.calc('durabilidad', {
    inputs: ['detalles', 'todas'],
    fn: (detalles, todas) => {
      const porId = new Map(todas.map((a) => [a.id, a]));
      const [desde, hasta] = ventana();
      const curvas = detalles.filter((d) => d.curva).map((d) => ({f: d.fecha.slice(0, 10), c: d.curva}));
      const ref = (f, dur) => { const f0 = addDias(f, -90); let b = 0; for (const x of curvas) if (x.f >= f0 && x.f <= f) b = Math.max(b, x.c[dur] || 0); return b || null; };
      const pct = (k, f) => {
        if (!k) return null;
        const dur = k[1200] ? 1200 : k[300] ? 300 : null, r = dur && ref(f, dur);
        return r ? {w: k[dur], dur, pct: Math.round(k[dur] / r * 1000) / 10} : null;
      };
      const filas = detalles.filter((d) => d.dur?.k2000 && d.fecha.slice(0, 10) >= desde && d.fecha.slice(0, 10) <= hasta && porId.has(d.id)).map((d) => {
        const a = porId.get(d.id), f = d.fecha.slice(0, 10);
        return {id: d.id, fecha: d.fecha, nombre: a.nombre, horas: a.horas, kj: d.dur.kj, k2: pct(d.dur.k2000, f), k3: pct(d.dur.k3000, f)};
      }).filter((r) => r.k2).sort((a, b) => a.fecha.localeCompare(b.fecha));
      if (!filas.length) return null;
      const hace8 = addDias(hasta, -56);
      const res = (k) => {
        const xs = filas.filter((r) => r[k]), rec = xs.filter((r) => r.fecha.slice(0, 10) >= hace8);
        return xs.length ? {ultimo: xs[xs.length - 1], mejor8: rec.length ? Math.max(...rec.map((r) => r[k].pct)) : null} : null;
      };
      return {filas, k2: res('k2'), k3: res('k3')};
    }
  });

  // Simulacros: cada salida de 3,5 h o más, puntuada frente al plan de la Gigante.
  //   Ritmo: potencia media en las subidas de la primera mitad, con techo de 215–225 W,
  //          y cuánto cae en la segunda mitad.
  //   Comida: gramos de hidratos por hora anotados en Strava («hc 85 g/h» o «hc 300 g»),
  //          objetivo 80–90 g/h.
  const GIGANTE = {techo: [215, 225], hc: [80, 90]};
  P.GIGANTE = GIGANTE;
  // Objetivo de hidratos de cada época (g/h): 65–70 hasta enero, 70–80 en febrero y
  // 80–90 desde marzo, como la Gigante.
  P.hcObjetivo = (f) => (f < '2027-02-01' ? [65, 70] : f < '2027-03-01' ? [70, 80] : [80, 90]);
  // Comida de cada salida con hidratos anotados (Strava o el panel), últimos 6 meses.
  dash.calc('hidratos', {
    inputs: ['todas', 'sensaciones'],
    fn: (todas, S) => {
      const notas = new Map((Array.isArray(S) ? S : []).filter((s) => s.hc_g || s.hc_gh).map((s) => [s.id, s]));
      const desde = addDias(dash.hoyLocal(), -183);
      const filas = todas.filter((a) => notas.has(a.id) && a.horas > 0 && a.fecha.slice(0, 10) >= desde).map((a) => {
        const n = notas.get(a.id), gh = n.hc_gh ?? Math.round(n.hc_g / a.horas);
        return {id: a.id, fecha: a.fecha, nombre: a.nombre, horas: a.horas, gh, g: n.hc_g ?? Math.round(n.hc_gh * a.horas), obj: P.hcObjetivo(a.fecha.slice(0, 10)), estomago: n.estomago ?? null};
      }).sort((a, b) => a.fecha.localeCompare(b.fecha));
      return filas.length ? filas : null;
    }
  });
  dash.calc('simulacros', {
    inputs: ['detalles', 'todas', 'sensaciones', 'ftp_hist', 'zonas'],
    fn: (detalles, todas, S, FH, Z) => {
      const ftpAct = Number(Z?.[0]?.ftp) || null;
      const porId = new Map(todas.map((a) => [a.id, a]));
      const notas = new Map((Array.isArray(S) ? S : []).map((s) => [s.id, s]));
      const [desde, hasta] = ventana();
      const filas = detalles.filter((d) => d.sim && d.fecha.slice(0, 10) >= desde && d.fecha.slice(0, 10) <= hasta && porId.has(d.id)).map((d) => {
        const a = porId.get(d.id), n = notas.get(d.id) || {};
        const s1 = d.sim.s1, s2 = d.sim.s2;
        const caida = s1 && s2 ? Math.round((1 - s2 / s1) * 100) : null;
        // Vatios por latido subiendo: si caen, te cuesta más lo mismo (vacío o piernas).
        const h1 = d.sim.h1, h2 = d.sim.h2;
        const caidaLat = s1 && s2 && h1 && h2 ? Math.round((1 - (s2 / h2) / (s1 / h1)) * 100) : null;
        // Control de aguante: verde si ninguno cae más del 5 %, amarillo hasta el 10 %, rojo más.
        const peor = Math.max(caida ?? -99, caidaLat ?? -99);
        const control = caida == null ? null : peor <= 5 ? 'verde' : peor <= 10 ? 'amarillo' : 'rojo';
        // Techo en las subidas: el del plan, 72–75 % del FTP de esa fecha.
        const ftp = ftpEn(FH, d.fecha.slice(0, 10), ftpAct);
        const techo = ftp ? [Math.round(0.72 * ftp), Math.round(0.75 * ftp)] : GIGANTE.techo;
        let ritmo = null;
        if (s1 != null) {
          ritmo = s1 <= techo[1] ? 5 : s1 <= techo[1] + 10 ? 3 : 1;
          if (caida != null && caida > 15) ritmo = Math.max(0, ritmo - 2);
          else if (caida != null && caida > 8) ritmo = Math.max(0, ritmo - 1);
        }
        const hc = n.hc_gh ?? (n.hc_g && a.horas ? Math.round(n.hc_g / a.horas) : null);
        const obj = P.hcObjetivo(d.fecha.slice(0, 10));
        const comida = hc == null ? null : hc >= obj[0] ? 5 : hc >= obj[0] - 10 ? 3 : 1;
        const nota = ritmo == null && comida == null ? null : Math.round(((ritmo ?? comida) + (comida ?? ritmo)) * 10) / 10;
        return {id: d.id, fecha: d.fecha, nombre: a.nombre, horas: a.horas, desnivel: a.desnivel_m, s1, s2, caida, hc, ritmo, comida, nota, obj, techo, h1, h2, caidaLat, control};
      }).sort((a, b) => b.fecha.localeCompare(a.fecha));
      return filas.length ? {filas, ultimo: filas[0]} : null;
    }
  });

  // ---------- Sensaciones (rpe, piernas, sueño, ánimo de la descripción de Strava) -------
  // Día a día de las últimas 8 semanas con la carga, medias de 7 y 28 días y avisos.
  const SENS = ['rpe', 'piernas', 'sueno', 'animo'];
  dash.calc('sens', {
    inputs: ['sensaciones', 'todas', 'tss', 'carga_total'],
    fn: (S, todas, T, C) => {
      const lista = (Array.isArray(S) ? S : []).filter((s) => s && s.fecha);
      const hoy = dash.hoyLocal(), desde = addDias(hoy, -55);
      const porId = new Map(todas.map((a) => [a.id, a]));
      const carga = new Map(C.map((r) => [r.fecha, r]));
      const dias = [];
      for (let d = desde; d <= hoy; d = addDias(d, 1)) dias.push({fecha: d, tss: Math.round(carga.get(d)?.carga || 0), frescura: carga.has(d) ? Math.round(carga.get(d).frescura) : null});
      const porDia = new Map(dias.map((d) => [d.fecha, d]));
      const acts = [];
      for (const s of lista) {
        const f = s.fecha.slice(0, 10), a = porId.get(s.id), t = T.porId.get(s.id);
        acts.push({...s, dia: f, nombre: a?.nombre || s.nombre || '', horas: a?.horas ?? null, tss: t?.tss ?? null, if: t?.if ?? null});
        const d = porDia.get(f);
        if (!d) continue;
        for (const k of SENS) if (s[k] != null) { (d['_' + k] ||= []).push(s[k]); }
        if (s.sueno_h != null) d.sueno_h = s.sueno_h;
      }
      for (const d of dias) for (const k of SENS) if (d['_' + k]) { d[k] = Math.round(media(d['_' + k]) * 10) / 10; delete d['_' + k]; }
      // Medias móviles de cada día: 7 días (corto plazo) y 28 días (largo plazo), con cuántas
      // notas sale cada una.
      for (const d of dias) for (const k of SENS) for (const n of [7, 28]) {
        const xs = acts.filter((a) => a[k] != null && a.dia <= d.fecha && a.dia > addDias(d.fecha, -n)).map((a) => a[k]);
        if (xs.length) { d[`${k}_${n}`] = Math.round(media(xs) * 10) / 10; d[`${k}_${n}n`] = xs.length; }
      }
      const med = (n, k) => { const xs = acts.filter((a) => a.dia > addDias(hoy, -n) && a[k] != null).map((a) => a[k]); return xs.length ? {v: Math.round(media(xs) * 10) / 10, n: xs.length} : null; };
      const res = {};
      for (const k of SENS) res[k] = {d7: med(7, k), d28: med(28, k)};
      const alertas = [];
      const piernas = acts.filter((a) => a.piernas != null && a.dia > addDias(hoy, -7)).slice(-3).map((a) => a.piernas);
      if (piernas.length >= 2 && media(piernas) <= 4) alertas.push(['warn', `Piernas flojas en tus últimas sesiones (${String(Math.round(media(piernas) * 10) / 10).replace('.', ',')}/10): cambia la próxima sesión de calidad por un rodaje suave.`]);
      if (res.sueno.d7 && res.sueno.d7.n >= 2 && res.sueno.d7.v <= 5) alertas.push(['warn', `Duermes mal esta semana (${String(res.sueno.d7.v).replace('.', ',')}/10): baja la intensidad hasta recuperar el sueño.`]);
      const durasSuaves = acts.filter((a) => a.dia > addDias(hoy, -7) && a.rpe >= 7 && a.if != null && a.if < 0.75);
      if (durasSuaves.length >= 2) alertas.push(['warn', `${durasSuaves.length} sesiones suaves se te han hecho duras (rpe 7 o más): señal de fatiga acumulada.`]);
      return {dias, acts, res, alertas, n: lista.length, ultima: acts[acts.length - 1] || null};
    }
  });

  // ---------- Intervals.icu: forma y fatiga de Intervals frente a las del panel, eFTP y
  // bienestar (VFC, pulso en reposo, sueño, peso). Vacío si no están los secretos.
  dash.calc('intervals_cmp', {
    inputs: ['intervals', 'carga_total'],
    fn: (I, C) => {
      const filas = (Array.isArray(I) ? I : []).filter((r) => r && r.fecha);
      if (!filas.length) return null;
      const hoy = dash.hoyLocal(), desde = addDias(hoy, -181);
      const porFecha = new Map(C.map((r) => [r.fecha, r]));
      const dias = filas.filter((r) => r.fecha >= desde && r.fecha <= hoy).map((r) => {
        const p = porFecha.get(r.fecha);
        return {fecha: r.fecha, ctl_i: r.ctl, atl_i: r.atl, ctl_p: p ? Math.round(p.forma * 10) / 10 : null, atl_p: p ? Math.round(p.fatiga * 10) / 10 : null};
      });
      const u = [...dias].reverse().find((d) => d.ctl_i != null && d.ctl_p != null) || null;
      const ult = (k) => { for (let i = filas.length - 1; i >= 0; i--) if (filas[i][k] != null) return {v: filas[i][k], fecha: filas[i].fecha}; return null; };
      const media = (k, a, b) => { const xs = filas.filter((r) => r.fecha > addDias(hoy, -a) && r.fecha <= addDias(hoy, -b) && r[k] != null).map((r) => r[k]); return xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null; };
      const bien = {};
      for (const k of ['vfc', 'fc_reposo', 'sueno_h', 'peso']) bien[k] = {ultimo: ult(k), d7: media(k, 7, 0), base: media(k, 35, 7)};
      const alertas = [];
      if (bien.vfc.d7 && bien.vfc.base && bien.vfc.d7 < bien.vfc.base * 0.9) alertas.push(['warn', `Tu VFC de esta semana (${Math.round(bien.vfc.d7)}) está más de un 10 % por debajo de lo normal (${Math.round(bien.vfc.base)}): señal de fatiga, baja la intensidad.`]);
      if (bien.fc_reposo.d7 && bien.fc_reposo.base && bien.fc_reposo.d7 >= bien.fc_reposo.base + 5) alertas.push(['warn', `El pulso en reposo ha subido ${Math.round(bien.fc_reposo.d7 - bien.fc_reposo.base)} pulsaciones sobre lo normal: puede ser fatiga o que estés incubando algo.`]);
      return {dias, ultimo: u, dif: u ? Math.round(u.ctl_p - u.ctl_i) : null, eftp: ult('eftp'), bien, alertas};
    }
  });

  // ---------- Carreras: etapas y ediciones -------------------------------------------
  // (mismas reglas que scripts/carreras.mjs)
  const nombreBase = (nombre = '') => String(nombre).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(19|20)\d{2}\b|\b\d{1,2}\b/g, ' ')
    .replace(/\b(\d+)?\s*(a|ª|era|er|ero|º|o)?\s*etapa\s*\d*\b|\betapa\b|\bstage\s*\d*\b/g, ' ')
    .replace(/\b(1era|2a|3a|1a|1ª|2ª|3ª|dnf|race|by|de|del|la|el|los|las|y|a|en|hasta|\w*km\w*)\b/g, ' ')
    .replace(/[^a-z0-9ñ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const palabras = (n) => new Set(nombreBase(n).split(' ').filter((w) => w.length > 2));
  const jaccard = (A, B) => { if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / (A.size + B.size - n); };
  const esEtapa = (n) => /etapa|stage/i.test(n || '');
  const nombreSinEtapa = (n) => n.replace(/\b(\d+\s*(ª|a|era|º)?\s*)?etapa\s*\d*\b|\bstage\s*\d*\b/ig, ' ').replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase());
  P.nombreBase = nombreBase;

  // Las vueltas por etapas (días seguidos, mismo nombre) se agrupan en una sola carrera:
  // la clasificación final es la de la última etapa.
  dash.calc('carreras_grp', {
    inputs: ['carreras', 'tss'],
    fn: (carreras, T) => {
      const cs = [...carreras].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((c) => ({...c, tss: T.porId.get(c.id)?.tss ?? null, if: T.porId.get(c.id)?.if ?? null}));
      const out = [];
      for (const c of cs) {
        const prev = out[out.length - 1];
        const ult = prev && (prev.etapas ? prev.etapas[prev.etapas.length - 1] : prev);
        if (ult && (esEtapa(c.nombre) || esEtapa(ult.nombre)) && difDias(ult.fecha.slice(0, 10), c.fecha.slice(0, 10)) <= 2 &&
            jaccard(palabras(c.nombre), palabras(ult.nombre)) >= 0.5) {
          if (!prev.etapas) out[out.length - 1] = {...prev, etapas: [prev]};
          const g = out[out.length - 1];
          g.etapas.push(c);
          const e = g.etapas;
          Object.assign(g, {nombre: nombreSinEtapa(e[0].nombre), fecha_fin: c.fecha, km: e.reduce((s, x) => s + x.km, 0), desnivel_m: e.reduce((s, x) => s + x.desnivel_m, 0),
            tiempo_s: e.reduce((s, x) => s + (x.tiempo_s || 0), 0), horas: e.reduce((s, x) => s + (x.horas || 0), 0), tss: e.reduce((s, x) => s + (x.tss || 0), 0),
            general: c.general ?? g.general, general_total: c.general != null ? c.general_total : g.general_total,
            categoria: c.categoria ?? g.categoria, categoria_total: c.categoria != null ? c.categoria_total : g.categoria_total,
            cat_nombre: c.cat_nombre || g.cat_nombre, dnf: e.some((x) => x.dnf), np: null, if: null, clima: g.clima || c.clima});
        } else out.push(c);
      }
      return out.sort((a, b) => b.fecha.localeCompare(a.fecha));
    }
  });
  dash.calc('carreras_temp', {inputs: ['carreras_grp'], fn: (g) => g.filter((c) => c.fecha.startsWith(String(P.year())))});

  // Ediciones anteriores de una carrera: mismo nombre (sin años ni etapas) y misma época
  // del año. "Gigante de Piedra" no empareja con "Gigante de Piedra Small".
  const DISTINTIVAS = new Set(['small', 'plata', 'oro', 'corta', 'larga', 'mini', 'media', 'half', 'short', 'long', 'junior', 'non', 'stop', 'nonstop', 'xco', 'ultra', 'marcha', 'open']);
  const ediciones = (nombre, fecha, grupos) => {
    const base = palabras(nombre), mes = Number(fecha.slice(5, 7));
    const cand = grupos.filter((g) => g.fecha.slice(0, 10) < fecha.slice(0, 10))
      .filter((g) => { const dm = Math.abs(Number(g.fecha.slice(5, 7)) - mes); return Math.min(dm, 12 - dm) <= 1; })
      .map((g) => ({g, w: palabras(g.nombre)}))
      .filter(({w}) => (base.size && [...base].every((x) => w.has(x))) || jaccard(base, w) >= 0.75);
    const extra = (w) => [...w].filter((x) => !base.has(x));
    let sel = cand.filter((c) => extra(c.w).every((x) => !DISTINTIVAS.has(x)));
    if (!sel.length && cand.length) {
      const ref = [...cand].sort((a, b) => b.g.fecha.localeCompare(a.g.fecha))[0].w;
      sel = cand.filter((c) => c.w.size === ref.size && [...ref].every((x) => c.w.has(x)));
    }
    return sel.map((c) => c.g).sort((a, b) => b.fecha.localeCompare(a.fecha));
  };
  P.ediciones = ediciones;

  // ---------- Camino al objetivo A ----------------------------------------------------
  const FASES = [
    [113, 'Base', 'Volumen en Z2, fuerza en gimnasio y técnica en MTB. Sube la carga poco a poco: +3 a +5 de forma por semana.'],
    [57, 'Construcción', 'Más horas y trabajo de umbral y sweet spot. Empieza con salidas largas de 4–6 h con desnivel.'],
    [22, 'Específico', 'Simula la carrera: salidas muy largas con mucho desnivel, ritmo de carrera, comida y bebida como el día D.'],
    [11, 'Pico', 'Últimos bloques duros. La última salida muy larga, unas 3 semanas antes. Empieza a cuidar el descanso.'],
    [1, 'Puesta a punto', 'Baja el volumen un 40–50 % y mantén toques cortos de intensidad para llegar fresco (frescura de +5 a +15).'],
    [0, 'Día de carrera', 'Todo el trabajo está hecho. Sal a disfrutar y a ejecutar tu plan de ritmo y nutrición.']
  ];
  const faseDe = (dias) => FASES.find(([min]) => dias >= min) || FASES[FASES.length - 1];
  const simular = (ctl, atl, cargas) => cargas.map((c) => { const tsb = ctl - atl; ctl += (c - ctl) / 42; atl += (c - atl) / 7; return {ctl, atl, tsb}; });
  const DIAS_TAPER = 10, TSB_OBJETIVO = 10;
  // Factor de puesta a punto: la carga de los últimos días (fracción de la habitual) que
  // deja la frescura del día de la carrera en TSB_OBJETIVO (+10), dentro de un 30–100 %.
  const factorTaper = (ctl, atl, cargaBase, nCarga, nTaper) => {
    let lo = 0.3, hi = 1;
    for (let i = 0; i < 25; i++) {
      const f = (lo + hi) / 2, s = simular(ctl, atl, [...Array(nCarga).fill(cargaBase), ...Array(nTaper).fill(cargaBase * f)]);
      const u = s[s.length - 1], tsb = u ? u.ctl - u.atl : ctl - atl;
      if (tsb > TSB_OBJETIVO) lo = f; else hi = f;
    }
    return (lo + hi) / 2;
  };

  dash.calc('camino', {
    inputs: ['calendario', 'carga_total', 'carreras_grp', 'todas', 'tss'],
    fn: (cal, C, grupos, todas, T) => {
      const hoy = dash.hoyLocal();
      const prox = (cal || []).filter((c) => c.fecha >= hoy);
      const A = prox.find((c) => c.prioridad === 'A');
      if (!A || !C.length) return {sinA: true, prox};
      const dias = difDias(hoy, A.fecha), [, fase, consejo] = faseDe(dias);
      const porFecha = new Map(C.map((r) => [r.fecha, r]));
      const h = C[C.length - 1];

      // Ediciones anteriores de la carrera A con la forma con que llegaste a cada una.
      const eds = ediciones(A.nombre, A.fecha, grupos).map((g) => {
        const f = g.fecha.slice(0, 10), r = porFecha.get(f);
        const tray = [];
        for (let k = -150; k <= 0; k += 2) { const x = porFecha.get(addDias(f, k)); if (x) tray.push({k, ctl: x.forma}); }
        return {...g, ctl: r ? r.forma : null, tsb: r ? r.frescura : null, tray};
      });
      const mejorCtl = Math.max(0, ...eds.map((e) => e.ctl || 0));

      // Objetivo de forma: un poco por encima de tu mejor llegada anterior, sin pedir
      // más de +6 de forma por semana desde hoy.
      const semanasCarga = Math.max(0, (dias - DIAS_TAPER) / 7);
      const deseado = mejorCtl ? mejorCtl + 5 : h.forma + 15;
      const objetivo = Math.round(Math.max(h.forma, Math.min(deseado + 4, h.forma + 6 * semanasCarga)));
      const nCarga = Math.max(0, dias - DIAS_TAPER), q = 41 / 42;
      // Carga diaria constante que lleva tu forma al objetivo justo antes de la puesta a punto.
      const L = nCarga > 0 ? Math.max(0, (objetivo - h.forma * q ** nCarga) / (1 - q ** nCarga)) : h.forma;
      const nTaper = Math.min(dias, DIAS_TAPER);
      const fP = factorTaper(h.forma, h.fatiga, L, nCarga, nTaper);
      const plan = [...Array(nCarga).fill(L), ...Array(nTaper).fill(L * fP)];
      const m28 = media(C.slice(-28).map((r) => r.carga)), fA = factorTaper(h.forma, h.fatiga, m28, nCarga, nTaper);
      const actual = h.forma > 0 ? [...Array(nCarga).fill(m28), ...Array(nTaper).fill(m28 * fA)] : [];
      const sPlan = simular(h.forma, h.fatiga, plan), sAct = simular(h.forma, h.fatiga, actual);
      const fechas = plan.map((_, i) => addDias(hoy, i + 1));
      const enDia = (s, f) => { const i = difDias(hoy, f) - 1; return i >= 0 && i < s.length ? s[i] : null; };
      const llegada = (s) => { const r = s.length ? s[s.length - 1] : null; return r ? {ctl: r.ctl, tsb: r.ctl - r.atl} : {ctl: h.forma, tsb: h.forma - h.fatiga}; };

      // Salida más larga de las últimas 8 semanas frente a la duración de la carrera.
      const d56 = addDias(hoy, -56);
      const larga = todas.filter((a) => esBici(a.deporte) && a.fecha.slice(0, 10) >= d56).sort((a, b) => b.horas - a.horas)[0] || null;
      const durCarrera = eds.find((e) => !e.dnf && e.horas)?.horas || null;
      const semanaTss = Math.round(7 * (dias > DIAS_TAPER ? L : L * fP));
      const semanaActual = Math.round(todas.filter((a) => a.fecha.slice(0, 10) >= lunesDe(hoy)).reduce((s, a) => s + (T.porId.get(a.id)?.tss || 0), 0));

      const hitos = prox.filter((c) => c !== A && c.fecha <= A.fecha).map((c) => {
        const p = enDia(sPlan, c.fecha), e = ediciones(c.nombre, c.fecha, grupos);
        return {...c, dias: difDias(hoy, c.fecha), ctl: p ? p.ctl : null, tsb: p ? p.tsb : null, ultima: e[0] || null};
      });
      const despues = prox.filter((c) => c.fecha > A.fecha).map((c) => ({...c, dias: difDias(hoy, c.fecha), ultima: ediciones(c.nombre, c.fecha, grupos)[0] || null}));

      return {A, dias, fase, consejo, objetivo, cargaDia: L, taperPct: Math.round((1 - fP) * 100), semanaTss, semanaActual, rampa: semanasCarga > 0 ? (objetivo - h.forma) / semanasCarga : 0,
        hoy: {fecha: hoy, ctl: h.forma, atl: h.fatiga, tsb: h.frescura},
        llegadaPlan: llegada(sPlan), llegadaActual: llegada(sAct), eds, hitos, despues, larga, durCarrera,
        serie: fechas.map((f, i) => ({fecha: f, plan: sPlan[i].ctl, planTsb: sPlan[i].tsb, actual: sAct[i] ? sAct[i].ctl : null})),
        historia: C.slice(-150).map((r) => ({fecha: r.fecha, ctl: r.forma, tsb: r.frescura}))};
    }
  });
}
