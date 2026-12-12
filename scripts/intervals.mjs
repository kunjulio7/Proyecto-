// Lectura opcional de Intervals.icu (secretos INTERVALS_ATHLETE_ID e INTERVALS_API_KEY).
// Trae, día a día, la forma (CTL), fatiga (ATL) y el eFTP que calcula Intervals, y los
// datos de bienestar si los registras allí (VFC, pulso en reposo, sueño, peso). Sirve para
// comparar con lo que calcula el panel y para avisar de fatiga.
//
// Los logs de GitHub Actions son públicos: aquí solo se escriben recuentos.

const API = 'https://intervals.icu/api/v1';
const r1 = (x) => (x == null || !Number.isFinite(+x) ? null : Math.round(+x * 10) / 10);

// Convierte un día de /wellness en la fila que guarda el panel (solo los campos que usa).
export function filaWellness(w = {}) {
  const ride = (w.sportInfo || []).find((s) => /Ride/.test(s.type || '')) || null;
  const f = {
    fecha: String(w.id || w.date || '').slice(0, 10),
    ctl: r1(w.ctl), atl: r1(w.atl),
    eftp: ride?.eftp ? Math.round(ride.eftp) : null,
    vfc: r1(w.hrv), fc_reposo: w.restingHR ? Math.round(w.restingHR) : null,
    sueno_h: w.sleepSecs ? r1(w.sleepSecs / 3600) : null, sueno_nota: w.sleepScore ?? w.sleepQuality ?? null,
    peso: r1(w.weight)
  };
  return /^\d{4}-\d{2}-\d{2}$/.test(f.fecha) ? f : null;
}

// Devuelve las filas de los últimos `dias` días, o null si no hay secretos.
// Si Intervals falla, se avisa en el log y el panel sigue sin estos datos.
export async function leerIntervals({id = process.env.INTERVALS_ATHLETE_ID, clave = process.env.INTERVALS_API_KEY, dias = 400, hoy = new Date()} = {}) {
  if (!id || !clave) return null;
  const atleta = String(id).trim().replace(/^(?!i)(\d+)$/, 'i$1');
  const newest = hoy.toISOString().slice(0, 10);
  const oldest = new Date(hoy.getTime() - dias * 864e5).toISOString().slice(0, 10);
  const auth = 'Basic ' + Buffer.from(`API_KEY:${String(clave).trim()}`).toString('base64');
  try {
    const r = await fetch(`${API}/athlete/${encodeURIComponent(atleta)}/wellness?oldest=${oldest}&newest=${newest}`, {headers: {authorization: auth, accept: 'application/json'}});
    if (!r.ok) { console.log(`Intervals.icu respondió ${r.status}: revisa INTERVALS_ATHLETE_ID e INTERVALS_API_KEY.`); return null; }
    const filas = (await r.json()).map(filaWellness).filter(Boolean).sort((a, b) => a.fecha.localeCompare(b.fecha));
    console.log(`Intervals.icu: ${filas.length} días leídos.`);
    return filas;
  } catch (e) {
    console.log(`Intervals.icu no disponible (${e.name}).`);
    return null;
  }
}
