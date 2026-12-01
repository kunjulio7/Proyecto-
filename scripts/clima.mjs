// Tiempo que hizo durante una carrera, del archivo histórico de Open-Meteo (gratuito y
// sin clave). Solo se envían coordenadas redondeadas a 0,1° (~10 km) y la fecha.

const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export async function climaCarrera([lat, lng], tsInicio, duracionS) {
  const ini = new Date(tsInicio * 1000), fin = new Date((tsInicio + duracionS) * 1000);
  const q = new URLSearchParams({
    latitude: lat.toFixed(1), longitude: lng.toFixed(1),
    start_date: ini.toISOString().slice(0, 10), end_date: fin.toISOString().slice(0, 10),
    hourly: 'temperature_2m,precipitation,wind_speed_10m,relative_humidity_2m', timezone: 'GMT'
  });
  const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${q}`);
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  const j = await r.json();
  const h = j.hourly || {};
  const idx = (h.time || []).map((t, i) => [Date.parse(t + 'Z'), i])
    .filter(([t]) => t >= ini.getTime() - 3600e3 && t <= fin.getTime()).map(([, i]) => i);
  const val = (k) => idx.map((i) => h[k]?.[i]).filter((v) => v != null);
  const temps = val('temperature_2m');
  if (!temps.length) return {temp: null, intento: Date.now()};
  const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return {temp: r1(media(temps)), temp_min: r1(Math.min(...temps)), temp_max: r1(Math.max(...temps)),
    lluvia_mm: r1(val('precipitation').reduce((s, x) => s + x, 0)), viento_kmh: r1(media(val('wind_speed_10m'))),
    humedad: Math.round(media(val('relative_humidity_2m')) ?? 0) || null};
}
