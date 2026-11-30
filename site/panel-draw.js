// Dibujos del panel: cada función rellena un elemento con data-draw.

{
  const P = window.pe;
  const dash1 = (el) => { el.textContent = '—'; };
  const rowOf = (m) => { const p = dash.data('progreso'); return p.status === 'ok' && p.data ? p.data.find((r) => r.metrica === m) : null; };
  const res = () => { const r = dash.data('resumen'); return r.status === 'ok' && r.data ? r.data[0] : null; };

  dash.draw('t_km', (el) => { const r = res(); r ? el.textContent = P.fInt(r.km) : dash1(el); });
  dash.draw('t_des', (el) => { const r = res(); r ? el.textContent = P.fInt(r.desnivel_m) : dash1(el); });
  dash.draw('t_anio', (el) => { el.textContent = String(P.year()); });
  dash.draw('t_pct', (el) => { const r = rowOf('km'); r ? el.textContent = P.fInt(r.pct) : dash1(el); });
  dash.draw('t_proy', (el) => { const r = rowOf('km'); r ? el.textContent = P.fInt(r.proyeccion) : dash1(el); });

  dash.draw('kpi', (el) => {
    const m = el.dataset.metric, r = rowOf(m), u = P.UNIT[m];
    el.replaceChildren();
    const k = document.createElement('p'); k.className = 'pe-k'; k.textContent = el.dataset.name; el.append(k);
    if (!r) { const v = document.createElement('p'); v.className = 'pe-v'; v.textContent = '—'; el.append(v); return; }
    const v = document.createElement('p'); v.className = 'pe-v';
    const num = document.createElement('span'); num.textContent = P.fInt(r.actual);
    num.dataset.source = 'progreso'; num.dataset.where = 'metrica=' + m; num.dataset.field = 'actual';
    v.append(num);
    if (u) { const s = document.createElement('small'); s.textContent = u; v.append(s); }
    el.append(v);
    const bar = document.createElement('div'); bar.className = 'pe-bar';
    const ahead = r.pct >= r.esperado_pct;
    bar.style.setProperty('--pe-c', ahead ? 'var(--color-ok)' : 'var(--color-warn)');
    const fill = document.createElement('i'); fill.style.width = Math.min(100, r.pct) + '%';
    const mark = document.createElement('u'); mark.style.left = `calc(${Math.min(100, r.esperado_pct)}% - 1px)`; mark.title = 'Donde deberías estar hoy';
    bar.append(fill, mark); el.append(bar);
    const s1 = document.createElement('p'); s1.className = 'pe-s';
    const b1 = document.createElement('b'); b1.textContent = P.fInt(r.pct) + ' %'; b1.dataset.source = 'progreso'; b1.dataset.where = 'metrica=' + m; b1.dataset.field = 'pct';
    const b2 = document.createElement('b'); b2.textContent = P.fInt(r.meta) + (u ? ' ' + u : '');
    s1.append(b1, ' de ', b2, ' · ');
    const diff = r.pct - r.esperado_pct;
    const t = document.createElement('span'); t.className = ahead ? 'pe-ok' : 'pe-bad';
    t.textContent = (diff >= 0 ? '+' : '−') + Math.abs(diff) + ' pts vs. calendario';
    s1.append(t); el.append(s1);
    const s2 = document.createElement('p'); s2.className = 'pe-s';
    const b3 = document.createElement('b'); b3.textContent = P.fInt(r.proyeccion) + (u ? ' ' + u : '');
    b3.dataset.source = 'progreso'; b3.dataset.where = 'metrica=' + m; b3.dataset.field = 'proyeccion';
    s2.append('Proyección: ', b3);
    if (r.por_semana > 0 && r.actual < r.meta) {
      const b4 = document.createElement('b'); b4.textContent = P.fInt(r.por_semana) + (u ? ' ' + u : '') + '/sem';
      b4.dataset.source = 'progreso'; b4.dataset.where = 'metrica=' + m; b4.dataset.field = 'por_semana';
      s2.append(' · faltan ', b4);
    } else if (r.actual >= r.meta) s2.append(' · objetivo cumplido');
    el.append(s2);
    const C = dash.data('comparativa');
    const cm = C.status === 'ok' && C.data ? C.data.find((x) => x.metrica === m) : null;
    if (cm && cm.dif_pct !== null) {
      const s3 = document.createElement('p'); s3.className = 'pe-cmp ' + (cm.dif_pct >= 0 ? 'pe-ok' : 'pe-bad');
      s3.textContent = `${cm.dif_pct >= 0 ? '+' : '−'}${Math.abs(cm.dif_pct)} % vs ${cm.anio_anterior} a esta fecha (${P.fInt(cm.anterior)}${u ? ' ' + u : ''})`;
      el.append(s3);
    }
  });

  dash.draw('acum', (el) => {
    const A = dash.data('actividades'), m = P.metric, r = rowOf(m);
    if (A.status !== 'ok' || !r) { el.textContent = A.status === 'error' ? 'No se han podido cargar las actividades.' : '—'; return; }
    const y = P.year(), x0 = new Date(Date.UTC(y, 0, 1)), x1 = new Date(Date.UTC(y + 1, 0, 1));
    const rows = A.data.map((a) => ({d: P.parse(a.fecha), v: +a[m] || 0})).filter((a) => a.d >= x0 && a.d < x1).sort((a, b) => a.d - b.d);
    let c = 0; const pts = [{d: x0, v: 0}];
    for (const a of rows) { c += a.v; pts.push({d: a.d, v: c, inc: a.v}); }
    const now = new Date(), xe = now < x1 ? now : x1;
    pts.push({d: xe, v: c});
    const W = el.clientWidth, H = Math.max(300, Math.min(380, W * 0.5)), mg = {t: 26, r: 16, b: 26, l: 52};
    const top = Math.max(r.meta, r.proyeccion, c) * 1.05;
    const x = d3.scaleUtc([x0, x1], [mg.l, W - mg.r]), yS = d3.scaleLinear([0, top], [H - mg.b, mg.t]).nice();
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', `Acumulado de ${m} en ${y} frente al objetivo de ${r.meta}`);
    const yt = yS.ticks(W < 520 ? 4 : 6);
    svg.append('g').selectAll('line').data(yt).join('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS).attr('y2', yS).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(yt).join('text').attr('x', mg.l - 8).attr('y', (d) => yS(d) + 4).attr('text-anchor', 'end').text((d) => d >= 10000 ? P.fInt(d / 1000) + 'k' : P.fInt(d));
    const months = d3.utcMonth.range(x0, x1).filter((d, i) => W >= 520 || i % 2 === 0);
    svg.append('g').selectAll('text').data(months).join('text').attr('x', (d) => x(d) + 2).attr('y', H - 6).text((d) => ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getUTCMonth()]);
    const area = d3.area().x((d) => x(d.d)).y0(yS(0)).y1((d) => yS(d.v)).curve(d3.curveStepAfter);
    svg.append('path').attr('d', area(pts)).style('fill', dash.colors[0]).style('fill-opacity', 0.18);
    svg.append('path').attr('d', d3.line().x((d) => x(d.d)).y((d) => yS(d.v)).curve(d3.curveStepAfter)(pts)).style('fill', 'none').style('stroke', dash.colors[0]).style('stroke-width', 2.5);
    svg.append('line').attr('x1', x(x0)).attr('y1', yS(0)).attr('x2', x(x1)).attr('y2', yS(r.meta)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '5 4').style('stroke-width', 1.5);
    if (now < x1) svg.append('line').attr('x1', x(xe)).attr('y1', yS(c)).attr('x2', x(x1)).attr('y2', yS(r.proyeccion)).style('stroke', dash.colors[0]).style('stroke-dasharray', '2 4').style('stroke-width', 2);
    const u = P.UNIT[m];
    svg.append('text').attr('class', 'lbl halo').attr('x', W - mg.r).attr('y', yS(r.meta) - 8).attr('text-anchor', 'end').text(`Objetivo ${P.fInt(r.meta)} ${u}`);
    svg.append('circle').attr('cx', x(xe)).attr('cy', yS(c)).attr('r', 4.5).style('fill', dash.colors[0]);
    const lx = x(xe), anchor = lx > W - 140 ? 'end' : 'start';
    svg.append('text').attr('class', 'lbl halo').attr('x', lx + (anchor === 'end' ? -10 : 10)).attr('y', yS(c) + 18).attr('text-anchor', anchor).text(`${P.fInt(c)} ${u}`);
    el.replaceChildren(svg.node());
    const tip = document.createElement('div'); tip.className = 'pe-tip'; tip.hidden = true; el.append(tip);
    const bis = d3.bisector((d) => d.d).right;
    svg.on('pointermove', (ev) => {
      const [px] = d3.pointer(ev); const d = x.invert(px); const i = Math.max(0, bis(pts, d) - 1); const p = pts[i];
      if (!p) return;
      tip.hidden = false;
      const esperado = r.meta * Math.max(0, Math.min(1, (d - x0) / (x1 - x0)));
      tip.textContent = `${P.fFecha(d)}: ${P.fInt(p.v)} ${u} · ritmo objetivo ${P.fInt(esperado)} ${u}`;
      tip.style.left = Math.min(Math.max(0, px - 90), W - 240) + 'px'; tip.style.top = '0px';
    }).on('pointerleave', () => { tip.hidden = true; });
  });

  dash.draw('semanas', (el) => {
    const A = dash.data('actividades');
    if (A.status !== 'ok') { el.textContent = A.status === 'error' ? 'No se han podido cargar las actividades.' : '—'; return; }
    const y = P.year(), x0 = d3.utcMonday.floor(new Date(Date.UTC(y, 0, 1))), x1 = new Date(Date.UTC(y + 1, 0, 1));
    const weeks = d3.utcMonday.range(x0, x1);
    const sports = P.ORDER.filter((s) => A.data.some((a) => a.deporte === s)).concat([...new Set(A.data.map((a) => a.deporte))].filter((s) => !P.ORDER.includes(s)));
    const by = new Map(weeks.map((w) => [+w, Object.fromEntries(sports.map((s) => [s, 0]))]));
    for (const a of A.data) { const w = +d3.utcMonday.floor(P.parse(a.fecha)); if (by.has(w)) by.get(w)[a.deporte] += +a.horas || 0; }
    const data = weeks.map((w) => ({w, ...by.get(+w)}));
    const stack = d3.stack().keys(sports)(data);
    const W = el.clientWidth, H = 220, mg = {t: 10, r: 8, b: 24, l: 34};
    const x = d3.scaleBand(weeks.map((w) => +w), [mg.l, W - mg.r]).padding(0.18);
    const yMax = d3.max(data, (d) => d3.sum(sports, (s) => d[s])) || 1;
    const yS = d3.scaleLinear([0, yMax], [H - mg.b, mg.t]).nice();
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Horas de entrenamiento por semana, apiladas por disciplina');
    svg.append('g').selectAll('line').data(yS.ticks(4)).join('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS).attr('y2', yS).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(yS.ticks(4)).join('text').attr('x', mg.l - 6).attr('y', (d) => yS(d) + 4).attr('text-anchor', 'end').text((d) => d + ' h');
    svg.append('g').selectAll('g').data(stack).join('g').style('fill', (s) => P.colOf(s.key)).selectAll('rect').data((s) => s).join('rect')
      .attr('x', (d) => x(+d.data.w)).attr('width', x.bandwidth()).attr('y', (d) => yS(d[1])).attr('height', (d) => Math.max(0, yS(d[0]) - yS(d[1])));
    const months = d3.utcMonth.range(new Date(Date.UTC(y, 0, 1)), x1).filter((d, i) => W >= 520 || i % 2 === 0);
    svg.append('g').selectAll('text').data(months).join('text').attr('x', (d) => (x(+d3.utcMonday.ceil(d)) ?? 0)).attr('y', H - 6).text((d) => ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getUTCMonth()]);
    el.replaceChildren(svg.node());
    const tip = document.createElement('div'); tip.className = 'pe-tip'; tip.hidden = true; el.append(tip);
    svg.on('pointermove', (ev) => {
      const [px] = d3.pointer(ev); const i = Math.floor((px - mg.l) / x.step()); const d = data[i];
      if (!d) { tip.hidden = true; return; }
      const parts = sports.filter((s) => d[s] > 0).map((s) => `${P.dep(s)} ${P.f1(d[s])} h`);
      tip.hidden = false;
      tip.textContent = `Semana del ${P.fFecha(d.w)}: ${P.f1(d3.sum(sports, (s) => d[s]))} h${parts.length ? ' · ' + parts.join(' · ') : ''}`;
      tip.style.left = Math.min(Math.max(0, px - 100), Math.max(0, W - 320)) + 'px'; tip.style.top = '0px';
    }).on('pointerleave', () => { tip.hidden = true; });
  });

  dash.draw('leyenda', (el) => {
    const A = dash.data('actividades');
    el.replaceChildren();
    if (A.status !== 'ok') return;
    const sp = P.ORDER.filter((s) => A.data.some((a) => a.deporte === s)).concat([...new Set(A.data.map((a) => a.deporte))].filter((s) => !P.ORDER.includes(s)));
    for (const s of sp) { const e = document.createElement('span'); e.style.setProperty('--sw', P.colOf(s)); e.textContent = P.dep(s); el.append(e); }
  });

  dash.draw('por_deporte', (tb) => {
    const D = dash.data('por_deporte');
    tb.replaceChildren();
    if (D.status !== 'ok' || !D.data) return;
    for (const r of D.data) {
      const tr = document.createElement('tr');
      const td0 = document.createElement('td'); const sw = document.createElement('span');
      sw.style.cssText = `display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:8px;background:${P.colOf(r.tipo)}`;
      td0.append(sw, r.deporte); tr.append(td0);
      for (const k of ['actividades', 'km', 'desnivel_m', 'horas']) { const td = document.createElement('td'); td.className = 'n'; td.textContent = P.fInt(r[k]); tr.append(td); }
      tr.dataset.key = r.deporte;
      tb.append(tr);
    }
  });

  dash.draw('mejores', (el) => {
    const B = dash.data('mejores');
    el.replaceChildren();
    if (B.status !== 'ok' || !B.data) { el.textContent = '—'; return; }
    const items = [['larga', 'Salida más larga', 'km', P.f1], ['desnivel', 'Más desnivel', 'm', P.fInt], ['np', 'Mayor potencia normalizada', 'W', P.fInt], ['rapida', 'Más rápida (+50 km)', 'km/h', P.f1], ['esfuerzo', 'Mayor esfuerzo relativo', '', P.fInt]];
    for (const [t, name, u, fmt] of items) {
      const best = B.data.find((r) => r.tipo === t);
      const c = document.createElement('div');
      const k = document.createElement('p'); k.className = 'pe-k'; k.textContent = name;
      const v = document.createElement('p'); v.className = 'pe-v'; v.style.fontSize = '26px';
      const s = document.createElement('p'); s.className = 'pe-s';
      if (best) {
        const n = document.createElement('span'); n.textContent = fmt(best.valor);
        v.append(n);
        if (u) { const sm = document.createElement('small'); sm.textContent = u; v.append(sm); }
        s.textContent = `${best.nombre} · ${P.dep(best.deporte)} · ${P.fFecha(P.parse(best.fecha))}`;
      } else { v.textContent = '—'; s.textContent = 'Sin datos'; }
      c.append(k, v, s); el.append(c);
    }
  });

  dash.draw('cal', (el) => {
    const A = dash.data('actividades');
    if (A.status !== 'ok') { el.textContent = '—'; return; }
    const y = P.year(), d0 = new Date(Date.UTC(y, 0, 1)), d1 = new Date(Date.UTC(y + 1, 0, 1));
    const days = d3.utcDay.range(d0, d1), w0 = d3.utcMonday.floor(d0);
    const h = new Map();
    for (const a of A.data) { const k = +d3.utcDay.floor(P.parse(a.fecha)); h.set(k, (h.get(k) || 0) + (+a.horas || 0)); }
    const W = el.clientWidth, L = 26, cs = Math.max(4, Math.min(16, Math.floor((W - L) / 54))), gap = cs > 8 ? 2 : 1, H = 7 * cs + 22;
    const wk = (d) => Math.round((d3.utcMonday.floor(d) - w0) / (7 * 864e5)), dw = (d) => (d.getUTCDay() + 6) % 7;
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', `Calendario de días entrenados en ${y}`);
    svg.append('g').selectAll('text').data(['L', 'X', 'V']).join('text').attr('x', 0).attr('y', (d, i) => 18 + (i * 2) * cs + cs - 2).text((d) => d);
    const today = new Date();
    svg.append('g').selectAll('rect').data(days).join('rect')
      .attr('x', (d) => L + wk(d) * cs).attr('y', (d) => 16 + dw(d) * cs).attr('width', cs - gap).attr('height', cs - gap).attr('rx', 2)
      .style('fill', (d) => (h.get(+d) ? dash.colors[0] : 'var(--cds-chart-grid)'))
      .style('fill-opacity', (d) => { const v = h.get(+d); return v ? Math.min(1, 0.3 + v / 5) : (d > today ? 0.35 : 1); })
      .append('title').text((d) => `${P.fFecha(d)}: ${h.get(+d) ? P.f1(h.get(+d)) + ' h' : 'descanso'}`);
    svg.append('g').selectAll('text').data(d3.utcMonth.range(d0, d1)).join('text').attr('x', (d) => L + wk(d) * cs).attr('y', 11).text((d) => ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getUTCMonth()]).style('display', (d, i) => (cs < 9 && i % 2) ? 'none' : null);
    el.replaceChildren(svg.node());
  });

  dash.draw('recientes', (tb) => {
    const A = dash.data('actividades');
    tb.replaceChildren();
    if (A.status !== 'ok') return;
    const rows = [...A.data].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 10);
    for (const r of rows) {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      const cells = [[P.fDia(P.parse(r.fecha)), ''], [r.nombre, 'nm'], [P.dep(r.deporte), 'hm'], [P.f1(r.km), 'n'], [P.fInt(r.desnivel_m), 'n'], [P.f2(r.horas), 'n hm'], [r.fc == null ? '' : P.fInt(r.fc), 'n hm'], [r.w == null ? '' : P.fInt(r.w), 'n hm'], [r.esfuerzo == null ? '' : P.fInt(r.esfuerzo), 'n hm']];
      for (const [t, c] of cells) { const td = document.createElement('td'); if (c) td.className = c; td.textContent = t; tr.append(td); }
      tb.append(tr);
    }
  });

  dash.draw('material', (el) => {
    const G = dash.data('material');
    el.replaceChildren();
    if (G.status !== 'ok') { el.textContent = '—'; return; }
    const act = G.data.filter((g) => !g.retirado).sort((a, b) => b.km - a.km);
    const max = d3.max(act, (g) => g.km) || 1;
    for (const g of act) {
      const li = document.createElement('div'); li.className = 'pe-li';
      const n = document.createElement('span'); n.textContent = `${g.nombre} · ${g.tipo.toLowerCase()}`;
      const v = document.createElement('b'); v.textContent = P.fInt(g.km) + ' km';
      v.dataset.source = 'material'; v.dataset.field = 'km'; v.dataset.where = 'id=' + g.id;
      const bar = document.createElement('div'); bar.className = 'pe-bar';
      bar.style.setProperty('--pe-c', g.tipo === 'Bici' ? dash.colors[0] : dash.colors[4 % dash.colors.length]);
      const i = document.createElement('i'); i.style.width = Math.max(1, g.km / max * 100) + '%'; bar.append(i);
      li.append(n, v, bar); el.append(li);
    }
  });

  dash.draw('racha', (el) => { const R = dash.data('racha'); R.status === 'ok' && R.data[0] ? el.textContent = P.fInt(R.data[0].semanas) : el.textContent = '—'; });
  dash.draw('racha_ini', (el) => { const R = dash.data('racha'); R.status === 'ok' && R.data[0] ? el.textContent = `${P.fFecha(P.parse(R.data[0].desde + 'T00:00:00'))} de ${R.data[0].desde.slice(0, 4)}` : el.textContent = '—'; });
  dash.draw('racha_n', (el) => { const R = dash.data('racha'); R.status === 'ok' && R.data[0] ? el.textContent = P.fInt(R.data[0].actividades) : el.textContent = '—'; });
  dash.draw('km28', (el) => { const r = res(); r ? el.textContent = P.fInt(r.km_28d) : el.textContent = '—'; });
  dash.draw('km28cmp', (el) => {
    const r = res(); el.replaceChildren();
    if (!r) { el.textContent = '—'; return; }
    const d = r.km_28d - r.km_28d_prev;
    const s = document.createElement('span'); s.className = d >= 0 ? 'pe-ok' : 'pe-bad';
    s.textContent = (d >= 0 ? '+' : '−') + P.fInt(Math.abs(d)) + ' km';
    const b = document.createElement('b'); b.textContent = P.fInt(r.km_28d_prev) + ' km'; b.dataset.source = 'resumen'; b.dataset.field = 'km_28d_prev'; b.dataset.row = '0';
    el.append(s, ' frente a las 4 semanas anteriores (', b, ')');
  });
  dash.draw('ftp', (el) => { const Z = dash.data('zonas'); Z.status === 'ok' && Z.data[0]?.ftp ? el.textContent = P.fInt(Z.data[0].ftp) : el.textContent = '—'; });
  dash.draw('wkg', (el) => { const w = dash.data('wkg'); w.status === 'ok' && w.data != null ? el.textContent = P.f2(w.data) : el.textContent = '—'; });

  const nada = (el, msg) => { el.replaceChildren(); el.textContent = msg; };
  const tip = (el) => { const t = document.createElement('div'); t.className = 'pe-tip'; t.hidden = true; el.append(t); return t; };
  const corto = (v) => v >= 10000 ? P.fInt(v / 1000) + 'k' : P.fInt(v);

  dash.draw('historial', (el) => {
    const D = dash.data('por_anio'), m = P.metrics.historial, u = P.UNIT[m];
    if (D.status !== 'ok' || !D.data || !D.data.length) return nada(el, '—');
    const rows = D.data, W = el.clientWidth, H = 230, mg = {t: 22, r: 8, b: 24, l: 8};
    const x = d3.scaleBand(rows.map((r) => r.anio), [mg.l, W - mg.r]).padding(0.25);
    const yS = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r[m], r[m + '_proy'] || 0)) || 1], [H - mg.b, mg.t]);
    const sel = P.year();
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Total de cada temporada');
    svg.append('g').selectAll('rect').data(rows.filter((r) => r[m + '_proy'])).join('rect')
      .attr('x', (r) => x(r.anio)).attr('width', x.bandwidth()).attr('y', (r) => yS(r[m + '_proy'])).attr('height', (r) => yS(0) - yS(r[m + '_proy']))
      .style('fill', dash.colors[0]).style('fill-opacity', 0.18);
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (r) => x(r.anio)).attr('width', x.bandwidth()).attr('y', (r) => yS(r[m])).attr('height', (r) => yS(0) - yS(r[m])).attr('rx', 2)
      .style('fill', (r) => r.anio === sel ? dash.colors[0] : 'var(--cds-chart-reference)').style('fill-opacity', (r) => r.anio === sel ? 1 : 0.45);
    const small = x.bandwidth() < 34;
    svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'halo').attr('x', (r) => x(r.anio) + x.bandwidth() / 2)
      .attr('y', (r) => yS(Math.max(r[m], r[m + '_proy'] || 0)) - 6).attr('text-anchor', 'middle').text((r) => small ? '' : corto(r[m]));
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (r) => x(r.anio) + x.bandwidth() / 2).attr('y', H - 6).attr('text-anchor', 'middle')
      .text((r, i) => (small && i % 2 && r.anio !== sel) ? '' : (small ? "'" + String(r.anio).slice(2) : r.anio));
    el.replaceChildren(svg.node());
    const t = tip(el);
    svg.on('pointermove', (ev) => {
      const [px] = d3.pointer(ev); const i = Math.floor((px - mg.l) / x.step()); const r = rows[i];
      if (!r) { t.hidden = true; return; }
      t.hidden = false;
      t.textContent = `${r.anio}: ${P.fInt(r[m])} ${u} · ${r.actividades} act.` + (r[m + '_proy'] ? ` · proyección ${P.fInt(r[m + '_proy'])} ${u}` : '');
      t.style.left = Math.min(Math.max(0, px - 90), Math.max(0, W - 280)) + 'px'; t.style.top = '0px';
    }).on('pointerleave', () => { t.hidden = true; });
  });

  dash.draw('mes_a', (el) => { el.textContent = String(P.year()); });
  dash.draw('mes_b', (el) => { el.textContent = String(P.year() - 1); });

  dash.draw('meses', (el) => {
    const D = dash.data('por_mes'), m = P.metrics.meses, u = P.UNIT[m];
    if (D.status !== 'ok' || !D.data) return nada(el, '—');
    const rows = D.data, W = el.clientWidth, H = 230, mg = {t: 10, r: 8, b: 24, l: 40};
    const x0 = d3.scaleBand(rows.map((r) => r.mes), [mg.l, W - mg.r]).paddingInner(0.22);
    const x1 = d3.scaleBand(['ant', 'act'], [0, x0.bandwidth()]).padding(0.06);
    const yS = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r[m], r[m + '_ant'])) || 1], [H - mg.b, mg.t]).nice();
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Total de cada mes frente al año anterior');
    svg.append('g').selectAll('line').data(yS.ticks(4)).join('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', yS).attr('y2', yS).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(yS.ticks(4)).join('text').attr('x', mg.l - 6).attr('y', (d) => yS(d) + 4).attr('text-anchor', 'end').text(corto);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x0(r.mes)},0)`);
    g.append('rect').attr('x', x1('ant')).attr('width', x1.bandwidth()).attr('y', (r) => yS(r[m + '_ant'])).attr('height', (r) => yS(0) - yS(r[m + '_ant']))
      .style('fill', 'var(--cds-chart-reference)').style('fill-opacity', 0.45);
    g.append('rect').attr('x', x1('act')).attr('width', x1.bandwidth()).attr('y', (r) => yS(r[m])).attr('height', (r) => yS(0) - yS(r[m])).style('fill', dash.colors[0]);
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (r) => x0(r.mes) + x0.bandwidth() / 2).attr('y', H - 6).attr('text-anchor', 'middle')
      .text((r) => W < 520 ? P.MES[r.mes - 1][0].toUpperCase() : P.MES[r.mes - 1]);
    el.replaceChildren(svg.node());
    const t = tip(el), y = P.year();
    svg.on('pointermove', (ev) => {
      const [px] = d3.pointer(ev); const i = Math.floor((px - mg.l) / x0.step()); const r = rows[i];
      if (!r) { t.hidden = true; return; }
      t.hidden = false;
      t.textContent = `${P.MES[r.mes - 1]}: ${y} ${P.fInt(r[m])} ${u} · ${y - 1} ${P.fInt(r[m + '_ant'])} ${u}`;
      t.style.left = Math.min(Math.max(0, px - 90), Math.max(0, W - 280)) + 'px'; t.style.top = '0px';
    }).on('pointerleave', () => { t.hidden = true; });
  });

  dash.draw('bicis', (el) => {
    const B = dash.data('bicis');
    el.replaceChildren();
    if (B.status !== 'ok' || !B.data || !B.data.length) { el.textContent = 'Sin salidas en bici esta temporada.'; return; }
    const max = d3.max(B.data, (g) => g.km) || 1;
    for (const g of B.data) {
      const li = document.createElement('div'); li.className = 'pe-li';
      const n = document.createElement('span'); n.textContent = `${g.nombre} · ${g.salidas} salidas`;
      const v = document.createElement('b'); v.textContent = P.fInt(g.km) + ' km';
      const bar = document.createElement('div'); bar.className = 'pe-bar'; bar.style.setProperty('--pe-c', dash.colors[0]);
      const i = document.createElement('i'); i.style.width = Math.max(1, g.km / max * 100) + '%'; bar.append(i);
      li.append(n, v, bar); el.append(li);
    }
  });
}
