// Cálculos sobre los datos segundo a segundo (streams) de una actividad.

// Duraciones de la curva de potencia, en segundos.
export const DURACIONES = [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600, 5400, 7200, 10800];

// Pasa un stream con tiempos irregulares a un valor por segundo. Los huecos de más
// de 10 s (pausas) cuentan como 0 W, igual que hace Strava con la potencia.
export function porSegundo(tiempos, valores) {
  const n = tiempos.length;
  if (!n || n !== valores.length) return [];
  const total = Math.min(tiempos[n - 1] - tiempos[0] + 1, 6 * 3600 * 4);
  const out = new Float64Array(Math.max(0, total));
  for (let i = 0; i < n; i++) {
    const t0 = tiempos[i] - tiempos[0];
    const t1 = i + 1 < n ? tiempos[i + 1] - tiempos[0] : t0 + 1;
    const v = Number(valores[i]) || 0;
    const tope = t1 - t0 > 10 ? t0 + 1 : t1;
    for (let t = t0; t < tope && t < total; t++) out[t] = v;
  }
  return out;
}

// Potencia normalizada (media móvil de 30 s, media de la 4.ª potencia, raíz 4.ª) y media,
// para las salidas con potenciómetro en las que Strava no da la normalizada.
export function potenciaNormalizada(tiempos, vatios) {
  const s = porSegundo(tiempos, vatios);
  if (s.length < 60) return null;
  let suma = 0, acc = 0, n = 0, total = 0;
  for (let i = 0; i < s.length; i++) {
    suma += s[i]; total += s[i];
    if (i >= 30) suma -= s[i - 30];
    if (i >= 29) { acc += (suma / 30) ** 4; n++; }
  }
  return {np: Math.round((acc / n) ** 0.25), w: Math.round(total / s.length)};
}

// Mejor media de potencia para cada duración.
export function curvaPotencia(tiempos, vatios) {
  const s = porSegundo(tiempos, vatios);
  if (s.length < DURACIONES[0]) return null;
  const pre = new Float64Array(s.length + 1);
  for (let i = 0; i < s.length; i++) pre[i + 1] = pre[i] + s[i];
  const curva = {};
  for (const d of DURACIONES) {
    if (d > s.length) break;
    let best = 0;
    for (let i = d; i <= s.length; i++) { const m = pre[i] - pre[i - d]; if (m > best) best = m; }
    curva[d] = Math.round(best / d);
  }
  return curva;
}

// Segundos pasados en cada zona. `limites` son los mínimos de cada zona (ascendentes).
export function tiempoEnZonas(tiempos, valores, limites) {
  if (!tiempos.length || tiempos.length !== valores.length || !limites?.length) return null;
  const out = new Array(limites.length).fill(0);
  for (let i = 0; i < tiempos.length; i++) {
    const dt = i + 1 < tiempos.length ? Math.min(tiempos[i + 1] - tiempos[i], 10) : 1;
    const v = Number(valores[i]);
    if (!(v > 0) || dt <= 0) continue;
    let z = 0;
    while (z + 1 < limites.length && v >= limites[z + 1]) z++;
    out[z] += dt;
  }
  return out;
}

// Zonas de potencia de Strava (7 zonas, % del FTP): mínimos de cada zona.
export const zonasPotencia = (ftp) => [0, 0.56, 0.76, 0.91, 1.06, 1.21, 1.51].map((p) => Math.round(p * ftp));

// Desacoplamiento aeróbico (Pw:HR): cuánto empeora la relación vatios/pulso de la
// primera a la segunda mitad del tiempo pedaleando. Por debajo de ~5 % indica buena
// base aeróbica. Solo para salidas de 1 h o más con potencia y pulso.
export function desacoplamiento(tiempos, vatios, pulso) {
  const n = tiempos.length;
  if (n < 2 || vatios.length !== n || pulso.length !== n) return null;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const dt = i + 1 < n ? Math.min(tiempos[i + 1] - tiempos[i], 10) : 1;
    const w = Number(vatios[i]), h = Number(pulso[i]);
    if (dt > 0 && w > 0 && h > 40) pts.push([dt, w, h]);
  }
  const total = pts.reduce((s, p) => s + p[0], 0);
  if (total < 3600) return null;
  let acc = 0;
  const mitad = [[0, 0, 0], [0, 0, 0]];
  for (const [dt, w, h] of pts) {
    const k = acc < total / 2 ? 0 : 1;
    mitad[k][0] += dt; mitad[k][1] += w * dt; mitad[k][2] += h * dt;
    acc += dt;
  }
  const ef = mitad.map(([t, w, h]) => (w / t) / (h / t));
  if (!(ef[0] > 0)) return null;
  return Math.round((ef[0] - ef[1]) / ef[0] * 1000) / 10;
}

// Durabilidad: mejor potencia de 5 y 20 min que aún sacas después de haber gastado
// 2.000 y 3.000 kJ en la salida. {kj, k2000: {300, 1200}, k3000: {...}}; solo aparecen
// los umbrales a los que llegas con al menos 5 min de salida por delante.
export function durabilidad(tiempos, vatios) {
  const s = porSegundo(tiempos, vatios);
  if (s.length < 600) return null;
  const pre = new Float64Array(s.length + 1);
  for (let i = 0; i < s.length; i++) pre[i + 1] = pre[i] + s[i];
  const out = {kj: Math.round(pre[s.length] / 1000)};
  const mejor = (desde, d) => {
    if (s.length - desde < d) return null;
    let best = 0;
    for (let i = desde + d; i <= s.length; i++) { const m = pre[i] - pre[i - d]; if (m > best) best = m; }
    return Math.round(best / d);
  };
  for (const kj of [2000, 3000]) {
    let i = 0;
    while (i < s.length && pre[i] < kj * 1000) i++;
    if (pre[i] < kj * 1000 || s.length - i < 300) continue;
    out[`k${kj}`] = {300: mejor(i, 300), 1200: mejor(i, 1200)};
  }
  return out;
}

// Ritmo en las subidas: potencia media en las subidas (pendiente ≥ 3 % medida sobre
// 100 m) de la primera y de la segunda mitad de la salida, por tiempo en movimiento.
// {s1, s2, t1, t2} en W y segundos; null en una mitad con menos de 10 min de subida.
// Ritmo en las subidas, primera mitad frente a segunda (el mismo método que el control
// semanal de los fondos, control-fondos/control.py):
//   - Segundos en movimiento: fuera los huecos de más de 30 s y los ratos casi parado sin
//     pedalear. Las mitades se cortan por tiempo en movimiento.
//   - «Subiendo»: pendiente de más del 3 % (±30 s), más de 100 W y pulso (media de 30 s),
//     sin contar los primeros 15 min.
//   - s = vatios medios subiendo, h = pulso medio subiendo, t = segundos subiendo.
//   - Una mitad con menos de 20 min de subida no es comparable (null).
export const SIM_V = 2;
export function ritmoSubidas(tiempos, vatios, altitud, distancia, pulso) {
  const n = tiempos.length;
  if (n < 2 || [vatios, altitud, distancia].some((x) => !x || x.length !== n)) return null;
  const conFc = Array.isArray(pulso) && pulso.length === n;
  const W = [], F = [], A = [], D = [];
  for (let i = 1; i < n; i++) {
    const dt = tiempos[i] - tiempos[i - 1];
    const vel = dt > 0 ? (distancia[i] - distancia[i - 1]) / dt : 0;
    const w = Number(vatios[i]) || 0;
    if (dt > 30 || (vel < 0.5 && !w)) continue;
    for (let k = 0; k < Math.floor(dt); k++) { W.push(w); F.push(conFc ? Number(pulso[i]) || 0 : 0); A.push(altitud[i]); D.push(distancia[i]); }
  }
  const m = W.length;
  if (m < 1800) return null;
  const movil = (xs) => { const out = new Float64Array(xs.length); let s = 0; for (let i = 0; i < xs.length; i++) { s += xs[i]; if (i >= 30) s -= xs[i - 30]; out[i] = s / Math.min(i + 1, 30); } return out; };
  const p30 = movil(W), f30 = movil(F);
  const mitad = Math.floor(m / 2), acc = [[0, 0, 0], [0, 0, 0]];
  for (let i = 900; i < m; i++) {
    const a = Math.max(0, i - 30), b = Math.min(m - 1, i + 30), dd = D[b] - D[a];
    const pend = dd > 20 ? (A[b] - A[a]) / dd * 100 : 0;
    if (pend > 3 && p30[i] > 100 && (!conFc || f30[i] > 60)) { const k = i < mitad ? 0 : 1; acc[k][0]++; acc[k][1] += p30[i]; acc[k][2] += f30[i]; }
  }
  const med = ([s, w]) => (s >= 1200 ? Math.round(w / s) : null);
  const fc = ([s, , h]) => (conFc && s >= 1200 ? Math.round(h / s) : null);
  const out = {s1: med(acc[0]), s2: med(acc[1]), h1: fc(acc[0]), h2: fc(acc[1]), t1: acc[0][0], t2: acc[1][0]};
  return out.s1 == null && out.s2 == null ? null : out;
}
