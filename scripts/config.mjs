// Configuración opcional que llega por secretos de GitHub (nunca queda en el código
// público: viaja cifrada dentro de los datos del panel).

const PRIORIDADES = new Set(['A', 'B', 'C']);

// PANEL_CARRERAS: una carrera por línea (o separadas por ";"):
//   2027-06-05 | Gigante de Piedra | A
//   2027-05-01 | Small | B | fecha estimada
// Prioridad A = objetivo principal; B = importante; C = de preparación.
export function leerCalendario(texto = '') {
  return String(texto).split(/\r?\n|;/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [fecha, nombre, prio, ...resto] = l.split('|').map((s) => s.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || !nombre) return null;
    const p = (prio || 'B').toUpperCase();
    return {fecha, nombre: nombre.slice(0, 80), prioridad: PRIORIDADES.has(p) ? p : 'B', nota: resto.join(' | ').slice(0, 80) || null};
  }).filter(Boolean).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// PANEL_FTP: cambios de FTP con su fecha, para calcular bien la carga (TSS) de cada época:
//   2024-01-01=290, 2025-03-01=305, 2026-04-01=321
// Si no existe, se usa el FTP actual de Strava para todo el historial.
export function leerFtp(texto = '', actual = null) {
  const lista = String(texto).split(/[\n,;]/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(\d{4}-\d{2}-\d{2})\s*[=:]\s*(\d{2,3})$/.exec(l);
    return m ? {desde: m[1], ftp: Number(m[2])} : null;
  }).filter(Boolean).sort((a, b) => a.desde.localeCompare(b.desde));
  if (!lista.length && actual) lista.push({desde: '1900-01-01', ftp: actual});
  return lista;
}

// PANEL_SEMANA: horas disponibles cada día de la semana para el plan de entrenamiento:
//   L=0, M=1.5, X=1.5, J=1.5, V=0, S=5, D=3.5
// También vale un total semanal ("13"), que se reparte como el reparto por defecto.
// Si no existe, se usa el reparto por defecto (13 h).
export const SEMANA_DEFECTO = [0, 1.5, 1.5, 1.5, 0, 5, 3.5];
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export function leerSemana(texto = '') {
  const t = String(texto).trim().replace(/(\d),(\d)/g, '$1.$2');
  if (!t) return [...SEMANA_DEFECTO];
  if (/^\d+(\.\d+)?\s*h?$/i.test(t)) {
    const total = Math.min(40, Number(t.replace(/h/i, '')));
    const def = SEMANA_DEFECTO.reduce((s, x) => s + x, 0);
    return SEMANA_DEFECTO.map((h) => Math.round(h * total / def * 4) / 4);
  }
  const out = [...SEMANA_DEFECTO];
  for (const p of t.split(/[\n,;]/)) {
    const m = /^\s*([LMXJVSD])\w*\s*[=:]\s*(\d+(?:\.\d+)?)\s*h?\s*$/i.exec(p);
    if (m) out[LETRAS.indexOf(m[1].toUpperCase())] = Math.min(12, Number(m[2]));
  }
  return out;
}
