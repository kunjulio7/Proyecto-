// Lee el puesto en la general y en la categoría de las notas que escribes en
// Strava, p. ej. "Pos 14 / 3er M30", "Pos 61 General 19 M30", "P24 6m30",
// "Posición 27 de la general", "16 general 3ero M30", "3ero General 2° Senior".

const ORD = String.raw`(?:\s*[º°ª]|\s*(?:o|er|ero|era|nd|rd|th)\b)?`;
const CAT = String.raw`(M\s?\d{2}|Master\s?\d{0,2}|Senior|S[ée]nior|[ÉE]lite|Sub\s?\d{2}|Junior|Cadete|F\s?\d{2}|Fem\w*|E?BTT\s?\w+)`;
const reCat = new RegExp(String.raw`(?:^|[^\w])(?:pos(?:ici[oó]n)?\.?\s*)?(\d{1,4})${ORD}\s*(?:de\s+(?:la\s+)?)?${CAT}`, 'giu');
const reGenPrefijo = new RegExp(String.raw`(?:^|[^\w])(?:pos(?:ici[oó]n)?|p)\.?\s*(\d{1,4})${ORD}(?!\s*(?:h|min|'|km|m\b|minutos|kms))`, 'giu');
const reGenSufijo = new RegExp(String.raw`(?:^|[^\w])(\d{1,4})${ORD}\s*(?:de\s+la\s+|en\s+la\s+)?(?:general|individual|uci|absolut[ao]|scratch)`, 'giu');
const reEtapa = /etapa\s*\d+/iu;

// Quita el bloque automático de Intervals.icu y otras líneas que no escribes tú.
export function notas(desc = '') {
  return String(desc).split(/--\s*Intervals icu\s*--|🚵|ColQuest/iu)[0].trim().slice(0, 400);
}

export function leerPuesto(texto = '', nombre = '') {
  const t = notas(texto);
  const out = {general: null, categoria: null, cat_nombre: null, dnf: /\bDNF\b|abandon/iu.test(`${nombre} ${t}`)};
  if (!t) return out;
  // Si una línea habla de la etapa ("Posición 124 etapa 3"), manda la de la general.
  const lineas = t.split(/\r?\n/).filter((l) => !(reEtapa.test(l) && !/general|individual/iu.test(l)));
  let resto = lineas.join('\n');

  for (const m of resto.matchAll(reCat)) {
    if (out.categoria == null) { out.categoria = Number(m[1]); out.cat_nombre = m[2].replace(/\s+/g, '').toUpperCase(); }
  }
  resto = resto.replace(reCat, ' ');
  const suf = [...resto.matchAll(reGenSufijo)][0];
  const pre = [...resto.matchAll(reGenPrefijo)][0];
  const g = suf || pre;
  if (g) out.general = Number(g[1]);
  for (const k of ['general', 'categoria']) if (out[k] != null && !(out[k] > 0 && out[k] < 5000)) out[k] = null;
  return out;
}
