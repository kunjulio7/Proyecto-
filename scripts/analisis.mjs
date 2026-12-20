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
export function ritmoSubidas(tiempos, vatios, altitud, distancia) {
  const n = tiempos.length;
  if (n < 2 || [vatios, altitud, distancia].some((x) => !x || x.length !== n)) return null;
  const dt = (i) => (i + 1 < n ? Math.min(tiempos[i + 1] - tiempos[i], 10) : 1);
  let total = 0;
  for (let i = 0; i < n; i++) total += dt(i);
  const acc = [[0, 0], [0, 0]];
  let t = 0, j = 0;
  for (let i = 0; i < n; i++) {
    const d = dt(i), k = t < total / 2 ? 0 : 1;
    t += d;
    if (j < i) j = i;
    while (j < n - 1 && distancia[j] - distancia[i] < 100) j++;
    const dd = distancia[j] - distancia[i];
    if (dd < 80 || (altitud[j] - altitud[i]) / dd < 0.03) continue;
    acc[k][0] += d; acc[k][1] += (Number(vatios[i]) || 0) * d;
  }
  const med = ([s, w]) => (s >= 600 ? Math.round(w / s) : null);
  const out = {s1: med(acc[0]), s2: med(acc[1]), t1: Math.round(acc[0][0]), t2: Math.round(acc[1][0])};
  return out.s1 == null && out.s2 == null ? null : out;
}
