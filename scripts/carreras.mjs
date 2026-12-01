// Lee el puesto en la general y en la categoría de las notas que escribes en
// Strava, p. ej. "Pos 14 / 3er M30", "Pos 61 General 19 M30", "P24 6m30",
// "Posición 27 de la general", "45/320 · 7/60 en M30", "M30: 5º · General: 33º".

const ORD = String.raw`(?:\s*[º°ª]|\s*(?:o|er|ero|era|nd|rd|th)\b)?`;
const NUM = String.raw`(\d{1,4})(?:\s*/\s*(\d{1,5})(?![\d]|\s*(?:º|°|ª|er\b|ero\b|o\b)))?`;   // 45 o 45/320 (no "14 / 3er")
const CAT = String.raw`(M\s?-?\s?\d{2}|Master\s?\d{0,2}|S[ée]nior|[ÉE]lite|Sub\s?-?\d{2}|Junior|Cadete|F\s?-?\d{2}|Fem\w*|E?BTT\s?\w+)`;
const reCatDespues = new RegExp(String.raw`(?:^|[^\w])(?:pos(?:ici[oó]n)?\.?\s*)?${NUM}${ORD}\s*(?:de\s+(?:la\s+)?|en\s+(?:la\s+)?|del?\s+)?${CAT}`, 'giu');
const reCatAntes = new RegExp(String.raw`(?:^|[^\w])${CAT}\s*[:=-]?\s*${NUM}${ORD}`, 'giu');
const reGenAntes = new RegExp(String.raw`(?:^|[^\w])(?:general|absolut[ao]|scratch|clasificaci[oó]n)[ \t]*[:=-]?[ \t]*(?:pos(?:ici[oó]n)?\.?[ \t]*)?${NUM}${ORD}(?![ \t]*(?:h\b|min|'|km|m\b|kms|minutos))`, 'giu');
const reGenDespues = new RegExp(String.raw`(?:^|[^\w])${NUM}${ORD}\s*(?:de\s+la\s+|en\s+la\s+)?(?:general|individual|uci|absolut[ao]|scratch)`, 'giu');
const reGenPrefijo = new RegExp(String.raw`(?:^|[^\w])(?:pos(?:ici[oó]n)?|p)\.?\s*${NUM}${ORD}(?!\s*(?:h\b|min|'|km|m\b|minutos|kms))`, 'giu');
const reFraccion = new RegExp(String.raw`(?:^|[^\w\d/:.,])(\d{1,4})\s*/\s*(\d{2,5})(?![\d/:.,])`, 'gu');
const reEtapa = /etapa\s*\d+|\d+\s*(?:ª|a|era|º)?\s*etapa/iu;
const reDnf = /\bDN[FS]\b|(?<!casi\s)(?<!por\s?poco\s)\b(?:abandon(?:é|ado|ada|o)|retirad[oa]|me\s+retir[ée]|no\s+termin[ée])\b/iu;

// Quita el bloque automático de Intervals.icu y otras líneas que no escribes tú.
export function notas(desc = '') {
  return String(desc).split(/--\s*Intervals icu\s*--|🚵|ColQuest/iu)[0].trim().slice(0, 400);
}

const primero = (re, s) => { re.lastIndex = 0; return re.exec(s); };

export function leerPuesto(texto = '', nombre = '') {
  const t = notas(texto);
  const out = {general: null, general_total: null, categoria: null, categoria_total: null, cat_nombre: null, dnf: reDnf.test(`${nombre} ${t}`)};
  if (!t) return out;
  // Una línea solo de etapa ("Posición 124 etapa 3") no es la general.
  const lineas = t.split(/\r?\n/).filter((l) => !(reEtapa.test(l) && !/general|individual/iu.test(l)));
  let resto = lineas.join('\n');

  // 1) Categoría: "6º M30", "7/60 en M30" o "M30: 5º".
  let m = primero(reCatDespues, resto);
  if (m) { out.categoria = +m[1]; out.categoria_total = m[2] ? +m[2] : null; out.cat_nombre = m[3]; }
  else if ((m = primero(reCatAntes, resto))) { out.categoria = +m[2]; out.categoria_total = m[3] ? +m[3] : null; out.cat_nombre = m[1]; }
  if (out.cat_nombre) out.cat_nombre = out.cat_nombre.replace(/[\s-]+/g, '').toUpperCase().replace('SÉNIOR', 'SENIOR');
  resto = resto.replace(reCatDespues, ' ').replace(reCatAntes, ' ');

  // 2) General: la cifra pegada a la palabra "general" manda sobre "Pos N" (que en una
  //    línea de etapa suele ser la de la etapa), y si no, una fracción "45/320".
  const g = primero(reGenAntes, resto) || primero(reGenDespues, resto);
  if (g) { out.general = +g[1]; out.general_total = g[2] ? +g[2] : null; }
  else {
    const sinEtapa = resto.split(/[.\n]/).filter((l) => !reEtapa.test(l)).join('\n');
    const p = primero(reGenPrefijo, sinEtapa) || primero(reGenPrefijo, resto);
    const f = primero(reFraccion, resto);
    if (p) { out.general = +p[1]; out.general_total = p[2] ? +p[2] : null; }
    else if (f && +f[1] <= +f[2]) { out.general = +f[1]; out.general_total = +f[2]; }
  }
  for (const k of ['general', 'categoria']) {
    if (out[k] != null && !(out[k] > 0 && out[k] < 5000)) out[k] = null;
    if (out[k] == null || (out[k + '_total'] != null && out[k + '_total'] < out[k])) out[k + '_total'] = null;
  }
  return out;
}

// Nombre base de una carrera para emparejar ediciones y etapas: sin años, números,
// ordinales ni la palabra "etapa".
export function nombreBase(nombre = '') {
  return String(nombre).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(19|20)\d{2}\b|\b\d{1,2}\b/g, ' ')
    .replace(/\b(\d+)?\s*(a|ª|era|er|ero|º|o)?\s*etapa\s*\d*\b|\betapa\b|\bstage\s*\d*\b/g, ' ')
    .replace(/\b(1era|2a|3a|1a|1ª|2ª|3ª|dnf|race|by|de|del|la|el|los|las|y|a|en|hasta|\w*km\w*)\b/g, ' ')
    .replace(/[^a-z0-9ñ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Parecido entre dos nombres base (Jaccard de palabras): "Gigante de Piedra" y
// "Gigante de Piedra Small" no son la misma carrera (0,67).
export function parecido(a, b) {
  const A = new Set(nombreBase(a).split(' ').filter((w) => w.length > 2));
  const B = new Set(nombreBase(b).split(' ').filter((w) => w.length > 2));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}
