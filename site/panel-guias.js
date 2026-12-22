// «Para hoy» en la vista Hoy: lo que toca ese día según las guías de comida, pesas,
// material y ritmo. Las guías llegan dentro de los datos cifrados (plan/guias.cifrado),
// porque llevan datos de salud y de dieta: aquí no hay ni una cifra de ellas, solo las
// reglas para elegir qué parte sale cada día. Para cambiar una guía se cambia ese archivo.
(function () {
  const P = window.pe;
  const dia = (f) => new Date(`${f}T12:00:00Z`).getUTCDay();
  const ultimo = (lista, f) => (lista || []).filter((x) => x.desde <= f).sort((a, b) => a.desde.localeCompare(b.desde)).pop() || null;
  const fH = (h) => String(Math.round(h * 10) / 10).replace('.', ',');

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
    // Pesas: el periodo y el día de la semana dicen qué sesión toca.
    const W = g.pesas, per = W && (W.periodos || []).find((p) => p.desde <= f && f <= p.hasta);
    const cual = per && !hoyCarrera && per.dias?.[dia(f)];
    if (cual && W.sesiones?.[cual]) {
      const suave = ['descarga', 'carrera', 'puesta'].includes(x.sem);
      // En semana suave queda solo la sesión principal, con la mitad de series.
      if (!(suave && per.descargaMitad && cual !== 'principal')) {
        const S = W.sesiones[cual], pasos = [];
        const cerca = [1, 2, 3].some((n) => ['test', 'simulacro', 'carrera'].includes(x.proximos?.get(P.addDias(f, n))))
          || carreras.some((r) => r.d >= 1 && r.d <= 3);
        if (cerca && cual !== 'tronco') pasos.push(W.antes);
        else {
          if (per.nota) pasos.push(per.nota);
          const peso = cual !== 'tronco' && ultimo(W.pesos, f);
          if (peso) pasos.push(`${peso.texto}.`);
          if (suave && per.descargaMitad) pasos.push(W.descarga);
          pasos.push(...S.pasos, ...(cual === 'tronco' ? [] : W.reglas || []));
        }
        out.push({titulo: cerca && cual !== 'tronco' ? 'Pesas: hoy sin pierna' : S.titulo, pasos: pasos.filter(Boolean)});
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
