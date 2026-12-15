// Parte del tiempo en «Hoy» (Open-Meteo, sin clave). El lugar llega dentro de los datos
// cifrados (plan/lugar.cifrado), no está escrito en el código público.
(() => {
  const P = window.pe || (window.pe = {});
  const CIELO = [[0, 'Despejado'], [1, 'Casi despejado'], [2, 'Nubes y claros'], [3, 'Cubierto'], [45, 'Niebla'], [51, 'Llovizna'],
    [61, 'Lluvia débil'], [63, 'Lluvia'], [65, 'Lluvia fuerte'], [66, 'Lluvia helada'], [71, 'Nieve'], [80, 'Chubascos'], [82, 'Chubascos fuertes'], [85, 'Nieve'], [95, 'Tormenta']];
  P.cielo = (c) => { let t = 'Variable'; for (const [n, s] of CIELO) if (c >= n) t = s; return t; };

  // Resumen de un día a partir de la respuesta de Open-Meteo (horas en hora local).
  P.resumenTiempo = (j, dia) => {
    const iD = j.daily.time.indexOf(dia);
    if (iD < 0) return null;
    const D = (k) => j.daily[k][iD];
    const horas = j.hourly.time.map((t, i) => ({h: +t.slice(11, 13), dia: t.slice(0, 10), temp: j.hourly.temperature_2m[i], lluvia: j.hourly.precipitation_probability[i] ?? 0,
      mm: j.hourly.precipitation[i] ?? 0, viento: j.hourly.wind_speed_10m[i], rachas: j.hourly.wind_gusts_10m[i], cielo: j.hourly.weather_code[i]})).filter((x) => x.dia === dia);
    const sale = +D('sunrise').slice(11, 13) + 1, pone = +D('sunset').slice(11, 13);
    // Mejor franja de 3 h con luz: la más seca y, a igualdad, la más templada y con menos viento.
    let mejor = null;
    for (let h = sale; h + 3 <= pone; h++) {
      const v = horas.filter((x) => x.h >= h && x.h < h + 3);
      if (v.length < 3) continue;
      const nota = -Math.max(...v.map((x) => x.lluvia)) * 1.5 + v.reduce((s, x) => s + x.temp, 0) / 3 * 2 - Math.max(...v.map((x) => x.rachas)) * 0.3;
      if (!mejor || nota > mejor.nota) mejor = {desde: h, hasta: h + 3, nota};
    }
    const avisos = [];
    if (D('wind_gusts_10m_max') >= 50) avisos.push(`Rachas de hasta ${Math.round(D('wind_gusts_10m_max'))} km/h: ojo en bajadas y zonas abiertas.`);
    if (D('precipitation_probability_max') >= 60) avisos.push('Lluvia probable: ten pensado el plan B en rodillo.');
    if (D('temperature_2m_min') <= 3) avisos.push('Frío a primera hora: posible hielo en sombras. Mejor salir a media mañana.');
    if (D('temperature_2m_max') >= 30) avisos.push('Calor: sal temprano y lleva más bebida y sales.');
    return {cielo: P.cielo(D('weather_code')), min: D('temperature_2m_min'), max: D('temperature_2m_max'), lluvia: D('precipitation_probability_max') ?? 0,
      viento: D('wind_speed_10m_max'), rachas: D('wind_gusts_10m_max'), luz: [D('sunrise').slice(11, 16), D('sunset').slice(11, 16)],
      franjas: horas.filter((x) => x.h >= 8 && x.h <= 18 && x.h % 2 === 0), mejor, avisos};
  };

  const MIN30 = 30 * 60e3, cache = new Map();
  async function pedir(l) {
    const k = `${l.lat},${l.lon}`, c = cache.get(k);
    if (c && Date.now() - c.t < MIN30) return c.j;
    const q = new URLSearchParams({latitude: l.lat, longitude: l.lon, timezone: 'Europe/Madrid', forecast_days: '2',
      hourly: 'temperature_2m,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,weather_code',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset'});
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    cache.set(k, {t: Date.now(), j});
    return j;
  }

  const g = (x) => `${Math.round(x)}°`;
  function pintar(caja, l, j, hoy, manana) {
    caja.replaceChildren();
    const R = P.resumenTiempo(j, hoy);
    if (!R) { caja.append(P.nodo('p', 'pe-s', 'Sin parte del tiempo para hoy.')); return; }
    caja.append(P.nodo('p', 'pe-tiempo-t', `Tiempo en ${l.nombre}`));
    caja.append(P.nodo('p', 'pe-hoy-l', `${R.cielo} · ${g(R.min)} a ${g(R.max)} · lluvia ${Math.round(R.lluvia)} %`));
    caja.append(P.nodo('p', 'pe-s', `Viento hasta ${Math.round(R.viento)} km/h (rachas ${Math.round(R.rachas)}) · luz de ${R.luz[0]} a ${R.luz[1]}`));
    if (R.franjas.length) {
      const fila = P.nodo('div', 'pe-tiempo-horas');
      for (const f of R.franjas) {
        const c = P.nodo('div', 'pe-tiempo-h');
        c.title = `${P.cielo(f.cielo)}, viento ${Math.round(f.viento)} km/h`;
        c.append(P.nodo('span', 'pe-s', `${f.h} h`), P.nodo('b', null, g(f.temp)), P.nodo('span', `pe-s${f.lluvia >= 50 ? ' pe-bad' : ''}`, `${Math.round(f.lluvia)} %`));
        fila.append(c);
      }
      caja.append(fila);
    }
    if (R.mejor) caja.append(P.nodo('p', 'pe-s', `Mejor franja para salir: de ${R.mejor.desde} a ${R.mejor.hasta} h.`));
    for (const a of R.avisos) caja.append(P.nodo('p', 'pe-alerta pe-alerta-warn', a));
    const M = manana && P.resumenTiempo(j, manana);
    if (M) caja.append(P.nodo('p', 'pe-s pe-tiempo-man', `Mañana: ${M.cielo.toLowerCase()}, ${g(M.min)} a ${g(M.max)}, lluvia ${Math.round(M.lluvia)} %, rachas ${Math.round(M.rachas)} km/h`));
  }

  // Devuelve la caja del tiempo (se rellena al llegar el parte) o null si no hay lugar.
  P.tiempoHoy = (hoy, manana) => {
    const l = (window.dash.data('lugar')?.data || [])[0];
    if (!l || !Number.isFinite(l.lat) || !Number.isFinite(l.lon)) return null;
    const caja = P.nodo('div', 'pe-tiempo');
    caja.append(P.nodo('p', 'pe-s', `Cargando el tiempo en ${l.nombre}…`));
    pedir(l).then((j) => pintar(caja, l, j, hoy, manana))
      .catch(() => { caja.replaceChildren(P.nodo('p', 'pe-s', `No se pudo cargar el tiempo en ${l.nombre} (sin conexión).`)); });
    return caja;
  };
})();
