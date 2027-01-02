// Configuración opcional que llega por secretos de GitHub (nunca queda en el código
// público: viaja cifrada dentro de los datos del panel).

const PRIORIDADES = new Set(['A', 'B', 'C', 'O']);

// PANEL_CARRERAS: una carrera por línea (o separadas por ";"):
//   2027-06-05 | Gigante de Piedra | A
//   2027-05-01 | Small | B | fecha estimada
// Prioridad A = objetivo principal; B = importante; C = de preparación; O (u «opcional»)
// = sin decidir: sale en el calendario del panel, pero no cambia el plan ni la puesta a punto.
export function leerCalendario(texto = '') {
  return String(texto).split(/\r?\n|;/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [fecha, nombre, prio, ...resto] = l.split('|').map((s) => s.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || !nombre) return null;
    const p = /^opcional$/i.test(prio || '') ? 'O' : (prio || 'B').toUpperCase();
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

// Si cambias el FTP en Strava y no actualizas PANEL_FTP, el historial seguiría usando el
// valor viejo para toda la carga desde su última fecha. `visto` es el FTP de Strava y el
// día en que se vio por primera vez con ese valor: si es distinto del último del
// historial y posterior a él, se añade como un cambio más (marcado `auto`).
export function conFtpStrava(lista, visto) {
  if (!visto?.ftp || !visto.desde) return lista;
  const ult = lista[lista.length - 1];
  if (ult && (ult.ftp === visto.ftp || visto.desde <= ult.desde)) return lista;
  return [...lista, {desde: visto.desde, ftp: visto.ftp, auto: true}];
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

// plan/ajustes.txt: cambios de sesión por día que el panel respeta en el plan, uno
// por línea: "AAAA-MM-DD | tipo | horas (opcional)". Tipos: descanso, recuperacion, z2,
// fuerza, tempo, sweet spot, umbral, test (test de FTP), vo2, fondo largo, fondo medio, simulacro, activacion, carrera
// (el panel la toma del calendario; la línea es para el widget).
const TIPOS_AJUSTE = {descanso: 'descanso', recuperacion: 'recup', 'recuperación': 'recup', recup: 'recup', z2: 'z2', rodaje: 'z2', 'rodaje z2': 'z2',
  fuerza: 'fuerza', 'z2 + fuerza': 'fuerza', tempo: 'tempo', 'sweet spot': 'ss', ss: 'ss', umbral: 'umbral', test: 'test', 'test ftp': 'test', 'test de ftp': 'test', vo2: 'vo2', 'vo2 max': 'vo2', 'vo2 máx': 'vo2',
  fondo: 'fondo', 'fondo largo': 'fondo', medio: 'medio', 'fondo medio': 'medio', simulacro: 'simulacro', activacion: 'activacion', 'activación': 'activacion', carrera: 'carrera'};
export function leerAjustes(texto = '') {
  const out = new Map();
  for (const l of String(texto).split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
    const [fecha, tipo, horas] = l.split('|').map((s) => s.trim());
    const t = TIPOS_AJUSTE[(tipo || '').toLowerCase()];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || !t) continue;
    const h = horas ? Number(horas.replace(',', '.').replace(/\s*h$/i, '')) : null;
    out.set(fecha, {fecha, tipo: t, h: t === 'descanso' ? 0 : Number.isFinite(h) && h > 0 ? Math.min(12, h) : null});
  }
  return [...out.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Fecha de la última revisión semanal, de la línea "# revisado: AAAA-MM-DD" de
// plan/ajustes.txt (la escribe Claude cada lunes, haya o no cambios).
export function leerRevision(texto = '') {
  const m = String(texto).match(/^#\s*revisad[oa]\s*:?\s*(\d{4}-\d{2}-\d{2})/im);
  return m ? m[1] : null;
}
