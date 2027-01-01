// Dibujos del panel: cada función rellena un elemento con data-draw.
// Todos los gráficos comparten el mismo lenguaje: rejilla fina, etiquetas de 12 px,
// colores por métrica/disciplina como variables CSS (claro/oscuro) y el mismo tooltip.

{
  const P = window.pe;
  const MES = P.MES;
  const dash1 = (el) => { el.textContent = '—'; };
  const rowOf = (m) => { const p = dash.data('progreso'); return p.status === 'ok' && p.data ? p.data.find((r) => r.metrica === m) : null; };
  const res = () => { const r = dash.data('resumen'); return r.status === 'ok' && r.data ? r.data[0] : null; };
  const animar = () => window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

  // ---------- Utilidades comunes ----------
  const nada = (el, msg) => { const d = document.createElement('div'); d.className = 'pe-empty'; d.textContent = msg; el.replaceChildren(d); };
  // En tablet y escritorio la caja del gráfico llena su tarjeta (--fill: 1): se usa su altura.
  const alto = (el, def) => getComputedStyle(el).getPropertyValue('--fill').trim() === '1' && el.clientHeight > 80 ? el.clientHeight : def;
  const svgDe = (W, H, label) => d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', label);
  const corto = (v) => Math.abs(v) >= 10000 ? P.fInt(v / 1000) + 'k' : P.fInt(v);
  const rejilla = (svg, yS, ticks, x1, x2, fmt) => {
    svg.append('g').attr('class', 'grid').selectAll('line').data(ticks).join('line').attr('x1', x1).attr('x2', x2).attr('y1', (d) => Math.round(yS(d)) + 0.5).attr('y2', (d) => Math.round(yS(d)) + 0.5);
    svg.append('g').selectAll('text').data(ticks).join('text').attr('x', x1 - 8).attr('y', (d) => yS(d) + 4).attr('text-anchor', 'end').text(fmt);
  };
  const ejeX = (svg, data, xf, y, fmt, anchor = 'middle') => svg.append('g').selectAll('text').data(data).join('text').attr('x', xf).attr('y', y).attr('text-anchor', anchor).text(fmt);
  const degradado = (svg, id, color, op = 0.34) => {
    const g = svg.append('defs').append('linearGradient').attr('id', id).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
    g.append('stop').attr('offset', '0%').style('stop-color', color).style('stop-opacity', op);
    g.append('stop').attr('offset', '100%').style('stop-color', color).style('stop-opacity', 0);
    return `url(#${id})`;
  };
  let uid = 0;
  const nuevoId = (p) => `${p}-${++uid}`;

  // Tooltip: título y filas [color, etiqueta, valor].
  const tipDe = (el) => { const t = document.createElement('div'); t.className = 'pe-tip'; t.hidden = true; t.setAttribute('aria-hidden', 'true'); el.append(t); return t; };
  const tipVer = (t, el, px, py, head, rows) => {
    t.replaceChildren();
    const h = document.createElement('b'); h.textContent = head; t.append(h);
    for (const [c, k, v] of rows) {
      const s = document.createElement('span');
      if (c) { const i = document.createElement('i'); i.style.background = c; s.append(i); }
      s.append(k);
      if (v != null) { const e = document.createElement('em'); e.textContent = v; s.append(e); }
      t.append(s);
    }
    t.hidden = false;
    const w = t.offsetWidth;
    t.style.left = Math.max(0, Math.min(el.clientWidth - w, px - w / 2)) + 'px';
    t.style.top = py + 'px';
  };
  // Ratón: el cuadro sigue al puntero. Táctil: se queda al levantar el dedo y se cierra
  // al tocar fuera. Teclado: el gráfico recibe el foco y se recorre con las flechas.
  const interactivo = (svg, t, f) => {
    const ocultar = () => { t.hidden = true; svg.select('.guide').attr('opacity', 0); };
    let px = null;
    svg.attr('tabindex', 0).classed('pe-interactivo', true)
      .on('pointermove pointerdown', (ev) => { const [x, y] = d3.pointer(ev); px = x; f(x, y); })
      .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') ocultar(); })
      .on('keydown', (ev) => {
        const W = Number(svg.attr('width')) || 300;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const paso = ev.key === 'ArrowRight' ? 1 : -1;
          px = Math.max(0, Math.min(W, (px ?? W / 2) + paso * Math.max(6, W / 40)));
          f(px, null, paso);
        } else if (ev.key === 'Escape') ocultar();
      })
      .on('blur', ocultar);
  };
  document.addEventListener('pointerdown', (ev) => {
    for (const t of document.querySelectorAll('.pe-tip')) if (!t.parentNode.contains(ev.target)) t.hidden = true;
    for (const g of document.querySelectorAll('.pe-fig .guide')) if (!g.closest('.pe-fig').contains(ev.target)) g.setAttribute('opacity', 0);
  }, {passive: true});

  // ---------- Ficha inferior (detalle al tocar) ----------
  const nodo = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const enlaceStrava = (id, txt = 'Ver en Strava') => { const a = nodo('a', 'pe-strava', txt); a.href = `https://www.strava.com/activities/${encodeURIComponent(id)}`; a.target = '_blank'; a.rel = 'noopener'; return a; };
  let foco = null;
  const ficha = ({titulo, sub, datos = [], bloques = [], enlaces = []}) => {
    const sh = document.getElementById('ficha'), c = document.getElementById('ficha-c');
    if (!sh || !c) return;
    c.replaceChildren();
    c.append(nodo('h2', 'pe-h2', titulo));
    c.querySelector('h2').id = 'ficha-t';
    if (sub) c.append(nodo('p', 'pe-sub', sub));
    if (datos.length) {
      const dl = nodo('dl', 'pe-ficha-datos');
      for (const [k, v, cls] of datos) { if (v == null || v === '') continue; const w = nodo('div', cls || ''); w.append(nodo('dt', null, k), nodo('dd', null, v)); dl.append(w); }
      c.append(dl);
    }
    for (const b of bloques) if (b) c.append(b);
    if (enlaces.length) { const p = nodo('p', 'pe-ficha-enlaces'); for (const e of enlaces) p.append(e); c.append(p); }
    foco = document.activeElement;
    sh.hidden = false;
    document.body.classList.add('pe-con-ficha');
    sh.querySelector('.pe-sheet-x').focus();
  };
  const cerrarFicha = () => {
    const sh = document.getElementById('ficha');
    if (!sh || sh.hidden) return;
    sh.hidden = true; document.body.classList.remove('pe-con-ficha');
    if (foco && foco.focus) foco.focus();
  };
  document.addEventListener('click', (ev) => { if (ev.target.closest('[data-cerrar]')) cerrarFicha(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cerrarFicha(); });
  // Filas de tabla que abren una ficha: con clic, toque o Intro.
  const filaActiva = (tr, abrir) => {
    tr.tabIndex = 0; tr.classList.add('pe-fila');
    tr.addEventListener('click', (ev) => { if (!ev.target.closest('a')) abrir(); });
    tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } });
  };
  Object.assign(P, {ficha, nodo, enlaceStrava, filaActiva});

  // Elegir una salida en un gráfico, como en Durabilidad: el dedo elige la salida más
  // cercana en horizontal (en todo el alto), una línea y anillos la marcan, y al soltar
  // sin arrastrar se abre su ficha. Llamar después de dibujar los puntos.
  //   xr(r): posición; marcas(r): [[y, color], ...]; campos(r): filas del aviso;
  //   abrir(r): abre la ficha (si no hay, solo se marca).
  const elegirSalida = (svg, el, t, rows, {xr, marcas, campos, abrir, mg, H}) => {
    const sel = svg.append('g').attr('pointer-events', 'none');
    let actual = null;
    interactivo(svg, t, (px) => {
      const r = rows.reduce((b, q) => (Math.abs(xr(q) - px) < Math.abs(xr(b) - px) ? q : b), rows[0]);
      actual = r;
      sel.selectAll('*').remove();
      sel.append('line').attr('x1', xr(r)).attr('x2', xr(r)).attr('y1', mg.t).attr('y2', H - mg.b).style('stroke', 'var(--muted)').style('stroke-dasharray', '2 3');
      for (const [yy, c] of marcas(r)) sel.append('circle').attr('cx', xr(r)).attr('cy', yy).attr('r', 9).style('fill', 'none').style('stroke', c).style('stroke-width', 2.5);
      tipVer(t, el, xr(r), mg.t, r.nombre, [...campos(r), ...(abrir ? [[null, 'Toca para ver la ficha', null]] : [])]);
    });
    if (abrir) svg.on('click.elegir', () => { if (actual) abrir(actual); });
  };
  // Ficha de una salida por su id (la de la tabla de actividades).
  const abrirSalida = (r) => { const a = (dash.data('todas').data || []).find((q) => q.id === r.id); if (a) P.fichaActividad(a); };
  // Lista de salidas bajo un gráfico, la más reciente arriba: 4 a la vista y el resto
  // plegado. der(r) da [[texto, clase, color], ...] para la derecha de cada fila.
  const listaSalidas = (el, filas, {der, abrir}) => {
    el.replaceChildren();
    if (!filas.length) { el.hidden = true; return; }
    el.hidden = false;
    const fila = (r) => {
      const li = P.nodo('li', 'pe-dur-fila');
      const izq = P.nodo('div');
      izq.append(P.nodo('b', null, r.nombre), P.nodo('span', 'pe-s', `${P.fFecha(P.parse(r.fecha))} · ${P.f1(r.horas)} h`));
      const d = P.nodo('div', 'pe-dur-pct');
      for (const [txt, cls, c] of der(r)) { const v = P.nodo('span', cls || '', txt); if (c) v.style.boxShadow = `inset 0 -2px 0 ${c}`; d.append(v); }
      li.append(izq, d);
      P.filaActiva(li, () => abrir(r));
      return li;
    };
    const ul = P.nodo('ul', 'pe-dur-lista');
    for (const r of filas.slice(0, 4)) ul.append(fila(r));
    el.append(ul);
    if (filas.length > 4) {
      const det = P.nodo('details', 'pe-dur-mas');
      det.append(P.nodo('summary', null, `Ver las ${P.fInt(filas.length)} salidas`));
      const ul2 = P.nodo('ul', 'pe-dur-lista');
      for (const r of filas.slice(4)) ul2.append(fila(r));
      det.append(ul2);
      el.append(det);
    }
  };

  // Arco SVG para medidores (ángulos en radianes; 0 = arriba, sentido horario).
  const pt = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r];
  const tweenArc = (el, path, arc, a0, a1) => {
    const primera = !el.dataset.animado; el.dataset.animado = '1';
    if (!primera || !animar()) { path.attr('d', arc({startAngle: a0, endAngle: a1})); return; }
    path.attr('d', arc({startAngle: a0, endAngle: a0})).transition().duration(1100).ease(d3.easeCubicOut)
      .attrTween('d', () => { const i = d3.interpolate(a0, a1); return (k) => arc({startAngle: a0, endAngle: i(k)}); });
  };

  // ---------- Resumen ----------
  dash.draw('t_km', (el) => { const r = res(); r ? el.textContent = P.fInt(r.km) : dash1(el); });
  dash.draw('t_des', (el) => { const r = res(); r ? el.textContent = P.fInt(r.desnivel_m) : dash1(el); });
  dash.draw('t_anio', (el) => { el.textContent = String(P.year()); });
  dash.draw('t_pct', (el) => { const r = rowOf('km'); r ? el.textContent = P.fInt(r.pct) : dash1(el); });
  dash.draw('t_proy', (el) => { const r = rowOf('km'); r && r.proyeccion != null ? el.textContent = P.fInt(r.proyeccion) : dash1(el); });

  // Medidor grande del objetivo de distancia, como el velocímetro de un ciclocomputador.
  dash.draw('anillo', (el) => {
    const r = rowOf('km');
    if (!r) return nada(el, 'Sin datos de esta temporada.');
    const W = 300, H = 262, cx = 150, cy = 146, R = 116, th = 18;
    const a0 = -0.75 * Math.PI, a1 = 0.75 * Math.PI, ang = (p) => a0 + (a1 - a0) * Math.max(0, Math.min(1, p));
    const enCurso = P.year() >= new Date().getFullYear();
    const svg = svgDe(W, H, `Distancia: ${P.fInt(r.actual)} de ${P.fInt(r.meta)} km, el ${r.pct} % del objetivo`).attr('width', null).attr('height', null);
    const g = svg.append('g').attr('transform', `translate(${cx},${cy})`);
    const arc = d3.arc().innerRadius(R - th).outerRadius(R).cornerRadius(th / 2);
    g.append('path').attr('d', arc({startAngle: a0, endAngle: a1})).style('fill', 'var(--grid)');
    for (let i = 0; i <= 40; i++) {
      const a = ang(i / 40), big = i % 10 === 0, [x1, y1] = pt(a, R + 6), [x2, y2] = pt(a, R + (big ? 15 : 10));
      g.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).style('stroke', big ? 'var(--muted)' : 'var(--line)').style('stroke-width', big ? 2 : 1.25).style('stroke-linecap', 'round');
    }
    const pp = r.meta > 0 && r.proyeccion != null ? r.proyeccion / r.meta : 0, pa = r.meta > 0 ? r.actual / r.meta : 0;
    if (enCurso && pp > pa) g.append('path').attr('d', arc({startAngle: ang(pa) - 0.05, endAngle: ang(pp)})).style('fill', 'var(--accent)').style('fill-opacity', 0.22);
    const val = g.append('path').style('fill', 'var(--accent)');
    tweenArc(el, val, arc, a0, ang(pa));
    if (enCurso) {
      const ae = ang(r.esperado_pct / 100), [ex1, ey1] = pt(ae, R - th - 5), [ex2, ey2] = pt(ae, R + 5), [lx, ly] = pt(ae, R + 28);
      g.append('line').attr('x1', ex1).attr('y1', ey1).attr('x2', ex2).attr('y2', ey2).style('stroke', 'var(--fg)').style('stroke-width', 3).style('stroke-linecap', 'round');
      g.append('text').attr('x', lx).attr('y', ly + 4).attr('text-anchor', 'middle').text('HOY').style('font', `700 ${Math.max(12, 12 * Math.max(1, W / Math.max(1, el.clientWidth || W)))}px var(--font-display)`).style('letter-spacing', '.1em').style('fill', 'var(--fg)');
    }
    const t = (y, s, font, fill = 'var(--fg)') => g.append('text').attr('y', y).attr('text-anchor', 'middle').text(s).style('font', font).style('fill', fill).style('font-variant-numeric', 'tabular-nums');
    // Las etiquetas pequeñas crecen si el medidor se dibuja pequeño (nunca por debajo de 12 px reales).
    const k = Math.max(1, W / Math.max(1, el.clientWidth || W)), px = (n) => `${Math.max(n, 12 * k)}px`;
    const pctTxt = g.append('text').attr('y', 12).attr('text-anchor', 'middle').style('font', '700 78px var(--font-display)').style('fill', 'var(--fg)').style('letter-spacing', '-.01em');
    pctTxt.append('tspan').text(P.fInt(r.pct));
    pctTxt.append('tspan').text('%').style('font-size', '34px').style('fill', 'var(--accent)').attr('dx', 3);
    if (k < 1.25) t(-50, 'OBJETIVO DE DISTANCIA', '600 12px var(--font-display)', 'var(--muted)').style('letter-spacing', '.14em');
    t(44, `${P.fInt(r.actual)} km`, `600 ${px(24)} var(--font-display)`);
    t(44 + 6 + Math.max(16, 14 * k), `de ${P.fInt(r.meta)} km`, `500 ${px(13)} var(--font-text)`, 'var(--muted)');
    t(R * 0.72 + 30, enCurso ? (r.proyeccion != null ? `PROYECCIÓN ${P.fInt(r.proyeccion)} KM` : 'PROYECCIÓN EN 3 SEMANAS') : (r.actual >= r.meta ? 'OBJETIVO CUMPLIDO' : 'TEMPORADA CERRADA'), `700 ${px(14)} var(--font-display)`, enCurso ? 'var(--accent-text)' : 'var(--muted)').style('letter-spacing', '.1em');
    el.replaceChildren(svg.node());
  });

  // Tarjeta de objetivo: anillo pequeño + cifras.
  dash.draw('kpi', (el) => {
    const m = el.dataset.metric, r = rowOf(m), u = P.UNIT[m], c = P.MC[m];
    el.replaceChildren();
    const k = document.createElement('p'); k.className = 'pe-k'; k.textContent = el.dataset.name; el.append(k);
    if (!r) { const v = document.createElement('p'); v.className = 'pe-v'; v.textContent = '—'; el.append(v); return; }
    const enCurso = P.year() >= new Date().getFullYear();
    // Anillo
    const S = 54, R = 22, sw = 6;
    const svg = d3.create('svg').attr('class', 'pe-ring').attr('viewBox', `0 0 ${S} ${S}`).attr('aria-hidden', 'true');
    const g = svg.append('g').attr('transform', `translate(${S / 2},${S / 2})`);
    const arc = d3.arc().innerRadius(R - sw / 2).outerRadius(R + sw / 2).cornerRadius(sw / 2);
    g.append('circle').attr('r', R).style('fill', 'none').style('stroke', 'var(--grid)').style('stroke-width', sw);
    const p = g.append('path').style('fill', c);
    tweenArc(el, p, arc, 0, 2 * Math.PI * Math.min(1, r.pct / 100));
    if (enCurso) { const a = 2 * Math.PI * Math.min(1, r.esperado_pct / 100), [x1, y1] = pt(a, R - sw), [x2, y2] = pt(a, R + sw); g.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).style('stroke', 'var(--fg)').style('stroke-width', 2).style('stroke-linecap', 'round'); }
    g.append('text').attr('y', 5).attr('text-anchor', 'middle').text(P.fInt(r.pct) + '%');
    el.append(svg.node());

    const v = document.createElement('p'); v.className = 'pe-v';
    const num = document.createElement('span'); num.textContent = P.fInt(r.actual);
    num.dataset.source = 'progreso'; num.dataset.where = 'metrica=' + m; num.dataset.field = 'actual';
    v.append(num);
    if (u) { const s = document.createElement('small'); s.textContent = u; v.append(s); }
    el.append(v);
    const s1 = document.createElement('p'); s1.className = 'pe-s';
    const b1 = document.createElement('b'); b1.textContent = P.fInt(r.pct) + ' %'; b1.dataset.source = 'progreso'; b1.dataset.where = 'metrica=' + m; b1.dataset.field = 'pct';
    const b2 = document.createElement('b'); b2.textContent = P.fInt(r.meta) + (u ? ' ' + u : '');
    s1.append(b1, ' de ', b2);
    el.append(s1);
    if (enCurso) {
      const diff = r.pct - r.esperado_pct, ahead = diff >= 0;
      const s2 = document.createElement('p'); s2.className = 'pe-s ' + (ahead ? 'pe-ok' : 'pe-warn');
      s2.textContent = (ahead ? '▲ +' : '▼ −') + Math.abs(diff) + ' pts vs. calendario';
      el.append(s2);
    }
    const s3 = document.createElement('p'); s3.className = 'pe-s';
    const b3 = document.createElement('b'); b3.textContent = P.fInt(r.proyeccion) + (u ? ' ' + u : '');
    b3.dataset.source = 'progreso'; b3.dataset.where = 'metrica=' + m; b3.dataset.field = 'proyeccion';
    if (enCurso && r.proyeccion != null) s3.append('Proyección ', b3);
    if (r.por_semana > 0 && r.actual < r.meta && enCurso) {
      const b4 = document.createElement('b'); b4.textContent = P.fInt(r.por_semana) + (u ? ' ' + u : '') + '/sem';
      b4.dataset.source = 'progreso'; b4.dataset.where = 'metrica=' + m; b4.dataset.field = 'por_semana';
      s3.append(' · faltan ', b4);
    } else if (r.actual >= r.meta) s3.append(enCurso ? ' · ' : '', 'Objetivo cumplido');
    if (s3.childNodes.length) el.append(s3);
    const C = dash.data('comparativa');
    const cm = C.status === 'ok' && C.data ? C.data.find((x) => x.metrica === m) : null;
    if (cm && cm.dif_pct !== null) {
      const s4 = document.createElement('p'); s4.className = 'pe-cmp ' + (cm.dif_pct >= 0 ? 'pe-ok' : 'pe-bad');
      s4.textContent = `${cm.dif_pct >= 0 ? '+' : '−'}${Math.abs(cm.dif_pct)} % vs ${cm.anio_anterior}${enCurso ? ' a esta fecha' : ''} (${P.fInt(cm.anterior)}${u ? ' ' + u : ''})`;
      el.append(s4);
    }
  });

  // ---------- Acumulado ----------
  dash.draw('acum', (el) => {
    const A = dash.data('actividades'), m = P.metric, r = rowOf(m), c = P.MC[m];
    if (A.status !== 'ok' || !r) return nada(el, A.status === 'error' ? 'No se han podido cargar las actividades.' : 'Sin actividades esta temporada.');
    const y = P.year(), x0 = new Date(Date.UTC(y, 0, 1)), x1 = new Date(Date.UTC(y + 1, 0, 1));
    const rows = A.data.map((a) => ({d: P.parse(a.fecha), v: +a[m] || 0})).filter((a) => a.d >= x0 && a.d < x1).sort((a, b) => a.d - b.d);
    let cum = 0; const pts = [{d: x0, v: 0}];
    for (const a of rows) { cum += a.v; pts.push({d: a.d, v: cum}); }
    const now = new Date(), xe = now < x1 ? now : x1;
    pts.push({d: xe, v: cum});
    const W = el.clientWidth, H = alto(el, Math.max(260, Math.min(340, W * 0.62))), mg = {t: 24, r: 14, b: 26, l: 44};
    const top = Math.max(r.meta, now < x1 ? (r.proyeccion || 0) : 0, cum) * 1.04;
    const x = d3.scaleUtc([x0, x1], [mg.l, W - mg.r]), yS = d3.scaleLinear([0, top], [H - mg.b, mg.t]).nice();
    const u = P.UNIT[m];
    const svg = svgDe(W, H, `Acumulado de ${m} en ${y} frente al objetivo de ${r.meta}`);
    rejilla(svg, yS, yS.ticks(H < 260 ? 3 : 5), mg.l, W - mg.r, corto);
    ejeX(svg, d3.utcMonth.range(x0, x1).filter((d, i) => W >= 560 || i % 2 === 0), (d) => x(d) + 2, H - 6, (d) => MES[d.getUTCMonth()], 'start');
    const area = d3.area().x((d) => x(d.d)).y0(yS(0)).y1((d) => yS(d.v)).curve(d3.curveStepAfter);
    svg.append('path').attr('d', area(pts)).style('fill', degradado(svg, nuevoId('ga'), c, 0.32));
    svg.append('line').attr('x1', x(x0)).attr('y1', yS(0)).attr('x2', x(x1)).attr('y2', yS(r.meta)).style('stroke', 'var(--ref)').style('stroke-dasharray', '6 5').style('stroke-width', 1.5);
    if (now < x1 && r.proyeccion != null) svg.append('line').attr('x1', x(xe)).attr('y1', yS(cum)).attr('x2', x(x1)).attr('y2', yS(r.proyeccion)).style('stroke', c).style('stroke-dasharray', '1 5').style('stroke-linecap', 'round').style('stroke-width', 2.5);
    svg.append('path').attr('d', d3.line().x((d) => x(d.d)).y((d) => yS(d.v)).curve(d3.curveStepAfter)(pts)).style('fill', 'none').style('stroke', c).style('stroke-width', 2.5).style('stroke-linejoin', 'round');
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(0) + 0.5).attr('y2', yS(0) + 0.5).attr('class', 'base');
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', Math.round(yS(r.meta)) + 0.5).attr('y2', Math.round(yS(r.meta)) + 0.5).style('stroke', 'var(--ref)').style('stroke-opacity', 0.6);
    svg.append('text').attr('class', 'lbl halo').attr('x', mg.l + 6).attr('y', yS(r.meta) - 8).text(`Objetivo ${P.fInt(r.meta)} ${u}`);
    svg.append('circle').attr('cx', x(xe)).attr('cy', yS(cum)).attr('r', 9).style('fill', c).style('fill-opacity', 0.2);
    svg.append('circle').attr('cx', x(xe)).attr('cy', yS(cum)).attr('r', 4.5).style('fill', c).style('stroke', 'var(--panel)').style('stroke-width', 2);
    const lx = x(xe), anchor = lx > W - 150 ? 'end' : 'start';
    svg.append('text').attr('class', 'lbl halo').attr('x', lx + (anchor === 'end' ? -12 : 12)).attr('y', anchor === 'end' ? yS(cum) - 12 : yS(cum) + 5).attr('text-anchor', anchor).style('fill', c).text(`${P.fInt(cum)} ${u}`);
    svg.append('line').attr('class', 'guide').attr('y1', mg.t).attr('y2', H - mg.b).attr('opacity', 0);
    el.replaceChildren(svg.node());
    const t = tipDe(el), bis = d3.bisector((d) => d.d).right;
    interactivo(svg, t, (px) => {
      const d = x.invert(Math.max(mg.l, Math.min(W - mg.r, px)));
      const p = pts[Math.max(0, bis(pts, d) - 1)];
      if (!p) return;
      svg.select('.guide').attr('x1', x(d)).attr('x2', x(d)).attr('opacity', 1);
      const esperado = r.meta * Math.max(0, Math.min(1, (d - x0) / (x1 - x0)));
      tipVer(t, el, px, mg.t, P.fFecha(d), [[c, 'Acumulado', `${P.fInt(d > xe ? cum : p.v)} ${u}`], ['var(--ref)', 'Ritmo objetivo', `${P.fInt(esperado)} ${u}`]]);
    });
  });

  // ---------- Horas por semana ----------
  const deportes = (data) => P.ORDER.filter((s) => data.some((a) => a.deporte === s)).concat([...new Set(data.map((a) => a.deporte))].filter((s) => !P.ORDER.includes(s)));

  dash.draw('semanas', (el) => {
    const A = dash.data('actividades');
    if (A.status !== 'ok') return nada(el, 'No se han podido cargar las actividades.');
    if (!A.data.length) return nada(el, 'Sin actividades esta temporada.');
    const y = P.year(), x0 = d3.utcMonday.floor(new Date(Date.UTC(y, 0, 1))), x1 = new Date(Date.UTC(y + 1, 0, 1));
    const weeks = d3.utcMonday.range(x0, x1);
    const sports = deportes(A.data);
    const by = new Map(weeks.map((w) => [+w, Object.fromEntries(sports.map((s) => [s, 0]))]));
    for (const a of A.data) { const w = +d3.utcMonday.floor(P.parse(a.fecha)); if (by.has(w)) by.get(w)[a.deporte] += +a.horas || 0; }
    const data = weeks.map((w) => ({w, ...by.get(+w)}));
    const stack = d3.stack().keys(sports)(data);
    const W = el.clientWidth, H = alto(el, 220), mg = {t: 12, r: 4, b: 24, l: 38};
    const x = d3.scaleBand(weeks.map((w) => +w), [mg.l, W - mg.r]).padding(0.22);
    const yMax = d3.max(data, (d) => d3.sum(sports, (s) => d[s])) || 1;
    const yS = d3.scaleLinear([0, yMax], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Horas de entrenamiento por semana, apiladas por disciplina');
    rejilla(svg, yS, yS.ticks(H < 200 ? 3 : 4), mg.l, W - mg.r, (d) => d + ' h');
    svg.append('g').selectAll('g').data(stack).join('g').style('fill', (s) => P.colOf(s.key)).selectAll('rect').data((s) => s).join('rect')
      .attr('x', (d) => x(+d.data.w)).attr('width', x.bandwidth()).attr('y', (d) => yS(d[1])).attr('height', (d) => Math.max(0, yS(d[0]) - yS(d[1])));
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(0) + 0.5).attr('y2', yS(0) + 0.5).attr('class', 'base');
    const months = d3.utcMonth.range(new Date(Date.UTC(y, 0, 1)), x1).filter((d, i) => W >= 560 || i % 2 === 0);
    ejeX(svg, months, (d) => (x(+d3.utcMonday.ceil(d)) ?? 0), H - 6, (d) => MES[d.getUTCMonth()], 'start');
    el.replaceChildren(svg.node());
    const t = tipDe(el);
    interactivo(svg, t, (px) => {
      const d = data[Math.floor((px - mg.l) / x.step())];
      if (!d) { t.hidden = true; return; }
      const rows = sports.filter((s) => d[s] > 0).map((s) => [P.colOf(s), P.dep(s), P.f1(d[s]) + ' h']);
      rows.unshift([null, 'Total', P.f1(d3.sum(sports, (s) => d[s])) + ' h']);
      tipVer(t, el, px, mg.t, `Semana del ${P.fFecha(d.w)}`, rows);
    });
  });

  dash.draw('leyenda', (el) => {
    const A = dash.data('actividades');
    el.replaceChildren();
    if (A.status !== 'ok') return;
    for (const s of deportes(A.data)) { const e = document.createElement('span'); e.style.setProperty('--sw', P.colOf(s)); e.textContent = P.dep(s); el.append(e); }
    if (!el.children.length) el.append(P.nodo('span', 'pe-s', `Aún no hay salidas en ${P.year()}.`));
  });

  const filaVacia = (tb, cols, msg) => { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = cols; td.className = 'pe-s'; td.style.padding = '18px 0'; td.textContent = msg; tr.append(td); tb.append(tr); };

  dash.draw('por_deporte', (tb) => {
    const D = dash.data('por_deporte');
    tb.replaceChildren();
    if (D.status !== 'ok' || !D.data) return;
    if (!D.data.length) return filaVacia(tb, 5, 'Sin actividades esta temporada.');
    for (const r of D.data) {
      const tr = document.createElement('tr');
      const td0 = document.createElement('td'); const sw = document.createElement('span');
      sw.className = 'pe-dot'; sw.style.background = P.colOf(r.tipo);
      td0.append(sw, r.deporte); tr.append(td0);
      for (const k of ['actividades', 'km', 'desnivel_m', 'horas']) { const td = document.createElement('td'); td.className = 'n'; td.textContent = P.fInt(r[k]); tr.append(td); }
      tr.dataset.key = r.deporte;
      tb.append(tr);
    }
  });

  const stat = (k, valor, unidad, sub, cls) => {
    const c = document.createElement('div'); c.className = 'pe-stat';
    const a = document.createElement('p'); a.className = 'pe-k'; a.textContent = k;
    const v = document.createElement('p'); v.className = 'pe-v';
    const n = document.createElement('span'); n.textContent = valor; v.append(n);
    if (unidad) { const sm = document.createElement('small'); sm.textContent = unidad; v.append(sm); }
    const s = document.createElement('p'); s.className = 'pe-s' + (cls ? ' ' + cls : ''); s.textContent = sub;
    c.append(a, v, s); return c;
  };

  dash.draw('mejores', (el) => {
    const B = dash.data('mejores');
    el.replaceChildren();
    if (B.status !== 'ok' || !B.data) { el.textContent = '—'; return; }
    if (!B.data.length) return nada(el, 'Aún no hay salidas en bici esta temporada.');
    const items = [['larga', 'Salida más larga', 'km', P.f1], ['desnivel', 'Más desnivel', 'm', P.fInt], ['np', 'Mayor potencia normalizada', 'W', P.fInt], ['rapida', 'Más rápida (+50 km)', 'km/h', P.f1], ['esfuerzo', 'Mayor esfuerzo relativo', '', P.fInt]];
    for (const [t, name, u, fmt] of items) {
      const best = B.data.find((r) => r.tipo === t);
      el.append(best ? stat(name, fmt(best.valor), u, `${best.nombre} · ${P.dep(best.deporte)} · ${P.fFecha(P.parse(best.fecha))}`) : stat(name, '—', '', 'Sin datos'));
    }
  });

  // ---------- Calendario ----------
  dash.draw('cal', (el) => {
    const A = dash.data('actividades');
    if (A.status !== 'ok') return nada(el, 'No se han podido cargar las actividades.');
    const y = P.year(), d0 = new Date(Date.UTC(y, 0, 1)), d1 = new Date(Date.UTC(y + 1, 0, 1));
    const days = d3.utcDay.range(d0, d1), w0 = d3.utcMonday.floor(d0);
    const h = new Map(), acts = new Map();
    for (const a of A.data) { const k = +d3.utcDay.floor(P.parse(a.fecha)); h.set(k, (h.get(k) || 0) + (+a.horas || 0)); (acts.get(k) || acts.set(k, []).get(k)).push(a); }
    const today = new Date(), dw = (d) => (d.getUTCDay() + 6) % 7;
    const op = (d) => { const v = h.get(+d); return v ? Math.min(1, 0.32 + v / 4.5) : (d > today ? 0.4 : 1); };
    const col = (d) => (h.get(+d) ? 'var(--accent)' : 'var(--grid)');
    const titulo = (d) => `${P.fFecha(d)}: ${h.get(+d) ? P.f1(h.get(+d)) + ' h' : (d > today ? 'por llegar' : 'descanso')}`;
    const W = el.clientWidth;
    let svg;
    if (W < 620) {
      // Móvil: 12 meses en rejilla de 3 columnas, cada uno con su semana de lunes a domingo.
      const cols = W < 300 ? 3 : 4, gapX = 12, mw = (W - gapX * (cols - 1)) / cols, cs = Math.floor(mw / 7), mh = 20 + 6 * cs + 14;
      const H = Math.ceil(12 / cols) * mh;
      svg = svgDe(W, H, `Calendario de días entrenados en ${y}`);
      d3.utcMonth.range(d0, d1).forEach((mm, i) => {
        const g = svg.append('g').attr('transform', `translate(${(i % cols) * (mw + gapX)},${Math.floor(i / cols) * mh})`);
        const n = h.size ? d3.sum(d3.utcDay.range(mm, d3.utcMonth.offset(mm, 1)), (d) => h.get(+d) ? 1 : 0) : 0;
        g.append('text').attr('x', 0).attr('y', 12).text(MES[mm.getUTCMonth()].toUpperCase()).style('font', '700 14px var(--font-display)').style('letter-spacing', '.1em').style('fill', 'var(--fg)');
        g.append('text').attr('x', cs * 7 - 2).attr('y', 12).attr('text-anchor', 'end').text(n ? n + ' d' : '');
        const off = dw(mm);
        g.selectAll('rect').data(d3.utcDay.range(mm, d3.utcMonth.offset(mm, 1))).join('rect')
          .attr('x', (d) => dw(d) * cs).attr('y', (d) => 20 + Math.floor((d.getUTCDate() - 1 + off) / 7) * cs).attr('width', cs - 1.5).attr('height', cs - 1.5).attr('rx', 2)
          .style('fill', col).style('fill-opacity', op);
      });
    } else {
      const L = 22, cs = Math.max(8, Math.min(28, Math.floor((W - L) / 54))), gap = cs > 10 ? 3 : 2, H = 7 * cs + 24;
      const wk = (d) => Math.round((d3.utcMonday.floor(d) - w0) / (7 * 864e5));
      svg = svgDe(W, H, `Calendario de días entrenados en ${y}`);
      svg.append('g').selectAll('text').data(['L', 'X', 'V']).join('text').attr('x', 0).attr('y', (d, i) => 20 + (i * 2) * cs + cs * 0.7).text((d) => d);
      svg.append('g').selectAll('rect').data(days).join('rect')
        .attr('x', (d) => L + wk(d) * cs).attr('y', (d) => 20 + dw(d) * cs).attr('width', cs - gap).attr('height', cs - gap).attr('rx', Math.min(4, cs / 4))
        .style('fill', col).style('fill-opacity', op);
      ejeX(svg, d3.utcMonth.range(d0, d1), (d) => L + wk(d) * cs, 12, (d) => MES[d.getUTCMonth()], 'start');
    }
    el.replaceChildren(svg.node());
    const t = tipDe(el);
    const verDia = (ev) => {
      const d = ev.target.__data__;
      if (!(d instanceof Date)) { t.hidden = true; return; }
      const r = ev.target.getBoundingClientRect(), b = el.getBoundingClientRect();
      const lista = (acts.get(+d) || []).map((a) => [P.colOf(a.deporte), a.nombre, `${P.f1(a.horas)} h`]);
      tipVer(t, el, r.left - b.left + r.width / 2, r.top - b.top, titulo(d), lista.length ? lista : [[null, d > today ? 'Por llegar' : 'Descanso', null]]);
    };
    svg.on('pointerdown pointermove', verDia).on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') t.hidden = true; });
  });

  // ---------- Tablas y listas ----------
  const fDur = (d) => d < 60 ? d + ' s' : d < 3600 ? (d / 60) + ' min' : P.LOC.format(',.1~f')(d / 3600) + ' h';
  const fT = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };

  dash.draw('recientes', (tb) => {
    const A = dash.data('actividades');
    tb.replaceChildren();
    if (A.status !== 'ok') return;
    if (!A.data.length) return filaVacia(tb, 9, 'Sin actividades esta temporada.');
    const T = dash.data('tss').data;
    const rows = [...A.data].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 12);
    for (const r of rows) {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      const ts = T?.porId?.get(r.id) || {};
      const cells = [[P.fDia(P.parse(r.fecha)), 'd'], [r.nombre, 'nm'], [P.dep(r.deporte), 'hm'], [P.f1(r.km), 'n'], [P.fInt(r.desnivel_m), 'n'], [P.f2(r.horas), 'n hm'], [r.np == null ? '' : P.fInt(r.np), 'n hm'], [ts.if == null ? '' : P.f2(ts.if), 'n hm'], [ts.tss == null ? '' : P.fInt(ts.tss), 'n']];
      for (const [t, c] of cells) {
        const td = document.createElement('td'); if (c) td.className = c;
        if (c === 'nm') { const d = document.createElement('span'); d.className = 'pe-dot'; d.style.background = P.colOf(r.deporte); td.append(d); td.title = `${t} · ${P.dep(r.deporte)}`; }
        td.append(t); tr.append(td);
      }
      P.filaActiva(tr, () => P.fichaActividad(r));
      tb.append(tr);
    }
  });

  // Ficha de una actividad: métricas de potencia, carga y enlace a Strava.
  P.fichaActividad = (r) => {
    const ts = dash.data('tss').data?.porId?.get(r.id) || {};
    const det = (dash.data('detalles').data || []).find((d) => d.id === r.id);
    const kg = Number(dash.data('perfil').data?.[0]?.peso_kg) || null;
    const datos = [['Distancia', `${P.f1(r.km)} km`], ['Desnivel', `${P.fInt(r.desnivel_m)} m`], ['Tiempo en movimiento', fT(r.horas * 3600)],
      ['Velocidad media', r.vel_kmh ? `${P.f1(r.vel_kmh)} km/h` : null], ['Potencia normalizada (NP)', r.np ? `${r.np} W${kg ? ` · ${P.f2(r.np / kg)} W/kg` : ''}` : null],
      ['Potencia media', r.w ? `${r.w} W` : null], ['Intensidad (IF)', ts.if != null ? P.f2(ts.if) : null],
      ['Variabilidad (VI)', r.np && r.w ? P.f2(r.np / r.w) : null], ['Carga (TSS)', ts.tss != null ? `${ts.tss}${ts.fuente === 'potencia' ? '' : ts.fuente === 'pulso' ? ' (por pulso)' : ' (estimada)'}` : null],
      ['Pulso medio', r.fc ? `${r.fc} ppm` : null], ['Esfuerzo relativo', r.esfuerzo != null ? P.fInt(r.esfuerzo) : null],
      ['Desacoplamiento Pw:HR', det?.dec != null ? `${P.f1(det.dec)} %` : null]];
    const bloques = [];
    if (det?.curva) {
      const p = P.nodo('p', 'pe-s', 'Mejores potencias: ' + [5, 60, 300, 1200, 3600].filter((d) => det.curva[d]).map((d) => `${fDur(d)} ${det.curva[d]} W`).join(' · '));
      bloques.push(p);
    }
    P.ficha({titulo: r.nombre, sub: `${P.dep(r.deporte)} · ${P.fFecha(P.parse(r.fecha))} ${r.fecha.slice(0, 4)} · ${r.fecha.slice(11, 16)}`, datos, bloques, enlaces: [P.enlaceStrava(r.id)]});
  };

  const lista = (el, items) => {
    const max = d3.max(items, (g) => g.km) || 1;
    for (const g of items) {
      const li = document.createElement('div'); li.className = 'pe-li';
      const n = document.createElement('span'); n.textContent = g.nombre;
      if (g.extra) { const s = document.createElement('small'); s.textContent = g.extra; n.append(' ', s); }
      const v = document.createElement('b'); v.textContent = P.fInt(g.km) + ' km';
      if (g.id && g.src) { v.dataset.source = g.src; v.dataset.field = 'km'; v.dataset.where = 'id=' + g.id; }
      const bar = document.createElement('div'); bar.className = 'pe-bar'; bar.style.setProperty('--pe-c', g.color);
      const i = document.createElement('i'); i.style.width = Math.max(1, g.km / max * 100) + '%'; bar.append(i);
      li.append(n, v, bar); el.append(li);
    }
  };

  dash.draw('material', (el) => {
    const G = dash.data('material');
    el.replaceChildren();
    if (G.status !== 'ok') return nada(el, 'Sin datos de material.');
    const act = G.data.filter((g) => !g.retirado).sort((a, b) => b.km - a.km);
    if (!act.length) return nada(el, 'No hay material activo en Strava.');
    lista(el, act.map((g) => ({nombre: g.nombre, extra: g.tipo.toLowerCase(), km: g.km, id: g.id, src: 'material', color: g.tipo === 'Bici' ? 'var(--accent)' : 'var(--cat-5)'})));
  });

  dash.draw('bicis', (el) => {
    const B = dash.data('bicis');
    el.replaceChildren();
    if (B.status !== 'ok' || !B.data || !B.data.length) return nada(el, 'Sin salidas en bici esta temporada.');
    lista(el, B.data.map((g) => ({nombre: g.nombre, extra: `· ${g.salidas} salidas`, km: g.km, color: 'var(--accent)'})));
  });

  // ---------- Constancia ----------
  dash.draw('racha', (el) => { const R = dash.data('racha'); R.status === 'ok' && R.data[0] ? el.textContent = P.fInt(R.data[0].semanas) : el.textContent = '—'; });
  dash.draw('racha_ini', (el) => { const R = dash.data('racha'); R.status === 'ok' && R.data[0] ? el.textContent = `${P.fFecha(P.parse(R.data[0].desde + 'T00:00:00'))} de ${R.data[0].desde.slice(0, 4)}` : el.textContent = '—'; });
  dash.draw('racha_n', (el) => { const R = dash.data('racha'); R.status === 'ok' && R.data[0] ? el.textContent = P.fInt(R.data[0].actividades) : el.textContent = '—'; });
  dash.draw('km28', (el) => { const r = res(); r ? el.textContent = P.fInt(r.km_28d) : el.textContent = '—'; });
  dash.draw('km28cmp', (el) => {
    const r = res(); el.replaceChildren();
    if (!r) { el.textContent = '—'; return; }
    const d = r.km_28d - r.km_28d_prev;
    const s = document.createElement('span'); s.className = d >= 0 ? 'pe-ok' : 'pe-bad';
    s.textContent = (d >= 0 ? '▲ +' : '▼ −') + P.fInt(Math.abs(d)) + ' km';
    const b = document.createElement('b'); b.textContent = P.fInt(r.km_28d_prev) + ' km'; b.dataset.source = 'resumen'; b.dataset.field = 'km_28d_prev'; b.dataset.row = '0';
    el.append(s, ' frente a las 4 anteriores (', b, ')');
  });
  dash.draw('ftp', (el) => { const f = dash.data('ftp_anio').data; el.textContent = f ? P.fInt(f) : '—'; });
  dash.draw('wkg', (el) => { const w = dash.data('wkg'); w.status === 'ok' && w.data != null ? el.textContent = P.f2(w.data) : el.textContent = '—'; });

  // ---------- Historial ----------
  dash.draw('historial', (el) => {
    const D = dash.data('por_anio'), m = P.metrics.historial, u = P.UNIT[m], c = P.MC[m];
    if (D.status !== 'ok' || !D.data || !D.data.length) return nada(el, 'Sin historial todavía.');
    const rows = D.data, W = el.clientWidth, H = alto(el, 230), mg = {t: 24, r: 4, b: 24, l: 4};
    const x = d3.scaleBand(rows.map((r) => r.anio), [mg.l, W - mg.r]).padding(0.28);
    const yS = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r[m], r[m + '_proy'] || 0)) || 1], [H - mg.b, mg.t]);
    const sel = P.year();
    const svg = svgDe(W, H, 'Total de cada temporada');
    svg.append('g').selectAll('rect').data(rows.filter((r) => r[m + '_proy'])).join('rect')
      .attr('x', (r) => x(r.anio) + 0.75).attr('width', x.bandwidth() - 1.5).attr('y', (r) => yS(r[m + '_proy'])).attr('height', (r) => yS(0) - yS(r[m + '_proy'])).attr('rx', 3)
      .style('fill', c).style('fill-opacity', 0.14).style('stroke', c).style('stroke-dasharray', '3 3').style('stroke-width', 1.5);
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (r) => x(r.anio)).attr('width', x.bandwidth()).attr('y', (r) => yS(r[m])).attr('height', (r) => yS(0) - yS(r[m])).attr('rx', 3)
      .style('fill', (r) => r.anio === sel ? c : 'var(--ref)').style('fill-opacity', (r) => r.anio === sel ? 1 : 0.45);
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(0) + 0.5).attr('y2', yS(0) + 0.5).attr('class', 'base');
    const small = x.bandwidth() < 30, enMiles = d3.max(rows, (r) => r[m]) >= 10000;
    const fmt = (v) => (enMiles ? P.LOC.format(',.1~f')(v / 1000) + 'k' : P.fInt(v));
    svg.append('g').selectAll('text').data(rows.filter((r) => r[m] > 0)).join('text').attr('class', (r) => 'halo' + (r.anio === sel ? ' lbl' : '')).attr('x', (r) => x(r.anio) + x.bandwidth() / 2)
      .attr('y', (r) => yS(Math.max(r[m], r[m + '_proy'] || 0)) - 7).attr('text-anchor', 'middle').text((r) => small && r.anio !== sel ? '' : fmt(r[m]));
    ejeX(svg, rows, (r) => x(r.anio) + x.bandwidth() / 2, H - 6, (r, i) => (small && i % 2 && r.anio !== sel) ? '' : (small ? "'" + String(r.anio).slice(2) : r.anio));
    el.replaceChildren(svg.node());
    const t = tipDe(el);
    interactivo(svg, t, (px) => {
      const r = rows[Math.floor((px - mg.l) / x.step())];
      if (!r) { t.hidden = true; return; }
      const f = [[r.anio === sel ? c : 'var(--ref)', 'Total', `${P.fInt(r[m])} ${u}`], [null, 'Actividades', P.fInt(r.actividades)]];
      if (r[m + '_proy']) f.push([c, 'Proyección', `${P.fInt(r[m + '_proy'])} ${u}`]);
      tipVer(t, el, px, mg.t, String(r.anio), f);
    });
  });

  dash.draw('mes_a', (el) => { el.textContent = String(P.year()); });
  dash.draw('mes_b', (el) => { el.textContent = String(P.year() - 1); });

  dash.draw('meses', (el) => {
    const D = dash.data('por_mes'), m = P.metrics.meses, u = P.UNIT[m], c = P.MC[m];
    if (D.status !== 'ok' || !D.data) return nada(el, 'Sin datos mensuales.');
    const rows = D.data, W = el.clientWidth, H = alto(el, 230), mg = {t: 12, r: 4, b: 24, l: 40};
    const x0 = d3.scaleBand(rows.map((r) => r.mes), [mg.l, W - mg.r]).paddingInner(0.24);
    const x1 = d3.scaleBand(['ant', 'act'], [0, x0.bandwidth()]).padding(0.08);
    const yS = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r[m], r[m + '_ant'])) || 1], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Total de cada mes frente al año anterior');
    rejilla(svg, yS, yS.ticks(H < 200 ? 3 : 4), mg.l, W - mg.r, corto);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x0(r.mes)},0)`);
    g.append('rect').attr('x', x1('ant')).attr('width', x1.bandwidth()).attr('y', (r) => yS(r[m + '_ant'])).attr('height', (r) => yS(0) - yS(r[m + '_ant'])).attr('rx', 2)
      .style('fill', 'var(--ref)').style('fill-opacity', 0.45);
    g.append('rect').attr('x', x1('act')).attr('width', x1.bandwidth()).attr('y', (r) => yS(r[m])).attr('height', (r) => yS(0) - yS(r[m])).attr('rx', 2).style('fill', c);
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(0) + 0.5).attr('y2', yS(0) + 0.5).attr('class', 'base');
    ejeX(svg, rows, (r) => x0(r.mes) + x0.bandwidth() / 2, H - 6, (r) => W < 480 ? MES[r.mes - 1][0].toUpperCase() : MES[r.mes - 1]);
    el.replaceChildren(svg.node());
    const t = tipDe(el), y = P.year();
    interactivo(svg, t, (px) => {
      const r = rows[Math.floor((px - mg.l) / x0.step())];
      if (!r) { t.hidden = true; return; }
      const dif = r[m + '_ant'] > 0 ? Math.round((r[m] / r[m + '_ant'] - 1) * 100) : null;
      const f = [[c, String(y), `${P.fInt(r[m])} ${u}`], ['var(--ref)', String(y - 1), `${P.fInt(r[m + '_ant'])} ${u}`]];
      if (dif !== null) f.push([null, 'Diferencia', `${dif >= 0 ? '+' : '−'}${Math.abs(dif)} %`]);
      tipVer(t, el, px, mg.t, MES[r.mes - 1], f);
    });
  });

  // ---------- Forma, potencia y zonas ----------
  const ZC = {zfc: ['#8fb8e8', '#3d8fe0', '#f2b33d', '#f07a2e', '#d63a2a'], zw: ['#a9b8c8', '#6aa6e6', '#3fae6f', '#f2c13d', '#f07a2e', '#d63a2a', '#8e1f3f']};
  const ZN = {zfc: ['Z1 Recuperación', 'Z2 Resistencia', 'Z3 Tempo', 'Z4 Umbral', 'Z5 Anaeróbico'], zw: ['Z1 Recuperación', 'Z2 Resistencia', 'Z3 Tempo', 'Z4 Umbral', 'Z5 VO2máx', 'Z6 Anaeróbico', 'Z7 Neuromuscular']};

  dash.draw('forma_tiles', (el) => {
    const H = dash.data('hoy').data;
    el.replaceChildren();
    if (!H) { el.textContent = '—'; return; }
    const cls = {ok: 'pe-ok', warn: 'pe-warn', bad: 'pe-bad', '': ''};
    el.append(stat('Forma', P.fInt(H.forma), '', `${H.rampa >= 0 ? '▲ +' : '▼ −'}${P.f1(Math.abs(H.rampa))} por semana`, H.rampa > 8 ? 'pe-bad' : H.rampa >= 0 ? 'pe-ok' : 'pe-warn'),
      stat('Fatiga', P.fInt(H.fatiga), '', 'media de 7 días'),
      stat('Frescura', (H.frescura > 0 ? '+' : '') + P.fInt(H.frescura), '', H.estado[0], cls[H.estado[1]]));
    el.children[0].style.boxShadow = 'inset 3px 0 0 var(--c-forma)';
    el.children[1].style.boxShadow = 'inset 3px 0 0 var(--c-fatiga)';
    el.children[2].style.boxShadow = 'inset 3px 0 0 var(--ref)';
  });

  dash.draw('alertas', (el) => {
    const H = dash.data('hoy').data;
    el.replaceChildren();
    el.hidden = !H || !H.alertas.length;
    if (el.hidden) return;
    for (const [nivel, txt] of H.alertas) el.append(P.nodo('p', `pe-alerta pe-alerta-${nivel}`, txt));
  });

  dash.draw('forma_nota', (el) => {
    const T = dash.data('tss').data;
    el.textContent = T ? `Carga diaria en TSS con tu potencia y el FTP de cada época. Sin potenciómetro se usa el esfuerzo relativo de Strava (×${P.f2(T.k)}, calibrado con tus salidas que tienen ambos datos).` : '';
  });

  dash.draw('forma', (el) => {
    const C = dash.data('carga');
    if (C.status !== 'ok' || !C.data?.length) return nada(el, 'Sin datos de carga todavía.');
    const rows = C.data.map((r) => ({...r, d: new Date(r.fecha + 'T00:00:00Z')}));
    const W = el.clientWidth, H = alto(el, 220), mg = {t: 12, r: 6, b: 24, l: 34};
    const x = d3.scaleUtc(d3.extent(rows, (r) => r.d), [mg.l, W - mg.r]);
    const yS = d3.scaleLinear([Math.min(0, d3.min(rows, (r) => r.frescura)), d3.max(rows, (r) => Math.max(r.forma, r.fatiga)) || 1], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Forma, fatiga y frescura de los últimos 6 meses');
    rejilla(svg, yS, yS.ticks(H < 180 ? 3 : 4), mg.l, W - mg.r, (d) => d);
    const bw = Math.max(1, (W - mg.l - mg.r) / rows.length - 0.6);
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.d) - bw / 2).attr('width', bw)
      .attr('y', (r) => yS(Math.max(0, r.frescura))).attr('height', (r) => Math.abs(yS(r.frescura) - yS(0)))
      .style('fill', (r) => r.frescura < -30 ? 'var(--bad)' : 'var(--ref)').style('fill-opacity', (r) => r.frescura < -30 ? 0.55 : 0.4);
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(0) + 0.5).attr('y2', yS(0) + 0.5).attr('class', 'base');
    svg.append('path').attr('d', d3.area().x((r) => x(r.d)).y0(yS(Math.max(0, yS.domain()[0]))).y1((r) => yS(r.forma)).curve(d3.curveMonotoneX)(rows)).style('fill', degradado(svg, nuevoId('gf'), 'var(--c-forma)', 0.22));
    for (const [k, c] of [['fatiga', 'var(--c-fatiga)'], ['forma', 'var(--c-forma)']]) {
      svg.append('path').attr('d', d3.line().x((r) => x(r.d)).y((r) => yS(r[k])).curve(d3.curveMonotoneX)(rows)).style('fill', 'none').style('stroke', c).style('stroke-width', k === 'forma' ? 2.5 : 1.5).style('stroke-opacity', k === 'forma' ? 1 : 0.9);
    }
    const last = rows[rows.length - 1];
    svg.append('circle').attr('cx', x(last.d)).attr('cy', yS(last.forma)).attr('r', 4).style('fill', 'var(--c-forma)').style('stroke', 'var(--panel)').style('stroke-width', 2);
    ejeX(svg, x.ticks(W < 480 ? 3 : 6), (d) => x(d), H - 6, (d) => MES[d.getUTCMonth()]);
    svg.append('line').attr('class', 'guide').attr('y1', mg.t).attr('y2', H - mg.b).attr('opacity', 0);
    el.replaceChildren(svg.node());
    const t = tipDe(el), bis = d3.bisector((r) => r.d).center;
    interactivo(svg, t, (px) => {
      const r = rows[bis(rows, x.invert(px))];
      if (!r) return;
      svg.select('.guide').attr('x1', x(r.d)).attr('x2', x(r.d)).attr('opacity', 1);
      tipVer(t, el, px, mg.t, P.fFecha(r.d), [['var(--c-forma)', 'Forma', r.forma], ['var(--c-fatiga)', 'Fatiga', r.fatiga], ['var(--ref)', 'Frescura', r.frescura], [null, 'Carga del día', Math.round(r.carga)]]);
    });
  });

  dash.draw('curva_tiles', (el) => {
    const C = dash.data('curva');
    el.replaceChildren();
    if (C.status !== 'ok' || !C.data) return;
    const y = P.year();
    for (const d of [5, 60, 300, 1200, 3600]) {
      const r = C.data.find((x) => x.d === d) || {};
      if (!r.temporada) { el.append(stat(fDur(d), '—', '', 'Sin datos')); continue; }
      const dif = r.anterior ? Math.round((r.temporada / r.anterior - 1) * 100) : null;
      el.append(stat(fDur(d), P.fInt(r.temporada), 'W', `${r.wkg ? P.f2(r.wkg) + ' W/kg' : P.fFecha(P.parse(r.t_fecha))}${dif != null ? ` · ${dif >= 0 ? '+' : '−'}${Math.abs(dif)} % vs ${y - 1}` : ''}`, dif == null ? '' : dif >= 0 ? 'pe-ok' : 'pe-warn'));
    }
  });

  dash.draw('curva', (el) => {
    const C = dash.data('curva');
    if (C.status !== 'ok' || !C.data || !C.data.some((r) => r.temporada || r.reciente || r.anterior)) return nada(el, `No hay datos de potencia segundo a segundo de ${P.year()}: solo se descargan desde el 1 de enero de la temporada anterior.`);
    const rows = C.data, W = el.clientWidth, H = alto(el, 220), mg = {t: 14, r: 14, b: 24, l: 40};
    const x = d3.scalePoint(rows.map((r) => r.d), [mg.l, W - mg.r]);
    const yS = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r.temporada || 0, r.reciente || 0, r.anterior || 0)) || 1], [H - mg.b, mg.t]).nice();
    const y = P.year();
    const svg = svgDe(W, H, `Curva de potencia de ${y} frente a ${y - 1}`);
    rejilla(svg, yS, yS.ticks(H < 200 ? 3 : 4), mg.l, W - mg.r, (d) => d);
    const tp = rows.filter((r) => r.temporada);
    if (tp.length) svg.append('path').attr('d', d3.area().x((r) => x(r.d)).y0(yS(0)).y1((r) => yS(r.temporada)).curve(d3.curveMonotoneX)(tp)).style('fill', degradado(svg, nuevoId('gc'), 'var(--accent)', 0.26));
    for (const [k, c, w, dash0] of [['anterior', 'var(--ref)', 1.75, null], ['reciente', 'var(--c-reciente)', 2, '5 4'], ['temporada', 'var(--accent)', 2.5, null]]) {
      const pts = rows.filter((r) => r[k]);
      if (!pts.length) continue;
      svg.append('path').attr('d', d3.line().x((r) => x(r.d)).y((r) => yS(r[k])).curve(d3.curveMonotoneX)(pts)).style('fill', 'none').style('stroke', c).style('stroke-width', w).style('stroke-dasharray', dash0).style('stroke-opacity', k === 'anterior' ? 0.8 : 1);
      if (k !== 'anterior') svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.d)).attr('cy', (r) => yS(r[k])).attr('r', 3).style('fill', c).style('stroke', 'var(--panel)').style('stroke-width', 1.5);
    }
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(0) + 0.5).attr('y2', yS(0) + 0.5).attr('class', 'base');
    const step = W < 520 ? 3 : 1;
    ejeX(svg, rows.filter((r, i) => i % step === 0), (r) => x(r.d), H - 6, (r) => fDur(r.d).replace(' ', ''));
    svg.append('line').attr('class', 'guide').attr('y1', mg.t).attr('y2', H - mg.b).attr('opacity', 0);
    el.replaceChildren(svg.node());
    const t = tipDe(el);
    interactivo(svg, t, (px) => {
      const r = rows[Math.max(0, Math.min(rows.length - 1, Math.round((px - mg.l) / x.step())))];
      svg.select('.guide').attr('x1', x(r.d)).attr('x2', x(r.d)).attr('opacity', 1);
      const f = [['var(--accent)', String(y), r.temporada ? r.temporada + ' W' : '—'], ['var(--ref)', String(y - 1), r.anterior ? r.anterior + ' W' : '—']];
      if (r.en_curso) f.push(['var(--c-reciente)', '6 semanas', r.reciente ? r.reciente + ' W' : '—']);
      tipVer(t, el, px, mg.t, fDur(r.d), f);
    });
  });

  dash.draw('curva_nota', (el) => {
    const C = dash.data('curva'), E = dash.data('eftp').data;
    const r = C.status === 'ok' && C.data && C.data[0];
    el.replaceChildren();
    if (!r) return;
    if (!r.n_temporada && P.year() < 2025) { el.append(P.sinPotencia('')); return; }
    el.append(`Calculada con ${r.n_temporada} salidas con potencia de ${P.year()} y ${r.n_anterior} de ${P.year() - 1}${r.en_curso ? ` (${r.n_reciente} en las últimas 6 semanas)` : ''}.`);
    if (E && E.pasado) {
      el.append(' FTP estimado con tu mejor potencia de ', String(E.anio), ': ', P.nodo('b', null, `${E.eftp} W`), '.');
    } else if (E && r.en_curso) {
      const b = P.nodo('b', null, `${E.eftp} W`);
      const aviso = !E.ftp ? '' : E.dif_pct >= 3 ? ` · está un ${E.dif_pct} % por encima: actualiza el FTP en Strava` : E.dif_pct <= -3 ? ' · por debajo, normal si no has hecho esfuerzos máximos últimamente' : ' · coincide';
      el.append(' FTP estimado con tus últimas semanas: ', b, E.ftp ? ` (en Strava tienes ${E.ftp} W${aviso}).` : '.');
    }
  });

  dash.draw('eftp', (el) => { const E = dash.data('eftp').data; el.textContent = E ? `${E.eftp} W` : '—'; });

  // Tu entrenador: píldoras de la revisión de los lunes (la última tanda y, plegada, la anterior).
  const ENTR = {mejora: ['A mejorar', 'pe-entr-mejora'], bien: ['Va bien', 'pe-entr-bien'], ojo: ['Vigila', 'pe-entr-ojo']};
  dash.draw('entrenador', (el) => {
    const T = (dash.data('entrenador')?.data || []);
    if (!T.length) return nada(el, 'Aún no hay píldoras. Saldrán aquí tras la próxima revisión del lunes.');
    el.replaceChildren();
    const tanda = (t) => {
      const ul = P.nodo('ul', 'pe-entr');
      for (const p of t.pildoras) {
        const [et, cls] = ENTR[p.tipo] || ENTR.mejora;
        const li = P.nodo('li', `pe-entr-p ${cls}`);
        li.append(P.nodo('p', 'pe-eyebrow', et));
        if (p.titulo) li.append(P.nodo('p', 'pe-entr-t', p.titulo));
        li.append(P.nodo('p', 'pe-s', p.texto));
        ul.append(li);
      }
      return ul;
    };
    const f = (s) => P.fFecha(P.parse(s));
    el.append(P.nodo('p', 'pe-s pe-note', `Revisión del ${f(T[0].fecha)}`), tanda(T[0]));
    if (T[1]) {
      const d = P.nodo('details', 'pe-dur-mas');
      d.append(P.nodo('summary', null, `La revisión anterior (${f(T[1].fecha)})`), tanda(T[1]));
      el.append(d);
    }
  });

  // Resistencia aeróbica: desacoplamiento de cada salida larga a lo largo de la temporada.
  dash.draw('resistencia', (el) => {
    const R = dash.data('resistencia').data || [];
    if (!R.length) return nada(el, 'Aún no hay salidas de 1 h o más con potencia y pulso esta temporada.');
    const rows = R.map((r) => ({...r, d: P.parse(r.fecha)}));
    const W = el.clientWidth, H = alto(el, 200), mg = {t: 12, r: 10, b: 24, l: 36};
    const y = P.year(), x = d3.scaleUtc([new Date(Date.UTC(y, 0, 1)), new Date(Date.UTC(y + 1, 0, 1))], [mg.l, W - mg.r]);
    const yS = d3.scaleLinear([Math.min(-2, d3.min(rows, (r) => r.dec)), Math.max(12, d3.max(rows, (r) => r.dec))], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Desacoplamiento aeróbico de las salidas largas');
    rejilla(svg, yS, yS.ticks(4), mg.l, W - mg.r, (d) => d + ' %');
    svg.append('rect').attr('x', mg.l).attr('width', W - mg.l - mg.r).attr('y', yS(5)).attr('height', Math.max(0, yS(Math.max(yS.domain()[0], -100)) - yS(5))).style('fill', 'var(--ok)').style('fill-opacity', 0.07);
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(5)).attr('y2', yS(5)).style('stroke', 'var(--ok)').style('stroke-dasharray', '4 4');
    svg.append('text').attr('class', 'halo').attr('x', W - mg.r).attr('y', yS(5) - 5).attr('text-anchor', 'end').text('5 %: buena base');
    // El signo, a la vista: arriba, el pulso se dispara para los mismos vatios.
    svg.append('text').attr('class', 'halo').attr('x', mg.l + 4).attr('y', mg.t + 10).text('↑ peor: el pulso sube para los mismos vatios');
    svg.append('text').attr('class', 'halo').attr('x', mg.l + 4).attr('y', H - mg.b - 6).text('↓ mejor');
    svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.d)).attr('cy', (r) => yS(r.dec)).attr('r', (r) => 2.5 + Math.min(4, r.horas / 1.5))
      .style('fill', (r) => (r.dec <= 5 ? 'var(--ok)' : r.dec <= 10 ? 'var(--warn)' : 'var(--bad)')).style('fill-opacity', 0.75);
    ejeX(svg, d3.utcMonth.range(x.domain()[0], x.domain()[1]).filter((d, i) => W >= 560 || i % 2 === 0), (d) => x(d) + 2, H - 6, (d) => MES[d.getUTCMonth()], 'start');
    el.replaceChildren(svg.node());
    const dc = (r) => (r.dec <= 5 ? 'var(--ok)' : r.dec <= 10 ? 'var(--warn)' : 'var(--bad)');
    elegirSalida(svg, el, tipDe(el), rows, {mg, H, xr: (r) => x(r.d), marcas: (r) => [[yS(r.dec), dc(r)]], abrir: abrirSalida,
      campos: (r) => [[null, P.fFecha(r.d), `${P.f1(r.horas)} h`], [dc(r), 'Desacoplamiento', `${P.f1(r.dec)} %`], [null, 'NP', r.np ? `${r.np} W` : '—']]});
  });

  // Mensaje para temporadas sin datos de potencia segundo a segundo.
  const sinPotencia = (que) => (P.year() < 2025 ? `No hay datos de potencia segundo a segundo de ${P.year()}: solo se descargan desde 2025.` : `En ${P.year()} no hay ${que} con datos de potencia.`);
  P.sinPotencia = sinPotencia;
  // Durabilidad: % de la potencia fresca que mantienes tras 2.000 y 3.000 kJ.
  const DUR_C = [['k2', 'Tras 2.000 kJ', 'var(--accent)'], ['k3', 'Tras 3.000 kJ', 'var(--cat-4)']];
  // Por qué una salida no tiene dato tras 3.000 kJ: hacen falta 5 min de salida después.
  const sinK3 = (r) => (r.k3 ? null : r.kj >= 3000 ? `Pasaste de 3.000 kJ en los últimos minutos (${P.fInt(r.kj)} kJ en total): no quedan 5 min para medir.` : r.kj >= 2700 ? `Te quedaste en ${P.fInt(r.kj)} kJ, sin llegar a 3.000.` : null);
  const durCls = (p) => (p == null ? '' : p >= 95 ? 'pe-ok' : p >= 88 ? '' : 'pe-warn');
  dash.draw('dur_tiles', (el) => {
    const D = dash.data('durabilidad').data;
    el.replaceChildren();
    if (!D) { el.hidden = true; return; }
    el.hidden = false;
    for (const [k, nom, c] of DUR_C) {
      const r = D[k], u = r?.ultimo?.[k];
      const st = stat(nom, u ? P.f1(u.pct).replace(/,0$/, '') : '—', u ? '%' : '', u ? `Última: ${P.fFecha(P.parse(r.ultimo.fecha))}${r.mejor8 != null ? ` · mejor reciente ${P.f1(r.mejor8).replace(/,0$/, '')} %` : ''}` : 'Aún sin salidas tan largas', durCls(u?.pct));
      st.style.boxShadow = `inset 3px 0 0 ${c}`;
      el.append(st);
    }
  });

  dash.draw('durabilidad', (el) => {
    const D = dash.data('durabilidad').data;
    if (!D) return nada(el, P.year() < new Date().getFullYear() ? sinPotencia('salidas en las que pasaras de 2.000 kJ') : 'Aún no hay salidas con potencia en las que hayas pasado de 2.000 kJ (unas 3–4 h). Aparecerán aquí tras la próxima salida larga.');
    const rows = D.filas.map((r) => ({...r, d: P.parse(r.fecha)}));
    const W = el.clientWidth, H = alto(el, 220), mg = {t: 12, r: 10, b: 24, l: 40};
    const [vIni, vFin] = P.ventanaLargas();
    const ini = P.parse(vIni), fin = new Date(P.parse(vFin).getTime() + 864e5);
    const x = d3.scaleUtc([ini, fin], [mg.l, W - mg.r]);
    // Eje fijo de 65 a 105 %: los valores raros (pausas, salidas sin esfuerzos) quedan en el borde.
    const y = d3.scaleLinear([65, 105], [H - mg.b, mg.t]);
    const yc = (v) => y(Math.max(65, Math.min(105, v)));
    const svg = svgDe(W, H, 'Durabilidad: potencia tras 2.000 y 3.000 kJ frente a la potencia fresca');
    rejilla(svg, y, [70, 80, 90, 100], mg.l, W - mg.r, (d) => d + ' %');
    svg.append('rect').attr('x', mg.l).attr('width', W - mg.l - mg.r).attr('y', y(105)).attr('height', y(95) - y(105)).style('fill', 'var(--ok)').style('fill-opacity', 0.08);
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(95)).attr('y2', y(95)).style('stroke', 'var(--ok)').style('stroke-dasharray', '4 4');
    svg.append('text').attr('class', 'halo').attr('x', W - mg.r).attr('y', y(95) - 5).attr('text-anchor', 'end').text('95 %: aguantas muy bien');
    for (const [k, , c] of DUR_C) {
      const pts = rows.filter((r) => r[k]);
      // Puntos suaves para cada salida y una línea con la tendencia (media de las 5 últimas).
      svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.d)).attr('cy', (r) => yc(r[k].pct)).attr('r', 3.5).style('fill', c).style('fill-opacity', 0.35);
      const tend = pts.map((r, i) => ({d: r.d, v: d3.mean(pts.slice(Math.max(0, i - 4), i + 1), (q) => q[k].pct)}));
      if (tend.length > 1) svg.append('path').attr('d', d3.line().x((r) => x(r.d)).y((r) => yc(r.v)).curve(d3.curveMonotoneX)(tend)).style('fill', 'none').style('stroke', c).style('stroke-width', 2.5).style('stroke-linecap', 'round');
    }
    ejeX(svg, d3.utcMonth.range(ini, fin).filter((d, i) => W >= 560 || i % 2 === 0), (d) => x(d) + 2, H - 6, (d) => MES[d.getUTCMonth()], 'start');
    const sel = svg.append('g').attr('pointer-events', 'none');
    el.replaceChildren(svg.node());
    const t = tipDe(el);
    let actual = null;
    // El toque elige la salida más cercana en horizontal (en todo el alto del gráfico) y
    // la marca; al soltar sin arrastrar se abre su ficha.
    interactivo(svg, t, (px) => {
      const r = rows.reduce((b, q) => (Math.abs(x(q.d) - px) < Math.abs(x(b.d) - px) ? q : b), rows[0]);
      actual = r;
      sel.selectAll('*').remove();
      sel.append('line').attr('x1', x(r.d)).attr('x2', x(r.d)).attr('y1', mg.t).attr('y2', H - mg.b).style('stroke', 'var(--muted)').style('stroke-dasharray', '2 3');
      for (const [k, , c] of DUR_C) if (r[k]) sel.append('circle').attr('cx', x(r.d)).attr('cy', y(r[k].pct)).attr('r', 9).style('fill', 'none').style('stroke', c).style('stroke-width', 2.5);
      const f = [[null, P.fFecha(r.d), `${P.f1(r.horas)} h · ${P.fInt(r.kj)} kJ`]];
      for (const [k, nom, c] of DUR_C) if (r[k]) f.push([c, nom, `${P.f1(r[k].pct)} % (${r[k].w} W en ${r[k].dur === 1200 ? '20' : '5'} min)`]);
      if (sinK3(r)) f.push([DUR_C[1][2], DUR_C[1][1], r.kj >= 3000 ? 'sin tramo después' : 'no llegaste']);
      f.push([null, 'Toca para ver la ficha', null]);
      tipVer(t, el, x(r.d), mg.t, r.nombre, f);
    });
    svg.on('click', () => { if (actual) fichaDur(actual); });
  });

  const fichaDur = (r) => {
    const datos = [['Duración', `${P.f1(r.horas)} h`], ['Trabajo', `${P.fInt(r.kj)} kJ`]];
    for (const [k, nom] of DUR_C) if (r[k]) datos.push([nom, `${P.f1(r[k].pct).replace(/,0$/, '')} % · ${r[k].w} W en ${r[k].dur === 1200 ? '20' : '5'} min`, durCls(r[k].pct)]);
    if (sinK3(r)) datos.push([DUR_C[1][1], sinK3(r)]);
    P.ficha({titulo: r.nombre, sub: `${P.fFecha(P.parse(r.fecha))} ${r.fecha.slice(0, 4)} · durabilidad`, datos,
      bloques: [P.nodo('p', 'pe-s', 'El porcentaje compara tu mejor potencia después de ese trabajo con tu mejor potencia fresca de los 90 días anteriores.')], enlaces: [P.enlaceStrava(r.id)]});
  };

  // Lista de salidas medidas, de la más reciente a la más antigua: más fácil de tocar.
  dash.draw('dur_lista', (el) => {
    const D = dash.data('durabilidad').data;
    el.replaceChildren();
    if (!D) { el.hidden = true; return; }
    el.hidden = false;
    const filas = [...D.filas].reverse();
    const fila = (r) => {
      const li = P.nodo('li', 'pe-dur-fila');
      const izq = P.nodo('div');
      izq.append(P.nodo('b', null, r.nombre), P.nodo('span', 'pe-s', `${P.fFecha(P.parse(r.fecha))} · ${P.f1(r.horas)} h`));
      if (sinK3(r) && r.kj >= 3000) izq.append(P.nodo('span', 'pe-s', `${P.fInt(r.kj)} kJ: pasó de 3.000 al final`));
      const der = P.nodo('div', 'pe-dur-pct');
      for (const [k, , c] of DUR_C) {
        const v = P.nodo('span', durCls(r[k]?.pct), r[k] ? `${P.f1(r[k].pct).replace(/,0$/, '')} %` : '—');
        v.style.boxShadow = `inset 0 -2px 0 ${c}`;
        der.append(v);
      }
      li.append(izq, der);
      P.filaActiva(li, () => fichaDur(r));
      return li;
    };
    const ul = P.nodo('ul', 'pe-dur-lista');
    for (const r of filas.slice(0, 4)) ul.append(fila(r));
    el.append(ul);
    if (filas.length > 4) {
      const det = P.nodo('details', 'pe-dur-mas');
      det.append(P.nodo('summary', null, `Ver las ${P.fInt(filas.length)} salidas`));
      const ul2 = P.nodo('ul', 'pe-dur-lista');
      for (const r of filas.slice(4)) ul2.append(fila(r));
      det.append(ul2);
      el.append(det);
    }
  });

  dash.draw('dur_nota', (el) => {
    const D = dash.data('durabilidad').data;
    el.textContent = 'Cuanto más cerca del 100 %, menos te «apagas» al final. En la Gigante gastas unos 7.000 kJ, así que es clave que estos números suban hacia el 95 % según alargas los fondos.' + (D ? ` ${P.fInt(D.filas.length)} salidas medidas.` : '');
  });

  // Simulacros: una ficha por salida larga con su nota, ritmo y comida.
  const simCls = (p) => (p == null ? '' : p >= 4 ? 'pe-ok' : p >= 2.5 ? 'pe-warn' : 'pe-bad');
  P.fraseRitmo = (r) => {
    if (r.s1 == null) return 'Ritmo: sin subidas largas en la primera mitad.';
    const [lo, hi] = r.techo || P.GIGANTE.techo;
    const base = r.s1 <= hi ? `${r.s1} W en las subidas de la primera mitad: dentro del techo (${lo}–${hi} W).` : `${r.s1} W en las subidas de la primera mitad: ${r.s1 - hi} W por encima del techo (${lo}–${hi} W).`;
    return `Ritmo: ${base}${r.caida != null ? r.caida > 15 ? ` Al final bajaste un ${r.caida} %: te fundiste.` : r.caida > 8 ? ` Al final bajaste un ${r.caida} %.` : ' Aguantaste hasta el final.' : ''}`;
  };
  P.fraseComida = (r) => {
    const [lo, hi] = r.obj || P.GIGANTE.hc;
    if (r.hc == null) return 'Comida: sin anotar. Apunta los gramos en «Hoy» o en Strava («300 Ch»).';
    return `Comida: ${r.hc} g/h${r.hc >= lo ? ` (objetivo de ese mes ${lo}–${hi}). Bien.` : `. Te faltan ${lo - r.hc} g/h para el objetivo de ese mes (${lo}–${hi}).`}`;
  };
  // Aguante en los fondos: vatios subiendo en la 1ª mitad (hueco) y en la 2ª (lleno).
  // Si la línea baja, te apagaste; el color es el del control semanal.
  const CTRL = {verde: 'var(--ok)', amarillo: 'var(--warn)', rojo: 'var(--bad)'};
  const pctTxt = (c) => (c == null ? '—' : c > 0 ? `cae un ${c} %` : c < 0 ? `sube un ${-c} %` : 'igual');
  dash.draw('mitades', (el) => {
    const D = dash.data('simulacros').data;
    const rows = (D?.filas || []).filter((r) => r.s1 != null && r.s2 != null).map((r) => ({...r, d: P.parse(r.fecha)})).sort((a, b) => a.d - b.d);
    if (!rows.length) return nada(el, 'Aún no hay fondos de 3,5 h o más con 20 min de subida en cada mitad. Saldrán aquí tras el próximo.');
    const W = el.clientWidth, H = alto(el, 220), mg = {t: 14, r: 10, b: 24, l: 40};
    const [vIni, vFin] = P.ventanaLargas();
    const ini = P.parse(vIni), fin = new Date(P.parse(vFin).getTime() + 864e5);
    const x = d3.scaleUtc([ini, fin], [mg.l, W - mg.r]);
    const lo = d3.min(rows, (r) => Math.min(r.s1, r.s2, r.techo[0])), hi = d3.max(rows, (r) => Math.max(r.s1, r.s2, r.techo[1]));
    const y = d3.scaleLinear([lo - 10, hi + 10], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Vatios subiendo en la primera y la segunda mitad de cada fondo');
    rejilla(svg, y, y.ticks(4), mg.l, W - mg.r, (d) => d + ' W');
    const u = rows[rows.length - 1];
    svg.append('rect').attr('x', mg.l).attr('width', W - mg.l - mg.r).attr('y', y(u.techo[1])).attr('height', y(u.techo[0]) - y(u.techo[1])).style('fill', 'var(--ok)').style('fill-opacity', 0.1);
    const g = svg.append('g');
    for (const r of rows) {
      const c = CTRL[r.control] || 'var(--ref)', cx = x(r.d);
      g.append('line').attr('x1', cx).attr('x2', cx).attr('y1', y(r.s1)).attr('y2', y(r.s2)).style('stroke', c).style('stroke-width', 3).style('stroke-linecap', 'round');
      g.append('circle').attr('cx', cx).attr('cy', y(r.s1)).attr('r', 4.5).style('fill', 'var(--panel)').style('stroke', c).style('stroke-width', 2);
      g.append('circle').attr('cx', cx).attr('cy', y(r.s2)).attr('r', 4.5).style('fill', c);
    }
    ejeX(svg, d3.utcMonth.range(ini, fin).filter((d, i) => W >= 560 || i % 2 === 0), (d) => x(d) + 2, H - 6, (d) => MES[d.getUTCMonth()], 'start');
    el.replaceChildren(svg.node());
    elegirSalida(svg, el, tipDe(el), rows, {mg, H, xr: (r) => x(r.d), abrir: abrirSalida,
      marcas: (r) => [[y(r.s1), CTRL[r.control] || 'var(--ref)'], [y(r.s2), CTRL[r.control] || 'var(--ref)']],
      campos: (r) => [[null, P.fFecha(r.d), `${P.f1(r.horas)} h`], [null, '1ª mitad subiendo', `${r.s1} W${r.h1 ? ` · ${r.h1} ppm` : ''}`], [null, '2ª mitad subiendo', `${r.s2} W${r.h2 ? ` · ${r.h2} ppm` : ''}`],
        [CTRL[r.control], 'Vatios', pctTxt(r.caida)], [CTRL[r.control], 'Vatios por latido', pctTxt(r.caidaLat)]]});
  });
  // Lista de fondos bajo el gráfico, como en Durabilidad: más fácil de tocar.
  const pctCorto = (c) => (c == null ? '—' : c > 0 ? `−${c} %` : `+${-c} %`);
  const CTRL_CLS = {verde: 'pe-ok', amarillo: 'pe-warn', rojo: 'pe-bad'};
  dash.draw('mitades_lista', (el) => {
    const D = dash.data('simulacros').data;
    const filas = (D?.filas || []).filter((r) => r.s1 != null && r.s2 != null);
    listaSalidas(el, filas, {abrir: abrirSalida, der: (r) => [[`${r.s1}→${r.s2} W`, '', null], [pctCorto(r.caida), CTRL_CLS[r.control], CTRL[r.control]]]});
  });
  dash.draw('mitades_nota', (el) => {
    const D = dash.data('simulacros').data;
    const rows = (D?.filas || []).filter((r) => r.control);
    if (!rows.length) { el.textContent = ''; return; }
    const u = rows[0], n = {verde: 0, amarillo: 0, rojo: 0};
    for (const r of rows) n[r.control]++;
    el.textContent = `Último fondo (${P.fFecha(P.parse(u.fecha))}): en la 2ª mitad los vatios subiendo ${pctTxt(u.caida)} y los vatios por latido ${pctTxt(u.caidaLat)} → ${u.control}. Verde si ninguno cae más del 5 %, amarillo hasta el 10 %, rojo si cae más. ${n.verde} verdes, ${n.amarillo} amarillos y ${n.rojo} rojos. El círculo hueco es la 1ª mitad y el lleno la 2ª: si la línea baja, te apagaste al final.`;
  });

  const hcColor = (r) => (r.gh >= r.obj[0] ? 'var(--ok)' : r.gh >= r.obj[0] - 10 ? 'var(--warn)' : 'var(--bad)');
  const hcCls = (r) => (r.gh >= r.obj[0] ? 'pe-ok' : r.gh >= r.obj[0] - 10 ? 'pe-warn' : 'pe-bad');
  // Comida en las salidas: g/h de cada salida frente al objetivo de su época.
  dash.draw('hidratos', (el) => {
    const R = dash.data('hidratos').data;
    if (!R) return nada(el, 'Aún no hay salidas con hidratos apuntados en los últimos 6 meses. Apúntalos en «Hoy» al volver de la salida, o en Strava («300 Ch»).');
    const rows = R.map((r) => ({...r, d: P.parse(r.fecha)}));
    const W = el.clientWidth, H = alto(el, 200), mg = {t: 14, r: 10, b: 24, l: 34};
    const hoy = P.parse(dash.hoyLocal()), ini = new Date(hoy.getTime() - 183 * 864e5), fin = new Date(hoy.getTime() + 864e5);
    const x = d3.scaleUtc([ini, fin], [mg.l, W - mg.r]);
    const y = d3.scaleLinear([0, Math.max(100, d3.max(rows, (r) => r.gh) + 5)], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Hidratos por hora de cada salida frente al objetivo');
    rejilla(svg, y, y.ticks(4), mg.l, W - mg.r, (d) => d);
    // Banda del objetivo, por tramos de fecha.
    const cortes = [ini];
    for (let d = new Date(ini); d < fin; d = new Date(d.getTime() + 864e5)) {
      const f = d.toISOString().slice(0, 10), prev = new Date(d.getTime() - 864e5).toISOString().slice(0, 10);
      if (String(P.hcObjetivo(f)) !== String(P.hcObjetivo(prev))) cortes.push(d);
    }
    cortes.push(fin);
    for (let i = 0; i < cortes.length - 1; i++) {
      const [lo, hi] = P.hcObjetivo(cortes[i].toISOString().slice(0, 10));
      svg.append('rect').attr('x', x(cortes[i])).attr('width', Math.max(0, x(cortes[i + 1]) - x(cortes[i]))).attr('y', y(hi)).attr('height', y(lo) - y(hi)).style('fill', 'var(--ok)').style('fill-opacity', 0.14);
    }
    const bw = Math.max(4, Math.min(12, (W - mg.l - mg.r) / 60));
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.d) - bw / 2).attr('width', bw).attr('y', (r) => y(r.gh)).attr('height', (r) => y(0) - y(r.gh)).attr('rx', 1.5)
      .style('fill', hcColor);
    // Estómago encima de cada barra: el número, en rojo si te sentó mal (5 o menos).
    svg.append('g').selectAll('text').data(rows.filter((r) => r.estomago != null)).join('text').attr('class', 'halo').attr('x', (r) => x(r.d)).attr('y', (r) => y(r.gh) - 4).attr('text-anchor', 'middle')
      .style('font-size', '10px').style('fill', (r) => (r.estomago <= 5 ? 'var(--bad)' : 'currentColor')).text((r) => r.estomago);
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(0) + 0.5).attr('y2', y(0) + 0.5).attr('class', 'base');
    ejeX(svg, d3.utcMonth.range(ini, fin), (d) => x(d) + 2, H - 6, (d) => MES[d.getUTCMonth()], 'start');
    el.replaceChildren(svg.node());
    elegirSalida(svg, el, tipDe(el), rows, {mg, H, xr: (r) => x(r.d), abrir: abrirSalida, marcas: (r) => [[y(r.gh), hcColor(r)]],
      campos: (r) => [[null, P.fFecha(r.d), `${P.f1(r.horas)} h`], [hcColor(r), 'Hidratos', `${r.g} g · ${r.gh} g/h`], [null, 'Objetivo', `${r.obj[0]}–${r.obj[1]} g/h`], [null, 'Estómago', r.estomago != null ? `${r.estomago} / 10` : 'sin apuntar']]});
  });
  dash.draw('hidratos_lista', (el) => {
    const R = dash.data('hidratos').data || [];
    listaSalidas(el, [...R].reverse(), {abrir: abrirSalida, der: (r) => [[`${r.gh} g/h`, hcCls(r), hcColor(r)], [r.estomago != null ? `est. ${r.estomago}` : 'est. —', r.estomago != null && r.estomago <= 5 ? 'pe-bad' : '', null]]});
  });
  dash.draw('hidratos_nota', (el) => {
    const R = dash.data('hidratos').data;
    if (!R) { el.textContent = ''; return; }
    const u = R[R.length - 1], ult4 = R.slice(-4), m = Math.round(d3.mean(ult4, (r) => r.gh));
    el.textContent = `Última: ${u.gh} g/h (${u.g} g en ${P.f1(u.horas)} h). Media de las ${ult4.length} últimas: ${m} g/h. Objetivo ahora: ${u.obj[0]}–${u.obj[1]} g/h; 80–90 desde marzo, como en la Gigante.${(() => { const e = R.filter((r) => r.estomago != null); if (!e.length) return ' Apunta también cómo te sentó al estómago (0–10): así sabremos cuánto toleras, no solo cuánto comes.'; const mal = e.filter((r) => r.estomago <= 5); return ` El número sobre cada barra es el estómago (10 = perfecto).${mal.length ? ` Te sentó mal ${mal.length === 1 ? 'una vez' : `${mal.length} veces`}, la última a ${mal[mal.length - 1].gh} g/h.` : ' Sin problemas de estómago por ahora.'}`; })()}`;
  });
  dash.draw('simulacros', (el) => {
    const D = dash.data('simulacros').data;
    if (!D) return nada(el, P.year() < new Date().getFullYear() ? sinPotencia('salidas de 3,5 h o más') : 'Aún no hay salidas de 3,5 h o más con potencia y altitud en los últimos 12 meses. Aparecerán aquí tras el próximo fondo largo.');
    el.replaceChildren();
    const lista = P.nodo('div', 'pe-sim-lista');
    for (const r of D.filas.slice(0, 6)) {
      const c = P.nodo('div', 'pe-sim');
      const top = P.nodo('div', 'pe-sim-top');
      top.append(P.nodo('b', null, r.nombre), P.nodo('span', `pe-sim-nota ${simCls(r.nota / 2)}`, r.nota == null ? '—' : `${P.f1(r.nota * 1).replace(/,0$/, '')} / 10`));
      c.append(top, P.nodo('p', 'pe-s', `${P.fFecha(P.parse(r.fecha))} · ${P.f1(r.horas)} h · ${P.fInt(r.desnivel)} m`));
      c.append(P.nodo('p', `pe-s ${simCls(r.ritmo)}`, P.fraseRitmo(r)), P.nodo('p', `pe-s ${r.hc == null ? '' : simCls(r.comida)}`, P.fraseComida(r)));
      lista.append(c);
    }
    el.append(lista);
  });
  dash.draw('sim_nota', (el) => {
    const D = dash.data('simulacros').data;
    el.textContent = D ? `${P.fInt(D.filas.length)} salidas largas ${P.year() < new Date().getFullYear() ? `en ${P.year()}` : 'en los últimos 12 meses'}${D.filas.length > 6 ? ' (se ven las 6 últimas)' : ''}. La nota es la media de ritmo y comida (5 + 5); si falta una de las dos, cuenta la otra.` : '';
  });

  // Sensaciones frente a la carga de las últimas 8 semanas.
  // Lo que Julio anota a diario: piernas, energía y sueño. El RPE no siempre lo rellena:
  // sale solo en el detalle del día cuando lo hay.
  const SENS_C = [['piernas', 'Piernas', 'var(--c-forma)'], ['animo', 'Energía', 'var(--c-fatiga)'], ['sueno', 'Sueño', 'var(--cat-4)']];
  const fS = (x) => (x == null ? '—' : P.f1(x).replace(/,0$/, ''));
  // Tendencia: la media de la última semana frente a la de 4 semanas. Hace falta al menos
  // 2 notas en la semana y 4 en el mes; medio punto arriba o abajo ya cuenta.
  const tendSens = (r) => {
    const v = r.d7, b = r.d28;
    if (!v || !b || v.n < 2 || b.n < 4) return null;
    const dif = v.v - b.v;
    return dif >= 0.5 ? ['↑ Mejorando', 'pe-ok'] : dif <= -0.5 ? ['↓ Bajando', 'pe-warn'] : ['= Estable', ''];
  };
  dash.draw('sens_tiles', (el) => {
    const S = dash.data('sens').data;
    el.replaceChildren();
    if (!S || !S.n) { el.hidden = true; return; }
    el.hidden = false;
    for (const [k, nom, c] of SENS_C) {
      const r = S.res[k], v = r.d7?.v, b = r.d28?.v;
      const dif = v != null && b != null ? v - b : null;
      const peor = dif != null && dif <= -1;
      const notas = (n) => `${n} ${n === 1 ? 'nota' : 'notas'}`;
      const tend = tendSens(r);
      const sub = `${tend ? `${tend[0]} · ` : ''}${v == null ? 'última semana sin notas' : `última semana (${notas(r.d7.n)})`} · 4 semanas: ${b == null ? '—' : `${fS(b)} (${notas(r.d28.n)})`}`;
      const st = stat(nom, fS(v), v != null ? '/ 10' : '', sub, tend ? tend[1] : peor ? 'pe-warn' : '');
      st.style.boxShadow = `inset 3px 0 0 ${c}`;
      el.append(st);
    }
  });

  dash.draw('sens', (el) => {
    const S = dash.data('sens').data;
    if (!S || !S.n) return nada(el, 'Aún no hay sensaciones anotadas. Escribe en la descripción de la actividad en Strava algo como «piernas 6 · energía 7 · sueño 8» (de 1 a 10) y aparecerán aquí en la siguiente actualización.');
    const rows = S.dias.map((r) => ({...r, d: new Date(r.fecha + 'T00:00:00Z')}));
    const W = el.clientWidth, H = alto(el, 220), mg = {t: 12, r: 30, b: 24, l: 34};
    const x = d3.scaleBand(rows.map((r) => r.fecha), [mg.l, W - mg.r]).padding(0.25);
    const yT = d3.scaleLinear([0, d3.max(rows, (r) => r.tss) || 100], [H - mg.b, mg.t]).nice();
    const yS = d3.scaleLinear([0, 10], [H - mg.b, mg.t]);
    const svg = svgDe(W, H, 'Sensaciones frente a la carga diaria de las últimas 8 semanas');
    rejilla(svg, yT, yT.ticks(H < 180 ? 3 : 4), mg.l, W - mg.r, (d) => d);
    svg.append('g').selectAll('text').data([0, 5, 10]).join('text').attr('x', W - mg.r + 6).attr('y', (d) => yS(d) + 4).text((d) => d);
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.fecha)).attr('width', x.bandwidth())
      .attr('y', (r) => yT(r.tss)).attr('height', (r) => yT(0) - yT(r.tss)).style('fill', 'var(--ref)').style('fill-opacity', 0.45).attr('rx', 1);
    const cx = (r) => x(r.fecha) + x.bandwidth() / 2;
    // Cada nota es un punto; la línea continua es la media de 7 días (corto plazo) y la
    // discontinua la de 28 días (largo plazo). Se cortan donde no hay notas en la ventana.
    for (const [k, , c] of SENS_C) {
      const pts = rows.filter((r) => r[k] != null);
      if (!pts.length) continue;
      for (const [n, ancho, raya] of [[28, 1.5, '5 4'], [7, 2.25, null]]) {
        const p = svg.append('path').attr('d', d3.line().defined((r) => r[`${k}_${n}`] != null).x(cx).y((r) => yS(r[`${k}_${n}`])).curve(d3.curveMonotoneX)(rows))
          .style('fill', 'none').style('stroke', c).style('stroke-width', ancho).style('stroke-opacity', n === 7 ? 0.95 : 0.7);
        if (raya) p.style('stroke-dasharray', raya);
      }
      svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', cx).attr('cy', (r) => yS(r[k])).attr('r', 2.6).style('fill', c).style('fill-opacity', 0.55);
    }
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yT(0) + 0.5).attr('y2', yT(0) + 0.5).attr('class', 'base');
    const lunes = rows.filter((r) => r.d.getUTCDay() === 1).filter((r, i) => W >= 480 || i % 2 === 0);
    ejeX(svg, lunes, (r) => x(r.fecha), H - 6, (r) => `${r.d.getUTCDate()} ${MES[r.d.getUTCMonth()]}`, 'start');
    svg.append('line').attr('class', 'guide').attr('y1', mg.t).attr('y2', H - mg.b).attr('opacity', 0);
    el.replaceChildren(svg.node());
    const t = tipDe(el);
    interactivo(svg, t, (px) => {
      const i = Math.max(0, Math.min(rows.length - 1, Math.floor((px - mg.l) / x.step())));
      const r = rows[i];
      svg.select('.guide').attr('x1', cx(r)).attr('x2', cx(r)).attr('opacity', 1);
      const f = [[null, 'Carga', `${r.tss} TSS`]];
      for (const [k, nom, c] of SENS_C) f.push([c, nom, `${r[k] != null ? fS(r[k]) : '—'} · 7 d ${fS(r[`${k}_7`])} · 4 sem ${fS(r[`${k}_28`])}`]);
      if (r.rpe != null) f.push([null, 'Esfuerzo (RPE)', `${fS(r.rpe)} / 10`]);
      if (r.sueno_h != null) f.push([null, 'Horas de sueño', `${fS(r.sueno_h)} h`]);
      tipVer(t, el, cx(r), mg.t, P.fFecha(r.d), f);
    });
  });

  dash.draw('sens_alertas', (el) => {
    const S = dash.data('sens').data;
    el.replaceChildren();
    el.hidden = !S || !S.alertas.length;
    if (!el.hidden) for (const [nivel, txt] of S.alertas) el.append(P.nodo('p', `pe-alerta pe-alerta-${nivel}`, txt));
  });

  dash.draw('sens_nota', (el) => {
    const S = dash.data('sens').data;
    const frase = (() => {
      if (!S || !S.n) return '';
      const partes = SENS_C.map(([k, nom]) => { const t = tendSens(S.res[k]); return t ? `${nom.toLowerCase()} ${t[0].slice(2).toLowerCase()}` : null; }).filter(Boolean);
      return partes.length ? `Tendencia (última semana frente a 4 semanas): ${partes.join(', ')}. ` : 'Para ver la tendencia hacen falta al menos 2 notas esta semana y 4 en el mes. ';
    })();
    el.textContent = S && S.n ? frase + `${P.fInt(S.n)} anotaciones de sensaciones en las últimas 8 semanas. Escríbelas en la descripción en Strava o mándalas por el chat («piernas 6 · energía 7 · sueño 8», de 1 a 10; 10 = genial). El esfuerzo percibido (rpe) es opcional: si lo pones, sale al pasar por el día.` : '';
  });

  // Intervals.icu: forma del panel frente a la de Intervals, eFTP y bienestar.
  dash.draw('intervals_card', (el) => {
    const I = dash.data('intervals_cmp').data;
    const card = el.closest('section');
    if (card) card.hidden = !I || P.year() < new Date().getFullYear();
    if (!I) { el.replaceChildren(); return; }
  });
  dash.draw('intervals_tiles', (el) => {
    const I = dash.data('intervals_cmp').data;
    el.replaceChildren();
    if (!I) return;
    const u = I.ultimo, b = I.bien;
    if (u) el.append(stat('Forma: panel / Intervals', `${P.fInt(u.ctl_p)} / ${P.fInt(u.ctl_i)}`, '', Math.abs(I.dif) <= 3 ? 'Cuadran' : `${I.dif > 0 ? 'El panel da ' + I.dif + ' más' : 'El panel da ' + -I.dif + ' menos'}`, Math.abs(I.dif) <= 3 ? 'pe-ok' : 'pe-warn'));
    if (I.eftp) el.append(stat('eFTP de Intervals', P.fInt(I.eftp.v), 'W', `${P.fFecha(P.parse(I.eftp.fecha))}`));
    const bt = (k, nom, u2, fmt, peorSiBaja) => {
      const x = b[k]; if (!x.ultimo) return;
      const dif = x.d7 != null && x.base != null ? x.d7 - x.base : null;
      const malo = dif != null && (peorSiBaja ? dif < -x.base * 0.1 : dif > (k === 'fc_reposo' ? 4 : 1e9));
      el.append(stat(nom, fmt(x.ultimo.v), u2, x.base != null ? `normal: ${fmt(x.base)}` : P.fFecha(P.parse(x.ultimo.fecha)), malo ? 'pe-warn' : ''));
    };
    bt('vfc', 'VFC', 'ms', (v) => P.fInt(v), true);
    bt('fc_reposo', 'Pulso en reposo', 'ppm', (v) => P.fInt(v), false);
    bt('sueno_h', 'Sueño', 'h', (v) => P.f1(v).replace(',0', ''), true);
    bt('peso', 'Peso', 'kg', (v) => P.f1(v).replace(',0', ''), false);
  });
  dash.draw('intervals_graf', (el) => {
    const I = dash.data('intervals_cmp').data;
    const rows = (I?.dias || []).filter((r) => r.ctl_i != null || r.ctl_p != null).map((r) => ({...r, d: new Date(r.fecha + 'T00:00:00Z')}));
    if (rows.length < 2) return nada(el, 'Aún no hay días de Intervals con forma para comparar.');
    const W = el.clientWidth, H = alto(el, 200), mg = {t: 12, r: 8, b: 24, l: 34};
    const x = d3.scaleUtc(d3.extent(rows, (r) => r.d), [mg.l, W - mg.r]);
    const yS = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r.ctl_i || 0, r.ctl_p || 0)) || 1], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Forma del panel frente a la de Intervals.icu');
    rejilla(svg, yS, yS.ticks(4), mg.l, W - mg.r, (d) => d);
    for (const [k, c, w, da] of [['ctl_i', 'var(--ref)', 2, '5 4'], ['ctl_p', 'var(--c-forma)', 2.5, null]]) {
      const pts = rows.filter((r) => r[k] != null);
      svg.append('path').attr('d', d3.line().x((r) => x(r.d)).y((r) => yS(r[k])).curve(d3.curveMonotoneX)(pts)).style('fill', 'none').style('stroke', c).style('stroke-width', w).style('stroke-dasharray', da);
    }
    ejeX(svg, x.ticks(W < 480 ? 3 : 6), (d) => x(d), H - 6, (d) => MES[d.getUTCMonth()]);
    svg.append('line').attr('class', 'guide').attr('y1', mg.t).attr('y2', H - mg.b).attr('opacity', 0);
    el.replaceChildren(svg.node());
    const t = tipDe(el), bis = d3.bisector((r) => r.d).center;
    interactivo(svg, t, (px) => {
      const r = rows[bis(rows, x.invert(px))]; if (!r) return;
      svg.select('.guide').attr('x1', x(r.d)).attr('x2', x(r.d)).attr('opacity', 1);
      tipVer(t, el, px, mg.t, P.fFecha(r.d), [['var(--c-forma)', 'Forma (panel)', r.ctl_p == null ? '—' : P.fInt(r.ctl_p)], ['var(--ref)', 'Forma (Intervals)', r.ctl_i == null ? '—' : P.fInt(r.ctl_i)], [null, 'Fatiga panel / Intervals', `${r.atl_p == null ? '—' : P.fInt(r.atl_p)} / ${r.atl_i == null ? '—' : P.fInt(r.atl_i)}`]]);
    });
  });
  dash.draw('intervals_alertas', (el) => {
    const I = dash.data('intervals_cmp').data;
    el.replaceChildren();
    el.hidden = !I || !I.alertas.length;
    if (!el.hidden) for (const [n, txt] of I.alertas) el.append(P.nodo('p', `pe-alerta pe-alerta-${n}`, txt));
  });

  dash.draw('resistencia_nota', (el) => {
    const R = dash.data('resistencia').data || [];
    const ult = R.slice(-8).map((r) => r.dec);
    el.textContent = ult.length ? `Mediana de tus últimas ${ult.length} salidas largas: ${P.f1(d3.median(ult))} %. Si el pulso sube menos de un 5 % para la misma potencia en la segunda mitad, tu base aeróbica aguanta el ritmo; es clave para una carrera de 10–12 h.` : `Aún no hay salidas largas con pulso y potencia en ${P.year()}. Aparecerán aquí tras la primera.`;
  });

  dash.draw('zonas', (el) => {
    const Z = dash.data('zonas_sem'), k = P.metrics.zonas;
    if (Z.status !== 'ok' || !Z.data) return nada(el, 'Sin datos de zonas.');
    const rows = Z.data, nz = ZC[k].length;
    if (!rows.some((r) => r[k].some((v) => v > 0))) return nada(el, P.year() < 2025 ? `No hay datos segundo a segundo de ${P.year()}: solo se descargan desde 2025.` : k === 'zw' ? 'Aún no hay datos de potencia de estas semanas.' : 'Aún no hay datos de pulso de estas semanas.');
    const W = el.clientWidth, H = alto(el, 220), mg = {t: 12, r: 4, b: 24, l: 38};
    const x = d3.scaleBand(rows.map((r) => r.semana), [mg.l, W - mg.r]).padding(0.24);
    const stack = d3.stack().keys(d3.range(nz)).value((r, i) => r[k][i] || 0)(rows);
    const yS = d3.scaleLinear([0, d3.max(rows, (r) => d3.sum(r[k])) || 1], [H - mg.b, mg.t]).nice();
    const svg = svgDe(W, H, 'Horas por semana en cada zona');
    rejilla(svg, yS, yS.ticks(H < 200 ? 3 : 4), mg.l, W - mg.r, (d) => d + ' h');
    svg.append('g').selectAll('g').data(stack).join('g').style('fill', (s) => ZC[k][s.key]).selectAll('rect').data((s) => s).join('rect')
      .attr('x', (d) => x(d.data.semana)).attr('width', x.bandwidth()).attr('y', (d) => yS(d[1])).attr('height', (d) => Math.max(0, yS(d[0]) - yS(d[1]) - (d[1] > d[0] ? 1 : 0)));
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS(0) + 0.5).attr('y2', yS(0) + 0.5).attr('class', 'base');
    ejeX(svg, rows.filter((r, i) => i % (W < 520 ? 3 : 2) === 0), (r) => x(r.semana) + x.bandwidth() / 2, H - 6, (r) => P.fFecha(P.parse(r.semana)));
    el.replaceChildren(svg.node());
    const t = tipDe(el);
    interactivo(svg, t, (px) => {
      const r = rows[Math.floor((px - mg.l) / x.step())];
      if (!r) { t.hidden = true; return; }
      const f = r[k].map((v, i) => v > 0.05 ? [ZC[k][i], ZN[k][i], P.f1(v) + ' h'] : null).filter(Boolean);
      tipVer(t, el, px, mg.t, `Semana del ${P.fFecha(P.parse(r.semana))}`, f.length ? f : [[null, 'Sin registros', null]]);
    });
  });

  dash.draw('zonas_leyenda', (el) => {
    const k = P.metrics.zonas;
    el.replaceChildren(...ZN[k].map((n, i) => { const e = document.createElement('span'); e.style.setProperty('--sw', ZC[k][i]); e.textContent = n; return e; }));
  });

  dash.draw('zonas_nota', (el) => {
    const Z = dash.data('zonas_sem'), k = P.metrics.zonas;
    if (Z.status !== 'ok' || !Z.data) { el.textContent = ''; return; }
    const tot = Array.from({length: ZC[k].length}, (_, i) => d3.sum(Z.data, (r) => r[k][i] || 0)), all = d3.sum(tot);
    if (!all) { el.textContent = ''; return; }
    const baja = (tot[0] + tot[1]) / all, media = (tot[2] || 0) / all, alta = d3.sum(tot.slice(3)) / all;
    const tipo = baja >= 0.75 && alta >= media ? 'polarizado' : media > 0.25 ? 'mucho tiempo en tempo (Z3), la «zona gris»' : 'piramidal';
    el.textContent = `Últimas 12 semanas (${P.fInt(all)} h con ${k === 'zw' ? 'potencia' : 'pulso'}): ${P.fInt(baja * 100)} % suave (Z1–Z2), ${P.fInt(media * 100)} % medio (Z3) y ${P.fInt(alta * 100)} % intenso (Z4+). Reparto ${tipo}.`;
  });

  dash.draw('logros', (tb) => {
    const L = dash.data('logros');
    tb.replaceChildren();
    if (L.status !== 'ok' || !L.data?.length) return filaVacia(tb, 6, 'Aún no hay logros descargados: se van añadiendo en cada actualización.');
    L.data.slice(0, 40).forEach((r, i) => {
      const tr = document.createElement('tr');
      if (i >= 12) tr.className = 'pe-extra';
      const badge = document.createElement('span'); badge.className = 'pe-badge' + (r.kom_rank ? ' kom' : '');
      badge.textContent = r.kom_rank === 1 ? 'KOM' : r.kom_rank ? `Top ${r.kom_rank}` : 'Marca';
      badge.title = r.kom_rank ? `Puesto ${r.kom_rank} en la clasificación` : 'Mejor marca personal';
      const cells = [[P.fDia(P.parse(r.fecha)), 'd'], [r.segmento, 'nm'], [P.f1(r.distancia_m / 1000) + ' km', 'n hm'], [r.pendiente == null ? '' : P.f1(r.pendiente) + ' %', 'n hm'], [fT(r.tiempo_s), 'n']];
      for (const [tx, c] of cells) { const td = document.createElement('td'); if (c) td.className = c; td.textContent = tx; tr.append(td); }
      const td = document.createElement('td'); td.append(badge); tr.append(td);
      tr.title = r.actividad_nombre;
      const act = (dash.data('todas').data || []).find((a) => a.id === r.actividad);
      if (act) P.filaActiva(tr, () => P.fichaActividad(act));
      tr.hidden = i >= 12 && !P.logrosTodos;
      tb.append(tr);
    });
  });

  // ---------- Carreras ----------
  const conPuesto = (c) => c.general != null || c.categoria != null;
  const fCat = (c) => c.categoria != null ? `${c.categoria}º ${c.cat_nombre || ''}`.trim() : '';

  dash.draw('carreras_tiles', (el) => {
    const T = dash.data('carreras_temp'), A = dash.data('carreras_grp');
    el.replaceChildren();
    if (T.status !== 'ok' || !T.data) { el.textContent = '—'; return; }
    const y = P.year(), rs = T.data, ant = (A.data || []).filter((c) => c.fecha.startsWith(String(y - 1)));
    if (!rs.length) return nada(el, `No hay carreras marcadas en ${y}.`);
    const gen = rs.filter((c) => c.general != null), cat = rs.filter((c) => c.categoria != null);
    const mejorG = gen.slice().sort((a, b) => a.general - b.general)[0];
    const mejorC = cat.slice().sort((a, b) => a.categoria - b.categoria)[0];
    const podios = cat.filter((c) => c.categoria <= 3).length, podiosAnt = ant.filter((c) => c.categoria != null && c.categoria <= 3).length;
    const mediana = gen.length ? d3.median(gen, (c) => c.general) : null;
    const medAnt = d3.median(ant.filter((c) => c.general != null), (c) => c.general);
    const dnf = rs.filter((c) => c.dnf).length;
    el.append(
      stat('Carreras', P.fInt(rs.length), '', `${rs.filter(conPuesto).length} con puesto${dnf ? ` · ${dnf} sin terminar` : ''} · ${P.fInt(ant.length)} en ${y - 1}`),
      mejorG ? stat('Mejor puesto en la general', `${mejorG.general}º`, '', `${mejorG.nombre} · ${P.fFecha(P.parse(mejorG.fecha))}`) : stat('Mejor puesto en la general', '—', '', 'Sin puestos anotados'),
      mejorC ? stat('Mejor en categoría', `${mejorC.categoria}º`, mejorC.cat_nombre || '', `${mejorC.nombre} · ${P.fFecha(P.parse(mejorC.fecha))}`) : stat('Mejor en categoría', '—', '', 'Sin puestos de categoría'),
      stat('Podios de categoría', P.fInt(podios), '', `${podiosAnt} en ${y - 1}`, podios > podiosAnt ? 'pe-ok' : ''),
      stat('Puesto medio en la general', mediana != null ? `${P.fInt(mediana)}º` : '—', '', medAnt ? `${P.fInt(medAnt)}º en ${y - 1}` : 'mediana de la temporada', mediana != null && medAnt && mediana < medAnt ? 'pe-ok' : '')
    );
  });

  dash.draw('carreras_graf', (el) => {
    const A = dash.data('carreras_grp');
    if (A.status !== 'ok' || !A.data) return nada(el, '—');
    const rs = A.data.filter(conPuesto).map((c) => ({...c, d: P.parse(c.fecha)})).sort((a, b) => a.d - b.d);
    if (!rs.length) return nada(el, 'Aún no hay puestos anotados en tus carreras.');
    const W = el.clientWidth, H = alto(el, 260), mg = {t: 14, r: 12, b: 24, l: 40};
    const maxP = d3.max(rs, (c) => Math.max(c.general || 1, c.categoria || 1));
    const x = d3.scaleUtc(d3.extent(rs, (c) => c.d), [mg.l + 8, W - mg.r - 8]);
    const yS = d3.scaleLog([1, Math.max(10, maxP * 1.15)], [mg.t, H - mg.b]);
    const ticks = [1, 3, 10, 30, 100, 300, 1000].filter((t) => t <= maxP * 1.15);
    const svg = svgDe(W, H, 'Puestos en la general y en la categoría de cada carrera');
    rejilla(svg, yS, ticks, mg.l, W - mg.r, (d) => d + 'º');
    const anios = d3.utcYear.range(d3.utcYear.floor(rs[0].d), rs[rs.length - 1].d).concat(d3.utcYear.floor(rs[rs.length - 1].d)).filter((d, i, a) => i === 0 || +d !== +a[i - 1]);
    ejeX(svg, anios.filter((d) => x(d) >= mg.l), (d) => Math.max(mg.l + 12, x(d)), H - 6, (d) => d.getUTCFullYear(), 'start');
    const sel = String(P.year());
    const enSel = (c) => c.fecha.startsWith(sel);
    svg.append('g').selectAll('path').data(rs.filter((c) => c.categoria != null)).join('path')
      .attr('d', d3.symbol(d3.symbolDiamond, 46)).attr('transform', (c) => `translate(${x(c.d)},${yS(c.categoria)})`)
      .style('fill', 'var(--m-des)').style('fill-opacity', (c) => enSel(c) ? 1 : 0.35);
    svg.append('g').selectAll('circle').data(rs.filter((c) => c.general != null)).join('circle')
      .attr('cx', (c) => x(c.d)).attr('cy', (c) => yS(c.general)).attr('r', (c) => enSel(c) ? 5 : 3.5)
      .style('fill', (c) => enSel(c) ? 'var(--accent)' : 'var(--ref)').style('fill-opacity', (c) => enSel(c) ? 1 : 0.6);
    el.replaceChildren(svg.node());
    elegirSalida(svg, el, tipDe(el), rs, {mg, H, xr: (c) => x(c.d), abrir: (c) => P.fichaCarrera(c),
      marcas: (c) => [...(c.general != null ? [[yS(c.general), 'var(--accent)']] : []), ...(c.categoria != null ? [[yS(c.categoria), 'var(--m-des)']] : [])],
      campos: (c) => [...(c.general != null ? [['var(--accent)', 'General', `${c.general}º`]] : []), ...(c.categoria != null ? [['var(--m-des)', `Categoría ${c.cat_nombre || ''}`.trim(), `${c.categoria}º`]] : []),
        [null, `${P.fFecha(c.d)} ${c.d.getUTCFullYear()}`, `${P.f1(c.km)} km`]]});
  });

  const fPuesto = (n, tot) => (n == null ? null : `${n}º${tot ? ` de ${tot}` : ''}`);
  // Ficha de una carrera (o vuelta por etapas): datos, clima y comparación con sus ediciones anteriores.
  P.fichaCarrera = (c) => {
    const grupos = dash.data('carreras_grp').data || [];
    const kg = Number(dash.data('perfil').data?.[0]?.peso_kg) || null;
    const C = dash.data('carga_total').data || [];
    const porFecha = new Map(C.map((r) => [r.fecha, r]));
    const cl = c.clima;
    const datos = [['General', fPuesto(c.general, c.general_total) || (c.dnf ? 'No terminada' : null)], ['Categoría', c.categoria != null ? `${fPuesto(c.categoria, c.categoria_total)} ${c.cat_nombre || ''}` : null],
      ['Tiempo', c.tiempo_s ? fT(c.tiempo_s) : null], ['Distancia', `${P.f1(c.km)} km`], ['Desnivel', `${P.fInt(c.desnivel_m)} m`],
      ['Potencia normalizada', c.np ? `${c.np} W${kg ? ` · ${P.f2(c.np / kg)} W/kg` : ''}` : null], ['Intensidad (IF)', c.if != null ? P.f2(c.if) : null],
      ['Carga (TSS)', c.tss != null ? P.fInt(c.tss) : null], ['Pulso medio', c.fc ? `${c.fc} ppm` : null],
      ['Forma y frescura ese día', porFecha.get(c.fecha.slice(0, 10)) ? `${Math.round(porFecha.get(c.fecha.slice(0, 10)).forma)} · ${Math.round(porFecha.get(c.fecha.slice(0, 10)).frescura)}` : null],
      ['Clima', cl ? `${P.f1(cl.temp)} °C (${P.f1(cl.temp_min)}–${P.f1(cl.temp_max)})${cl.lluvia_mm ? ` · ${P.f1(cl.lluvia_mm)} mm de lluvia` : ''}${cl.viento_kmh ? ` · viento ${P.fInt(cl.viento_kmh)} km/h` : ''}` : null]];
    const bloques = [];
    if (c.etapas) {
      const tb = P.nodo('table', 'pe-t pe-t-mini'), th = P.nodo('tr');
      for (const h of ['Etapa', 'Km', 'Tiempo', 'General']) th.append(P.nodo('th', h === 'Etapa' ? '' : 'n', h));
      tb.append(th);
      c.etapas.forEach((e, i) => { const tr = P.nodo('tr'); tr.append(P.nodo('td', null, `${i + 1}. ${P.fFecha(P.parse(e.fecha))}`), P.nodo('td', 'n', P.f1(e.km)), P.nodo('td', 'n', e.tiempo_s ? fT(e.tiempo_s) : ''), P.nodo('td', 'n', fPuesto(e.general) || '—')); tb.append(tr); });
      bloques.push(P.nodo('h3', 'pe-h3', 'Etapas'), tb);
    }
    const eds = P.ediciones(c.nombre, c.fecha, grupos);
    if (eds.length) {
      const tb = P.nodo('table', 'pe-t pe-t-mini'), th = P.nodo('tr');
      for (const h of ['Año', 'Tiempo', 'General', 'NP', 'Forma']) th.append(P.nodo('th', h === 'Año' ? '' : 'n', h));
      tb.append(th);
      for (const e of [c, ...eds]) {
        const f = porFecha.get(e.fecha.slice(0, 10)), tr = P.nodo('tr', e === c ? 'pe-actual' : '');
        tr.append(P.nodo('td', null, e.fecha.slice(0, 4)), P.nodo('td', 'n', e.tiempo_s ? fT(e.tiempo_s) : '—'), P.nodo('td', 'n', e.dnf ? 'DNF' : fPuesto(e.general) || '—'),
          P.nodo('td', 'n', e.np ? `${e.np} W` : '—'), P.nodo('td', 'n', f ? P.fInt(f.forma) : '—'));
        tb.append(tr);
      }
      bloques.push(P.nodo('h3', 'pe-h3', 'Año a año'), tb);
    }
    if (c.desc) bloques.push(P.nodo('p', 'pe-s pe-notas', c.desc));
    const ids = c.etapas ? c.etapas.map((e) => e.id) : [c.id];
    P.ficha({titulo: c.nombre, sub: `${P.dep(c.deporte)} · ${P.fFecha(P.parse(c.fecha))} ${c.fecha.slice(0, 4)}${c.etapas ? ` · ${c.etapas.length} etapas` : ''}`,
      datos, bloques, enlaces: ids.map((id, i) => P.enlaceStrava(id, ids.length > 1 ? `Etapa ${i + 1} en Strava` : 'Ver en Strava'))});
  };

  dash.draw('carreras_tabla', (tb) => {
    const T = dash.data('carreras_temp');
    tb.replaceChildren();
    if (T.status !== 'ok' || !T.data) return;
    if (!T.data.length) return filaVacia(tb, 7, `No hay carreras marcadas en ${P.year()}. En Strava, marca la actividad como «Carrera».`);
    for (const c of T.data) {
      const tr = document.createElement('tr');
      const cells = [[P.fDia(P.parse(c.fecha)), 'd'], [c.nombre, 'nm'], [P.f1(c.km), 'n hm'], [P.fInt(c.desnivel_m), 'n hm'], [c.tiempo_s ? fT(c.tiempo_s) : '', 'n']];
      for (const [tx, cl] of cells) { const td = document.createElement('td'); if (cl) td.className = cl; td.textContent = tx; tr.append(td); }
      const g = document.createElement('td'); g.className = 'n';
      if (c.general != null) { const s = document.createElement('span'); s.className = 'pe-pos'; s.textContent = `${c.general}º`; g.append(s); if (c.general_total) g.append(P.nodo('small', 'pe-tot', `/${c.general_total}`)); }
      else g.textContent = c.dnf ? 'DNF' : '—';
      const k = document.createElement('td');
      if (c.categoria != null) { const b = document.createElement('span'); b.className = 'pe-badge' + (c.categoria <= 3 ? ' kom' : ''); b.textContent = fCat(c); k.append(b); }
      tr.append(g, k);
      if (c.etapas) tr.querySelector('.nm').append(P.nodo('small', 'pe-tot', ` · ${c.etapas.length} etapas`));
      P.filaActiva(tr, () => P.fichaCarrera(c));
      tb.append(tr);
    }
  });

  dash.draw('carreras_nota', (el) => {
    const T = dash.data('carreras_temp');
    const sin = T.status === 'ok' && T.data ? T.data.filter((c) => !conPuesto(c) && !c.dnf).length : 0;
    if (T.status === 'ok' && !(T.data || []).length) { el.textContent = `Aún no hay carreras en ${P.year()}.`; return; }
    el.textContent = sin ? `${sin} ${sin === 1 ? 'carrera no tiene' : 'carreras no tienen'} puesto: escríbelo en la descripción de la actividad en Strava (p. ej. «Pos 14 · 3er M30») y aparecerá en la siguiente actualización.` : '';
  });
}
