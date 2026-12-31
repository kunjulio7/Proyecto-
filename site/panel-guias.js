// «Para hoy» en la vista Hoy: lo que toca ese día según las guías de comida, pesas,
// material y ritmo. Las guías llegan dentro de los datos cifrados (plan/guias.cifrado),
// porque llevan datos de salud y de dieta: aquí no hay ni una cifra de ellas, solo las
// reglas para elegir qué parte sale cada día. Para cambiar una guía se cambia ese archivo.
(function () {
  const P = window.pe;
  const dia = (f) => new Date(`${f}T12:00:00Z`).getUTCDay();
  const ultimo = (lista, f) => (lista || []).filter((x) => x.desde <= f).sort((a, b) => a.desde.localeCompare(b.desde)).pop() || null;
  const fH = (h) => String(Math.round(h * 10) / 10).replace('.', ',');

  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  // Sesión de pesas de un día, o null si no toca. {pierna} en un paso se cambia por el peso
  // de esa fecha («sin peso, 2 × 10», «8 kg, 2 × 12»…), para que cada ejercicio diga su peso.
  const pesasDe = (W, f, x, carreras) => {
    const per = (W.periodos || []).find((p) => p.desde <= f && f <= p.hasta);
    const cual = per && per.dias?.[dia(f)];
    if (!cual || !W.sesiones?.[cual]) return null;
    // En pausa (W.pausa, sin fecha de vuelta): fuera todo lo que lleve pierna.
    if (W.pausa && cual !== 'tronco') return null;
    const suave = ['descarga', 'carrera', 'puesta'].includes(x.sem);
    // En semana suave queda solo la sesión principal, con la mitad de series.
    if (suave && per.descargaMitad && cual !== 'principal') return null;
    const S = W.sesiones[cual], pasos = [];
    const cerca = [1, 2, 3].some((n) => ['test', 'simulacro', 'carrera'].includes(x.proximos?.get(P.addDias(f, n))))
      || carreras.some((r) => r.d >= 1 && r.d <= 3);
    if (cerca && cual !== 'tronco') return {titulo: 'Pesas: hoy sin pierna', pasos: [W.antes]};
    const peso = cual !== 'tronco' && S.peso !== false && ultimo(W.pesos, f);
    const conPierna = S.pasos.some((t) => t.includes('{pierna}'));
    if (per.nota) pasos.push(per.nota);
    if (peso && !conPierna) pasos.push(`${peso.texto}.`);
    if (suave && per.descargaMitad) pasos.push(W.descarga);
    pasos.push(...S.pasos.map((t) => t.replace('{pierna}', peso ? peso.texto : 'sin peso')), ...(cual === 'tronco' ? [] : W.reglas || []));
    return {titulo: S.titulo, pasos: pasos.filter(Boolean), peso: conPierna && peso ? peso.texto : null};
  };

  const corto = (b) => b.titulo === 'Pesas: hoy sin pierna' ? 'solo tronco, sin pierna' : `${b.titulo.replace(/^Pesas: /, '').toLowerCase()}${b.peso ? ` (${b.peso})` : ''}`;
  // Para la línea «Mañana» de Hoy: «pesas: vuelta suave (sin peso, 2 × 10)», o null.
  P.pesasCorto = (g, x) => {
    if (!g?.pesas || !x?.fecha) return null;
    const carreras = (x.calendario || []).map((r) => ({...r, d: P.difDias(x.fecha, r.fecha)}));
    if (carreras.some((r) => r.d === 0)) return null;
    const b = pesasDe(g.pesas, x.fecha, x, carreras);
    return b ? `pesas: ${corto(b)}` : null;
  };

  // g: las guías; x: {fecha, tipo, h, sem (tipo de semana), ftp, proximos (Map fecha → tipo),
  // calendario [{fecha, nombre, prioridad}]}. Devuelve [{titulo, pasos}] en el orden del día.
  P.guiasDia = (g, x) => {
    if (!g || !x?.fecha) return [];
    const f = x.fecha, out = [];
    const carreras = (x.calendario || []).map((r) => ({...r, d: P.difDias(f, r.fecha)}));
    const hoyCarrera = carreras.find((r) => r.d === 0);
    // Carrera: material (una semana antes, la víspera y el día) y, en la A, carga y ritmo.
    if (g.carrera) {
      for (const r of carreras) {
        const k = r.d === 7 ? 'semana' : r.d === 1 ? 'vispera' : r.d === 0 ? 'dia' : null;
        const b = k && g.carrera[k];
        if (b) out.push({titulo: `${b.titulo} · ${r.nombre}`, pasos: b.pasos});
      }
    }
    const A = carreras.find((r) => r.prioridad === 'A' && r.d >= 0 && r.d <= 2);
    if (A && g.gigante) {
      const G = g.gigante;
      if (A.d >= 1 && G.carga) out.push({titulo: G.carga.titulo, pasos: G.carga.pasos});
      if (A.d === 0) {
        const plan = x.ftp && x.ftp >= (G.umbralFtp || Infinity) ? 'A' : 'B';
        out.push({titulo: `Ritmo: plan ${plan} (FTP ${x.ftp || '–'} W)`, pasos: [...(G.ritmo?.[plan] || []), ...(G.reglas || [])]});
        out.push({titulo: 'Comida en carrera', pasos: [G.desayuno, G.comida].filter(Boolean)});
      }
    }
    // Comida en los fondos (no en el día de carrera, que ya lleva la suya).
    const C = g.comida, mes = C && ultimo(C.meses, f);
    if (mes && !hoyCarrera && (x.tipo === 'fondo' || x.tipo === 'simulacro') && x.h >= 3) {
      const gph = Math.round(mes.total / mes.horas);
      out.push({titulo: `Comida: ${Math.round(gph * x.h)} g de hidratos en ${fH(x.h)} h (${gph} g/h)`, pasos: [
        `Bidones: ${mes.bidones}${mes.horas !== x.h ? ` (para ${fH(mes.horas)} h)` : ''}. Mezcla: ${mes.mezcla}.`,
        `Sólido: ${mes.solido}.`, C.desayuno, ...(C.reglas || [])].filter(Boolean)});
    } else if (mes && x.tipo === 'medio' && C.medio) {
      out.push({titulo: `Comida: ${Math.round(mes.total / mes.horas)} g de hidratos por hora`, pasos: [C.medio, `Bidones: mezcla de ${mes.mezcla}.`, (C.reglas || [])[0]].filter(Boolean)});
    }
    if (x.tipo === 'simulacro' && g.simulacro?.length) out.push({titulo: 'Ritmo del simulacro', pasos: g.simulacro});
    // Pesas: el periodo y el día de la semana dicen qué sesión toca. Si hoy no toca, se dice
    // claro y se avisa de la próxima (en los 7 días siguientes).
    const W = g.pesas;
    if (W && !hoyCarrera) {
      const hoyP = pesasDe(W, f, x, carreras);
      if (hoyP) out.push(hoyP);
      else if (!(W.periodos || []).some((p) => p.hasta >= f && p.desde <= P.addDias(f, 7))) { /* fuera de temporada de pesas */ }
      else if (W.pausa) out.push({titulo: 'Pesas de pierna: en pausa', pasos: [W.pausa]});
      else {
        let prox = null;
        for (let n = 1; n <= 7 && !prox; n++) {
          const f2 = P.addDias(f, n), c2 = carreras.map((r) => ({...r, d: r.d - n}));
          if (c2.some((r) => r.d === 0)) continue;
          const b = pesasDe(W, f2, x, c2);
          if (b) prox = `${n === 1 ? 'Mañana' : `El ${DIAS[dia(f2)]} ${Number(f2.slice(8))}`}: ${corto(b)}.`;
        }
        out.push({titulo: 'Pesas: hoy no tocan', pasos: [prox || 'En los próximos 7 días tampoco.']});
      }
    }
    return out;
  };

  // Caja para «Hoy», o null si hoy no toca nada de las guías.
  P.cajaGuias = (bloques) => {
    if (!bloques?.length) return null;
    const caja = P.nodo('div', 'pe-guias');
    caja.append(P.nodo('p', 'pe-eyebrow', 'Para hoy'));
    for (const b of bloques) {
      const det = document.createElement('details');
      det.className = 'pe-guia';
      det.open = bloques.length <= 2;
      det.append(P.nodo('summary', null, b.titulo));
      const ul = P.nodo('ul', 'pe-s');
      for (const p of b.pasos) ul.append(P.nodo('li', null, p));
      det.append(ul);
      caja.append(det);
    }
    return caja;
  };
})();
