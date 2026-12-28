// Lee tus sensaciones de la descripción de cada actividad de Strava, p. ej.
// "rpe 7 · piernas 3 · sueño 6", "RPE: 8/10, piernas 6/10", "Piernas 2/5 | dormí 6h".
// Todo va de 1 a 10 (una nota sobre 5 se pasa a 10):
//   rpe      lo dura que se te hizo la sesión (10 = al límite)
//   piernas  cómo tenías las piernas (10 = frescas, 1 = muertas)
//   sueño    cómo dormiste la noche anterior (10 = genial); con "h" son horas dormidas
//   ánimo    ganas / cabeza / energía (10 = a tope)
//   estómago cómo te sentó la comida en la salida (10 = perfecto, 0 = fatal)

const CLAVES = [
  ['rpe', String.raw`rpe|esfuerzo(?:\s+percibido)?|dureza`],
  ['piernas', String.raw`piernas?|patas|legs`],
  ['sueno', String.raw`sue[ñn]o|dorm[ií](?:do)?|sleep`],
  ['animo', String.raw`[áa]nimo|moral|motivaci[oó]n|ganas|energ[íi]a`],
  ['estomago', String.raw`est[oó]mago|tripa|barriga`]
];
const VALOR = String.raw`\s*[:=\-]?\s*(\d{1,2}(?:[.,]\d)?)(?:\s*\/\s*(5|10)\b)?(\s*(?:h\b|horas?\b|hrs?\b|min\b|minutos\b|km\b|w\b|%|'))?`;
const RES = CLAVES.map(([k, re]) => [k, new RegExp(String.raw`(?<![\p{L}\d])(?:${re})(?![\p{L}])${VALOR}`, 'giu')]);

const r1 = (x) => Math.round(x * 10) / 10;

export function leerSensaciones(texto = '') {
  // Las notas pueden ir antes o después de los bloques automáticos (Intervals.icu,
  // ColQuest): se lee todo el texto sin las líneas de esos bloques.
  const t = String(texto).split(/\r?\n/).filter((l) => !/Intervals\s*icu|ColQuest/iu.test(l) && !/^\s*(?:[-–]|\p{Extended_Pictographic})/u.test(l)).join('\n').slice(0, 1000);
  if (!t.trim()) return null;
  const out = {};
  for (const [k, re] of RES) {
    re.lastIndex = 0;
    for (let m; (m = re.exec(t));) {
      const v = Number(m[1].replace(',', '.'));
      const unidad = (m[3] || '').trim().toLowerCase();
      if (unidad) {
        if (k === 'sueno' && /^h/.test(unidad) && v >= 2 && v <= 14 && out.sueno_h == null) out.sueno_h = r1(v);
        continue;
      }
      const n = m[2] === '5' ? v * 2 : v;
      if (n >= 0 && n <= 10 && out[k] == null) { out[k] = r1(n); break; }
    }
  }
  return Object.keys(out).length ? out : null;
}

// Comida en la salida: "hc 85 g/h", "hidratos: 300 g", "carbs 90g/h". Con g/h queda
// en hc_gh; con gramos totales, en hc_g (el panel lo divide por las horas).
// También al revés, como lo apunta Julio: "300 Ch", "290 g de hc", "85 g/h de hidratos".
const RE_HC = /(?<![\p{L}])(?:hc|hidratos|carbohidratos|carbos?|carbs)\s*[:=\-]?\s*(\d{2,4})\s*(g\s*\/\s*h|gr?\b|gramos)/iu;
const RE_HC_ANTES = /(?<![\p{L}\d])(\d{2,4})\s*(g\s*\/\s*h|gr?\b|gramos)?\s*(?:de\s+)?(?:ch|hc|hidratos|carbohidratos|carbs)(?![\p{L}])/iu;
export function leerHidratos(texto = '') {
  const t = String(texto).split(/\r?\n/).filter((l) => !/Intervals\s*icu|ColQuest/iu.test(l)).join('\n');
  let m = t.match(RE_HC);
  if (!m) { m = t.match(RE_HC_ANTES); if (m) m[2] ||= 'g'; }
  if (!m) return null;
  const v = Number(m[1]);
  return /\//.test(m[2]) ? (v >= 10 && v <= 200 ? {hc_gh: v} : null) : (v >= 20 && v <= 3000 ? {hc_g: v} : null);
}

// Combina lo escrito en la descripción con el esfuerzo percibido que se marca en la app
// de Strava (1–10); lo escrito manda.
export function sensaciones(desc, rpeStrava) {
  const s = {...(leerSensaciones(desc || '') || {}), ...(leerHidratos(desc || '') || {})};
  const p = Number(rpeStrava);
  if (s.rpe == null && p >= 1 && p <= 10) s.rpe = p;
  return Object.keys(s).length ? s : null;
}
