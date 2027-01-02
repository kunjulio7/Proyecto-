// Dibujos del camino hacia el objetivo A (p. ej. la Gigante de Piedra): cuenta atrás,
// fase, forma necesaria, gráfico de forma hasta el día de la carrera comparado con las
// ediciones anteriores, y las carreras intermedias.
{
  const P = window.pe;
  const nada = (el, msg) => { const d = P.nodo('div', 'pe-empty', msg); el.replaceChildren(d); };
  const cam = () => { const c = dash.data('camino'); return c.status === 'ok' ? c.data : null; };
  // El plan de entrenamiento (con tus horas disponibles) manda: sus cifras sustituyen a la
  // carga teórica sin límite de horas del camino para que todo el panel diga lo mismo.
  const plan = () => { const p = dash.data('plan'); return p.status === 'ok' && p.data && p.data.semanas?.length ? p.data : null; };
  const mas = (f, n) => { const d = P.parse(f); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // Forma y frescura previstas por el plan, día a día (interpoladas entre los domingos).
  const curvaPlan = (c, p) => {
    const pts = [{fecha: c.hoy.fecha, ctl: c.hoy.ctl, tsb: c.hoy.tsb}];
    for (const s of p.semanas) {
      const dom = mas(s.lunes, 6);
      if (dom > c.hoy.fecha && dom < c.A.fecha) pts.push({fecha: dom, ctl: s.ctl, tsb: s.tsb});
    }
    if (p.llegada) pts.push({fecha: c.A.fecha, ctl: p.llegada.ctl, tsb: p.llegada.tsb});
    const out = new Map();
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = P.difDias(a.fecha, b.fecha);
      for (let k = 1; k <= n; k++) {
        const f = mas(a.fecha, k);
        out.set(f, {ctl: a.ctl + (b.ctl - a.ctl) * k / n, tsb: a.tsb + (b.tsb - a.tsb) * k / n});
      }
    }
    return out;
  };
  const fT = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`; };
  const fechaLarga = (f) => { const d = P.parse(f); return `${d.getUTCDate()} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getUTCMonth()]}`; };
  const stat = (k, valor, unidad, sub, cls) => {
    const c = P.nodo('div', 'pe-stat');
    const v = P.nodo('p', 'pe-v'); v.append(P.nodo('span', null, valor));
    if (unidad) v.append(P.nodo('small', null, unidad));
    c.append(P.nodo('p', 'pe-k', k), v, P.nodo('p', 'pe-s' + (cls ? ' ' + cls : ''), sub));
    return c;
  };
  const signo = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${P.fInt(Math.abs(x))}`;

  dash.draw('camino_titulo', (el) => {
    const c = cam();
    el.textContent = c && !c.sinA ? `Camino a la ${c.A.nombre.replace(/^(la|el)\s+/i, '')}` : 'Tu objetivo de la temporada';
  });

  dash.draw('camino_head', (el) => {
    const c = cam();
    el.replaceChildren();
    if (!c) return;
    if (c.sinA) {
      const p = P.nodo('div', 'pe-empty');
      p.append('Añade tus próximas carreras en el secreto ', P.nodo('code', null, 'PANEL_CARRERAS'), ' de GitHub (una por línea: ', P.nodo('code', null, 'AAAA-MM-DD | Nombre | A'), '). La carrera con prioridad A será el objetivo de todo el panel.');
      el.append(p);
      return;
    }
    const cd = P.nodo('div', 'pe-cuenta');
    const n = P.nodo('p', 'pe-cuenta-n'); n.append(P.nodo('span', null, P.fInt(c.dias)), P.nodo('small', null, c.dias === 1 ? 'día' : 'días'));
    cd.append(n, P.nodo('p', 'pe-cuenta-s', `${fechaLarga(c.A.fecha)} · ${Math.floor(c.dias / 7)} semanas${c.A.nota ? ` · ${c.A.nota}` : ''}`));
    const fase = P.nodo('div', 'pe-fase');
    const b = P.nodo('p', 'pe-fase-k'); b.append(P.nodo('span', 'pe-badge', `Fase: ${c.fase}`));
    fase.append(b, P.nodo('p', 'pe-s', c.consejo));
    el.append(cd, fase);
  });

  dash.draw('camino_tiles', (el) => {
    const c = cam();
    el.replaceChildren();
    if (!c || c.sinA) return;
    const p = plan(), la = c.llegadaActual;
    const lp = p ? p.llegada : c.llegadaPlan, semTss = p ? p.semanas[0].tss : c.semanaTss;
    const horas = p ? `${P.f1(p.horasTope).replace(',0', '')} h` : '';
    const subLlegada = p && p.limitado ? `Ni con hasta ${horas} por semana llega al objetivo (${P.fInt(c.objetivo)})`
      : p ? 'Forma · frescura el día de la carrera siguiendo el plan'
        : `Forma · frescura el día de la carrera, bajando la carga un ${c.taperPct} % los 10 últimos días`;
    el.append(
      stat('Forma hoy → objetivo', `${P.fInt(c.hoy.ctl)} → ${P.fInt(c.objetivo)}`, '', c.rampa > 0.5 ? `+${P.f1(c.rampa)} de forma por semana hasta la puesta a punto` : 'Mantén la forma y llega fresco', c.rampa > 6 ? 'pe-warn' : ''),
      stat('Carga esta semana', P.fInt(c.semanaActual), 'TSS', `Objetivo de la semana: ${P.fInt(semTss)} TSS`, c.semanaActual >= semTss * 0.9 ? 'pe-ok' : ''),
      stat('Llegada con el plan', `${P.fInt(lp.ctl)} · ${signo(lp.tsb)}`, '', subLlegada, lp.tsb >= 0 && lp.tsb <= 20 && !(p && p.limitado) ? 'pe-ok' : 'pe-warn'),
      stat('Si sigues como ahora', `${P.fInt(la.ctl)} · ${signo(la.tsb)}`, '', `Con tu carga media de las últimas 4 semanas y la misma puesta a punto`, la.ctl >= c.objetivo - 3 ? 'pe-ok' : 'pe-warn'),
      c.larga ? stat('Salida más larga (8 sem.)', P.f1(c.larga.horas), 'h', c.durCarrera ? `La última vez la carrera te llevó ${P.f1(c.durCarrera)} h en movimiento` : c.larga.nombre,
        c.durCarrera && c.larga.horas < c.durCarrera * 0.5 && c.dias < 60 ? 'pe-warn' : '') : stat('Salida más larga (8 sem.)', '—', '', 'Sin salidas en bici')
    );
  });

  dash.draw('camino_graf', (el) => {
    const c = cam();
    if (!c || c.sinA) { el.replaceChildren(); return; }
    // En tablet y escritorio la caja del gráfico llena su tarjeta (--fill: 1).
    const llena = getComputedStyle(el).getPropertyValue('--fill').trim() === '1' && el.clientHeight > 200;
    const W = el.clientWidth, H = llena ? el.clientHeight : Math.max(240, Math.min(320, W * 0.62)), mg = {t: 44, r: 14, b: 24, l: 34};
    const hist = c.historia.map((r) => ({...r, d: P.parse(r.fecha)}));
    const p = plan(), cp = p ? curvaPlan(c, p) : null;
    const serie = c.serie.map((r) => { const q = cp && cp.get(r.fecha); return {...r, ...(q ? {plan: q.ctl, planTsb: q.tsb} : {}), d: P.parse(r.fecha)}; });
    const x0 = hist.length ? hist[0].d : P.parse(c.hoy.fecha), xA = P.parse(c.A.fecha);
    const x = d3.scaleUtc([x0, new Date(+xA + 4 * 864e5)], [mg.l, W - mg.r]);
    // Ediciones anteriores alineadas por días hasta la carrera.
    const fantasmas = c.eds.filter((e) => e.tray.length).map((e) => ({e, pts: e.tray.map((p) => ({d: new Date(+xA + p.k * 864e5), ctl: p.ctl})).filter((p) => p.d >= x0)}));
    const yMax = d3.max([...hist.map((r) => r.ctl), ...serie.map((r) => Math.max(r.plan, r.actual || 0)), c.objetivo, ...fantasmas.flatMap((f) => f.pts.map((p) => p.ctl))]) || 10;
    const yS = d3.scaleLinear([0, yMax * 1.08], [H - mg.b, mg.t]).nice();
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Forma hasta la ${c.A.nombre}: plan y ediciones anteriores`);
    const g = svg.append('g').attr('class', 'grid');
    for (const t of yS.ticks(4)) {
      g.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', Math.round(yS(t)) + 0.5).attr('y2', Math.round(yS(t)) + 0.5);
      svg.append('text').attr('x', mg.l - 8).attr('y', yS(t) + 4).attr('text-anchor', 'end').text(t);
    }
    const line = d3.line().x((p) => x(p.d)).y((p) => yS(p.ctl)).curve(d3.curveMonotoneX);
    const etqs = [];
    for (const {e, pts} of fantasmas) {
      if (pts.length < 2) continue;
      svg.append('path').attr('d', line(pts)).style('fill', 'none').style('stroke', 'var(--ref)').style('stroke-width', 1.25).style('stroke-opacity', 0.55);
      const u = pts[pts.length - 1];
      etqs.push({x: x(u.d) - 4, y: yS(u.ctl) - 4, txt: `${e.fecha.slice(0, 4)}${e.general ? ` · ${e.general}º` : e.dnf ? ' · DNF' : ''}`});
    }
    // Etiquetas de las ediciones: separadas al menos una línea para que no se pisen.
    etqs.sort((a, b) => a.y - b.y);
    for (let i = 1; i < etqs.length; i++) etqs[i].y = Math.max(etqs[i].y, etqs[i - 1].y + 15);
    const exceso = etqs.length ? etqs[etqs.length - 1].y - (H - mg.b - 4) : 0;
    for (const t of etqs) {
      t.y = Math.max(mg.t + 10, t.y - Math.max(0, exceso));
      svg.append('text').attr('class', 'halo').attr('x', t.x).attr('y', t.y).attr('text-anchor', 'end').text(t.txt);
    }
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(c.objetivo)).attr('y2', yS(c.objetivo)).style('stroke', 'var(--accent)').style('stroke-dasharray', '2 4').style('stroke-opacity', 0.7);
    svg.append('text').attr('class', 'halo lbl').attr('x', mg.l + 4).attr('y', yS(c.objetivo) - 6).style('fill', 'var(--accent-text)').text(`Objetivo de forma ${c.objetivo}`);
    const anterior = serie.filter((r) => r.actual != null);
    if (anterior.length) svg.append('path').attr('d', d3.line().x((p) => x(p.d)).y((p) => yS(p.actual)).curve(d3.curveMonotoneX)([{d: P.parse(c.hoy.fecha), actual: c.hoy.ctl}, ...anterior])).style('fill', 'none').style('stroke', 'var(--muted)').style('stroke-width', 1.75).style('stroke-dasharray', '1 4').style('stroke-linecap', 'round');
    if (serie.length) svg.append('path').attr('d', d3.line().x((p) => x(p.d)).y((p) => yS(p.plan)).curve(d3.curveMonotoneX)([{d: P.parse(c.hoy.fecha), plan: c.hoy.ctl}, ...serie])).style('fill', 'none').style('stroke', 'var(--accent)').style('stroke-width', 2.25).style('stroke-dasharray', '6 4');
    if (hist.length) {
      svg.append('path').attr('d', d3.area().x((p) => x(p.d)).y0(yS(0)).y1((p) => yS(p.ctl)).curve(d3.curveMonotoneX)(hist)).style('fill', 'var(--c-forma)').style('fill-opacity', 0.14);
      svg.append('path').attr('d', line(hist)).style('fill', 'none').style('stroke', 'var(--c-forma)').style('stroke-width', 2.5);
    }
    // Etiquetas escalonadas en dos alturas para que no se pisen.
    const corto = (n, max) => { const w = n.split(' '); let o = w[0]; for (const p of w.slice(1)) { if ((o + ' ' + p).length > max) break; o += ' ' + p; } return o; };
    // Cada etiqueta va en la fila de arriba (y = mg.t - 24) o en la de abajo (mg.t - 10), la
    // primera en la que no choque con otra; si no cabe en ninguna, solo se dibuja la raya.
    const ocupado = [[], []];
    const marca = (d, txt, fuerte) => {
      const px = x(d), anchor = px > W - 70 ? 'end' : px < mg.l + 40 ? 'start' : 'middle';
      const w = txt.length * (fuerte ? 7.5 : 6.5) + 6, x1 = anchor === 'end' ? px - w : anchor === 'start' ? px : px - w / 2, x2 = x1 + w;
      const fila = !txt ? 1 : fuerte ? 0 : [1, 0].find((f) => !ocupado[f].some(([a, b]) => x1 < b && x2 > a));
      const y = fila === 0 ? mg.t - 24 : mg.t - 10;
      svg.append('line').attr('x1', px).attr('x2', px).attr('y1', (fila == null ? mg.t - 10 : y) + 4).attr('y2', H - mg.b).style('stroke', fuerte ? 'var(--accent)' : 'var(--line)').style('stroke-width', fuerte ? 2 : 1);
      if (!txt || fila == null) return;
      ocupado[fila].push([x1, x2]);
      svg.append('text').attr('class', 'halo' + (fuerte ? ' lbl' : '')).attr('x', px).attr('y', y).attr('text-anchor', anchor).text(txt);
    };
    // La carrera A primero, para que su nombre nunca quede tapado.
    marca(xA, W < 560 ? c.A.nombre.split(' ')[0] : corto(c.A.nombre, 20), true);
    marca(P.parse(c.hoy.fecha), 'HOY', false);
    // En pantallas estrechas las carreras intermedias van sin nombre (están en el calendario de abajo).
    for (const h of c.hitos) if (P.parse(h.fecha) >= x0) marca(P.parse(h.fecha), W < 560 ? '' : corto(h.nombre, 14), false);
    const meses = d3.utcMonth.range(x0, xA).filter((d, i, a) => W >= 560 || i % 2 === (a.length % 2));
    svg.append('g').selectAll('text').data(meses).join('text').attr('x', (d) => x(d) + 2).attr('y', H - 6).text((d) => P.MES[d.getUTCMonth()]);
    svg.append('line').attr('class', 'guide').attr('y1', mg.t).attr('y2', H - mg.b).attr('opacity', 0);
    el.replaceChildren(svg.node());
    // Cuadro con los valores del día señalado.
    const t = P.nodo('div', 'pe-tip'); t.hidden = true; el.append(t);
    const porF = new Map([...hist.map((r) => [r.fecha, {hist: r.ctl, tsb: r.tsb}]), ...serie.map((r) => [r.fecha, {plan: r.plan, actual: r.actual, tsb: r.planTsb}])]);
    const mostrar = (px) => {
      const d = x.invert(Math.max(mg.l, Math.min(W - mg.r, px))), f = dash.hoyLocal(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const v = porF.get(f);
      if (!v) { t.hidden = true; return; }
      svg.select('.guide').attr('x1', px).attr('x2', px).attr('opacity', 1);
      t.replaceChildren(P.nodo('b', null, `${P.fFecha(P.parse(f))} · faltan ${P.difDias(f, c.A.fecha)} días`));
      const fila = (col, k, val) => { const s = P.nodo('span'); const i = P.nodo('i'); i.style.background = col; s.append(i, k, P.nodo('em', null, val)); t.append(s); };
      if (v.hist != null) fila('var(--c-forma)', 'Forma', P.fInt(v.hist));
      if (v.plan != null) fila('var(--accent)', 'Plan', P.fInt(v.plan));
      if (v.actual != null) fila('var(--muted)', 'Como ahora', P.fInt(v.actual));
      if (v.tsb != null) fila('var(--ref)', 'Frescura', signo(v.tsb));
      t.hidden = false;
      const w = t.offsetWidth; t.style.left = Math.max(0, Math.min(W - w, px - w / 2)) + 'px'; t.style.top = mg.t + 'px';
    };
    let px = null;
    svg.attr('tabindex', 0).classed('pe-interactivo', true)
      .on('pointermove pointerdown', (ev) => { px = d3.pointer(ev)[0]; mostrar(px); })
      .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') { t.hidden = true; svg.select('.guide').attr('opacity', 0); } })
      .on('keydown', (ev) => { if (ev.key === 'Escape') { t.hidden = true; } if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); px = Math.max(mg.l, Math.min(W - mg.r, (px ?? x(P.parse(c.hoy.fecha))) + (ev.key === 'ArrowRight' ? 1 : -1) * Math.max(6, W / 40))); mostrar(px); } })
      .on('blur', () => { t.hidden = true; svg.select('.guide').attr('opacity', 0); });
  });

  dash.draw('camino_eds', (tb) => {
    const c = cam();
    tb.replaceChildren();
    if (!c || c.sinA) return;
    if (!c.eds.length) { const tr = P.nodo('tr'), td = P.nodo('td', 'pe-s', 'No hay ediciones anteriores marcadas como carrera en Strava.'); td.colSpan = 5; tr.append(td); tb.append(tr); return; }
    for (const e of c.eds) {
      const tr = P.nodo('tr');
      tr.append(P.nodo('td', 'd', e.fecha.slice(0, 4)), P.nodo('td', 'n', e.dnf ? 'DNF' : e.general ? `${e.general}º` : '—'),
        P.nodo('td', 'n', e.tiempo_s ? fT(e.tiempo_s) : '—'), P.nodo('td', 'n', e.ctl != null ? P.fInt(e.ctl) : '—'), P.nodo('td', 'n', e.tsb != null ? signo(e.tsb) : '—'));
      P.filaActiva(tr, () => P.fichaCarrera(e));
      tb.append(tr);
    }
  });

  dash.draw('camino_hitos', (el) => {
    const c = cam();
    el.replaceChildren();
    if (!c) return;
    const p = c.sinA ? null : plan(), cp = p ? curvaPlan(c, p) : null;
    // Carreras intermedias: solo la forma (el plan es por semanas y la frescura de un día
    // concreto depende de dónde caiga la carrera dentro de la semana).
    const hitos = cp ? c.hitos.map((h) => { const q = cp.get(h.fecha); return q ? {...h, ctl: q.ctl, tsb: null} : h; }) : c.hitos;
    const llegada = p ? p.llegada : c.llegadaPlan;
    const lista = c.sinA ? (c.prox || []).map((p) => ({...p, dias: P.difDias(dash.hoyLocal(), p.fecha)})) : [...hitos, {...c.A, dias: c.dias, esA: true, ctl: llegada.ctl, tsb: llegada.tsb, ultima: c.eds[0]}, ...c.despues];
    // Opcionales (sin decidir): en su fecha, marcadas, sin forma de llegada porque el plan no las cuenta.
    const hoyF = dash.hoyLocal();
    for (const o of dash.data('opcionales').data || []) if (o.fecha >= hoyF) lista.push({...o, dias: P.difDias(hoyF, o.fecha), opcional: true});
    lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (!lista.length) return nada(el, 'Sin carreras en el calendario.');
    for (const h of lista) {
      const li = P.nodo('div', 'pe-hito' + (h.esA ? ' pe-hito-a' : '') + (h.opcional ? ' pe-hito-o' : ''));
      const top = P.nodo('p', 'pe-hito-t');
      top.append(P.nodo('span', 'pe-badge' + (h.prioridad === 'A' ? '' : ' pe-badge-b'), h.opcional ? 'Opcional' : h.prioridad), ' ', P.nodo('b', null, h.nombre));
      const sub = [`${fechaLarga(h.fecha)} · en ${h.dias} días`];
      if (h.ctl != null) sub.push(`llegarías con forma ${P.fInt(h.ctl)}${h.tsb != null ? ` y frescura ${signo(h.tsb)}` : ''}`);
      if (h.ultima) sub.push(`última vez: ${h.ultima.dnf ? 'DNF' : h.ultima.general ? `${h.ultima.general}º` : 'sin puesto'}${h.ultima.tiempo_s ? ` en ${fT(h.ultima.tiempo_s)}` : ''} (${h.ultima.fecha.slice(0, 4)})`);
      if (h.opcional) sub.push('sin decidir: no cambia el plan');
      if (h.nota) sub.push(h.nota);
      li.append(top, P.nodo('p', 'pe-s', sub.join(' · ')));
      if (h.ultima) { li.tabIndex = 0; li.classList.add('pe-fila'); li.addEventListener('click', () => P.fichaCarrera(h.ultima)); li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') P.fichaCarrera(h.ultima); }); }
      el.append(li);
    }
  });
}
