// Plan de entrenamiento generado por el panel hacia el objetivo A (la carrera con
// prioridad A del calendario): bloques por fases con semanas 3+1, carga semanal que lleva
// tu forma al objetivo, carreras intermedias con su mini puesta a punto, y la semana
// actual día a día, que se reajusta con lo que vas haciendo.
{
  const P = window.pe;
  const {addDias, difDias, lunesDe} = P;
  const SEMANA_DEFECTO = [0, 1.5, 1.5, 1.5, 0, 5, 3.5];
  const HOLGURA = 1.75;  // el plan puede pedir hasta un 75 % más de horas cada día de entreno
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const r4 = (h) => Math.round(h * 4) / 4;
  const tssDe = (h, iF) => Math.round(h * iF * iF * 100);
  // Sesiones suaves (recuperación, Z2, fondos): el rango de vatios es de potencia
  // normalizada y el TSS previsto se calcula con un IF fijo, así que ir en la parte baja
  // del rango da menos TSS sin estar mal hecho. Cuentan como hechas si se cumple la
  // duración en bici (85 %) y la normalizada no se sale del rango por abajo.
  const SUAVES = new Set(['recup', 'z2', 'fondo', 'medio']);
  P.npPrevista = (h, tss, ftp) => (h > 0 && tss > 0 && ftp ? Math.round(ftp * Math.sqrt(tss / (h * 100))) : null);
  P.suaveCumplida = (d, acts, ftp) => {
    const z = TIPOS[d.tipo]?.z;
    if (!SUAVES.has(d.tipo) || !z || !d.h) return false;
    const bici = (acts || []).filter((a) => /Ride$/.test(a.deporte || ''));
    const h = bici.reduce((x, a) => x + (+a.horas || 0), 0);
    if (h < d.h * 0.85) return false;
    const conNp = bici.filter((a) => +a.np > 0 && +a.horas > 0);
    if (!conNp.length || !ftp) return true;
    const np = conNp.reduce((x, a) => x + a.np * a.horas, 0) / conNp.reduce((x, a) => x + +a.horas, 0);
    return np >= z[0] * ftp / 100 * 0.97;
  };

  // Tipos de sesión: intensidad media (IF) y zona de vatios en % del FTP.
  const TIPOS = {
    descanso: {n: 'Descanso', iF: 0, d: 'Descanso total o paseo. El cuerpo asimila el trabajo cuando descansa.'},
    recup: {n: 'Recuperación', iF: 0.55, z: [0, 55], d: 'Rodaje muy suave en Z1, piernas sueltas y cadencia alta.'},
    z2: {n: 'Rodaje Z2', iF: 0.68, z: [56, 75], d: 'Resistencia aeróbica constante en Z2, cadencia fluida.'},
    fuerza: {n: 'Z2 + fuerza', iF: 0.7, z: [76, 90], d: 'Base en Z2 con 5 × 5 min en subida a 50–60 rpm en Z3 (fuerza en bici).'},
    tempo: {n: 'Tempo', iF: 0.76, z: [76, 90], d: '2–3 × 20 min en Z3, 5 min suaves entre bloques.'},
    ss: {n: 'Sweet spot', iF: 0.8, z: [88, 94], d: '3 × 15 min al 88–94 % del FTP, 5 min suaves entre series.'},
    umbral: {n: 'Umbral', iF: 0.83, z: [95, 105], d: '2 × 20 min (o 4 × 8 min) al 95–105 % del FTP, recuperando la mitad.'},
    test: {n: "Test de FTP 2×8'", iF: 0.8, z: [100, 115], d: "Calentamiento 20' + 3×1' a ~320 W. Luego 2×8' a tope (salir a 335-340 W) con 10' suaves entre medias, y Z2 hasta completar. FTP = media de los dos × 0,88."},
    vo2: {n: 'VO2 máx', iF: 0.8, z: [110, 120], d: '5 × 4 min al 110–120 % del FTP con 4 min suaves entre series.'},
    fondo: {n: 'Fondo largo', iF: 0.7, z: [56, 75], d: 'Salida larga en Z2 con desnivel. Come cada 30–40 min y bebe a menudo.'},
    medio: {n: 'Fondo medio', iF: 0.7, z: [56, 85], d: 'Z2 con las subidas en tempo, sin pasar a umbral.'},
    simulacro: {n: 'Simulacro de carrera', iF: 0.73, z: [65, 85], d: 'Puertos de la 1ª mitad al 72–74 % del FTP como máximo. El pulso es la alarma, no el objetivo: hasta 155 bien, por encima de 160 baja. Come 80–90 g/h desde el principio; prueba material y track.'},
    activacion: {n: 'Activación', iF: 0.68, z: [56, 110], d: '45–60 min suaves con 3 × 1 min fuerte para despertar las piernas.'},
    carrera: {n: 'Carrera', iF: 0.75, d: 'Día de carrera. Sal a tu ritmo, come desde el principio y disfruta.'}
  };
  P.TIPOS_PLAN = TIPOS;

  // Progresión de las sesiones de calidad: cada semana de carga sube un escalón (unos 5–10
  // min más en zona); en la descarga no sube y el ciclo siguiente arranca en el último
  // escalón alcanzado, sin reiniciarse. [series, minutos, recuperación en min]; la recuperación 'm' es la mitad.
  const ESCALERA = {
    ss: [[3, 12, 5], [3, 15, 5], [3, 17, 5], [3, 18, 5], [3, 20, 5], [2, 30, 8], [3, 25, 6], [2, 40, 10], [3, 30, 8]],
    umbral: [[4, 8, 'm'], [3, 12, 'm'], [4, 10, 'm'], [3, 15, 'm'], [2, 20, 'm'], [3, 17, 'm'], [2, 25, 'm'], [3, 20, 'm']],
    tempo: [[2, 20, 5], [2, 25, 5], [3, 20, 5], [2, 30, 5], [3, 25, 5], [2, 40, 8], [3, 30, 8]],
    vo2: [[5, 3, 3], [6, 3, 3], [5, 4, 4], [6, 4, 4], [5, 5, 5], [6, 5, 5]],
    fuerza: [[5, 5, 5], [6, 5, 5], [5, 6, 5], [6, 6, 5], [5, 8, 5], [4, 10, 5]]
  };
  // Ciclos de 4 semanas (3 de carga + 1 de descarga) contados desde una fecha fija, para que
  // la descarga llegue de verdad y no se aleje cada semana.
  const ANCLA = '2026-12-07';
  const semanasDesdeAncla = (lunes) => Math.max(0, Math.round(difDias(ANCLA, lunes) / 7));
  const nivelDe = (lunes) => { const w = semanasDesdeAncla(lunes); return 1 + 2 * Math.floor(w / 4) + Math.min(w % 4, 2); };
  P.nivelPlan = nivelDe;
  // Horas que pide el escalón del nivel (bloque principal + 25' de calentamiento y vuelta),
  // redondeadas al cuarto de hora, para que la sesión no baje de escalón por falta de tiempo.
  const durBloque = ([n, m, r]) => n * m + (n - 1) * (r === 'm' ? m / 2 : r);
  P.horasNivel = (tipo, nivel) => {
    const E = ESCALERA[tipo];
    if (!E) return 0;
    const i = Math.max(0, Math.min(E.length - 1, Math.round(nivel || 0)));
    return Math.ceil((durBloque(E[i]) + 25) / 15) / 4;
  };
  const ZONA_TXT = {ss: (z) => `al ${z[0]}–${z[1]} % del FTP`, umbral: (z) => `al ${z[0]}–${z[1]} % del FTP`, tempo: () => 'en Z3', vo2: (z) => `al ${z[0]}–${z[1]} % del FTP`, fuerza: () => 'en subida a 50–60 rpm en Z3'};
  // Bloque principal según el nivel y lo que cabe en la duración (15' de calentamiento y 10' de vuelta).
  P.estructuraSesion = (tipo, h, nivel) => {
    const E = ESCALERA[tipo];
    if (!E) return null;
    const total = (h || 0) * 60 - 25;
    let i = Math.max(0, Math.min(E.length - 1, Math.round(nivel || 0)));
    while (i > 0 && durBloque(E[i]) > total) i--;
    const [n, m, r] = E[i], rec = r === 'm' ? m / 2 : r;
    const z = TIPOS[tipo].z;
    const base = tipo === 'fuerza' ? 'Base en Z2 con ' : '';
    return `${base}${n} × ${m} min ${ZONA_TXT[tipo](z)}, ${String(rec).replace('.', ',')} min suaves entre series (${n * m} min en zona).`;
  };
  // Fondos según la fecha (hacia la Gigante): comida, duración mínima y trabajo dentro del fondo.
  // Lo de las semanas de carga no se aplica a descargas, semanas de carrera ni puesta a punto.
  const mes = (f) => (f || '').slice(0, 7);
  P.hidratosDe = (f) => P.hcObjetivo(f).join('–');
  // Tope del fondo largo por mes (escalones pequeños): ene 6 h … may 8 h.
  P.fondoTope = (f) => (f < '2027-02-01' ? 6 : f < '2027-03-01' ? 6.5 : f < '2027-04-01' ? 7 : f < '2027-05-01' ? 7.5 : 8);
  P.fondoMinimo = (f) => (f < '2027-02-01' ? 5 : f < '2027-03-01' ? 5.5 : f < '2027-04-01' ? 6 : f < '2027-05-01' ? 6.5 : 7);
  // Minutos de sweet spot dentro del fondo largo (semanas de carga): 30 en marzo, 40 en abril.
  P.bloqueFondo = (f) => (mes(f) === '2027-03' ? 30 : mes(f) === '2027-04' ? 40 : 0);
  const ssEnFondo = (f, bloque = P.bloqueFondo(f)) => {
    if (!bloque) return null;
    const pct = mes(f) === '2027-04' ? '90–95' : '88–94', n = bloque >= 30 ? 2 : 1;
    return `Z2 y, en la 3ª–4ª hora, ${n} × ${bloque / n} min al ${pct} % del FTP.`;
  };
  const bloques3030 = (f) => (f >= '2027-03-01' && f <= '2027-05-15' ? (f >= '2027-04-01' ? 4 : 3) : 0);
  // Fondos y simulacros de 6 h o más: subidas al 72–75 % de principio a fin (IF ~0,72).
  // Solo en el simulacro: ensayar una vez el bajón de la Gigante.
  const BAJON = 'En la última hora, ensaya el bajón una vez: unos 30 g de hidratos, 10 min a 180–200 W y vuelta al ritmo hasta el siguiente puerto.';
  const largo6 = (tipo, h) => (tipo === 'fondo' || tipo === 'simulacro') && h >= 6;
  // TSS previsto: sale del centro del rango de vatios que se muestra, no de la parte alta.
  // En la descarga, la Z2 va en la parte baja (57–65 % del FTP): suave de verdad. Las horas
  // se siguen calculando con P.iFSesion, así que esto no cambia la duración de nada.
  const Z2_DESCARGA = [57, 65];
  // Fondos: con las bajadas a 0 W, sus fondos de 4 h con subidas al 72–75 % salen a IF
  // 0,62–0,64 (12 y 20-dic-2026); 0,65 deja algo de margen.
  const IF_CENTRO = {recup: 0.5, z2: 0.65, fuerza: 0.68, activacion: 0.65, fondo: 0.65, medio: 0.65, simulacro: 0.68};
  P.zonaSesion = (tipo, sem) => (sem === 'descarga' && tipo === 'z2' ? Z2_DESCARGA : TIPOS[tipo]?.z);
  P.iFPrevisto = (tipo, f, sem, bloque, h = 0) => {
    if (sem === 'descarga' && tipo === 'z2') return 0.61;
    if (sem === 'carga' && tipo === 'fondo' && ssEnFondo(f, bloque)) return 0.67;
    if (tipo === 'fondo' && h >= 6) return 0.66;
    if (sem === 'carga' && tipo === 'medio' && bloques3030(f)) return 0.68;
    return IF_CENTRO[tipo] ?? P.iFSesion(tipo, f, sem, bloque, h);
  };
  P.iFSesion = (tipo, f, sem, bloque, h = 0) => {
    if (sem === 'carga' && tipo === 'fondo' && ssEnFondo(f, bloque)) return 0.73;
    if (largo6(tipo, h)) return 0.72;
    if (sem === 'carga' && tipo === 'medio' && bloques3030(f)) return 0.74;
    return TIPOS[tipo]?.iF || 0;
  };
  P.textoSesion = (tipo, h, nivel, f, sem, ftp, bloque) => {
    // Puesta a punto: un solo toque corto de umbral.
    if ((sem === 'puesta' || sem === 'carrera') && tipo === 'umbral') return `3 × 8 min ${ZONA_TXT.umbral(TIPOS.umbral.z)}, 4 min suaves entre series (24 min en zona).`;
    const est = P.estructuraSesion(tipo, h, nivel);
    if (est) return est;
    const comida = `Objetivo ${P.hidratosDe(f)} g de hidratos/h desde el minuto 30 (bidón con maltodextrina+fructosa y geles).`;
    const carga = sem === 'carga';
    // Fondos largos (todos) y simulacros de 6 h o más: subidas al 72–75 % de principio a
    // fin. Sin bloques dentro, nada de tempo ni sweet spot en la primera mitad. Las paradas
    // cortas, solo en los de 6 h o más.
    if (tipo === 'fondo' || largo6(tipo, h)) {
      const w = ftp ? ` (≈ ${Math.round(0.72 * ftp)}–${Math.round(0.75 * ftp)} W)` : '';
      const ss = tipo === 'fondo' && carga && ssEnFondo(f, bloque);
      const extra = ss ? ` ${ss.replace('Z2 y, en', 'En')}` : '';
      const sinBloques = ss ? '' : ', sin tempo ni sweet spot en la primera mitad';
      const paradas = h >= 6 ? ' Paradas cortas: 10 min en total como mucho.' : '';
      return `Subidas al 72–75 % del FTP${w} desde la primera hasta la última, también en la última hora y media${sinBloques}. Llanos y bajadas en Z2.${paradas}${extra} ${comida}${tipo === 'simulacro' ? ` ${BAJON}` : ''}`;
    }
    if (tipo === 'medio') { const b = carga ? bloques3030(f) : 0; return b ? `Z2 con ${b} bloques de 6 × 30/30 (30 s al 130 % del FTP, 30 s suave), 5 min entre bloques. ${comida}` : `${TIPOS.medio.d} ${comida}`; }
    if (tipo === 'simulacro') return `${ftp ? TIPOS.simulacro.d.replace('del FTP como máximo.', `del FTP como máximo (≈ ${Math.round(0.72 * ftp)}–${Math.round(0.74 * ftp)} W).`) : TIPOS.simulacro.d} ${BAJON}`;
    if (tipo === 'z2' && sem === 'descarga') return `Semana de descarga: Z2 en la parte baja del rango${ftp ? ` (≈ ${Math.round(Z2_DESCARGA[0] * ftp / 100)}–${Math.round(Z2_DESCARGA[1] * ftp / 100)} W de normalizada)` : ''}, aunque te sientas fuerte. Cadencia fluida.`;
    return TIPOS[tipo].d;
  };

  // Fase según los días que faltan para la carrera A (contados desde el jueves de la semana).
  const faseDe = (dias) => (dias >= 113 ? 'Base' : dias >= 57 ? 'Construcción' : dias >= 22 ? 'Específico' : dias >= 11 ? 'Pico' : 'Puesta a punto');
  const CALIDAD = {
    Base: ['ss', 'fuerza'], Construcción: ['ss', 'umbral'], Específico: ['umbral', 'vo2'], Pico: ['vo2', 'umbral'], 'Puesta a punto': ['activacion']
  };
  const FOCO = {
    Base: 'Volumen en Z2, fuerza en bici y técnica. Subir la carga poco a poco.',
    Construcción: 'Sweet spot y umbral entre semana, fondos largos con desnivel el fin de semana.',
    Específico: 'Simulacros largos a ritmo de carrera, VO2 para subir el techo, nutrición de carrera.',
    Pico: 'Últimas semanas duras y la última salida muy larga. Cuidar el descanso.',
    'Puesta a punto': 'Bajar el volumen un 40–50 % con toques cortos de intensidad para llegar fresco.',
    Descarga: 'Semana suave: −40 % de carga para asimilar el bloque.'
  };
  P.FOCO_PLAN = FOCO;

  // Sesiones de una semana. `target` es la carga (TSS) deseada; `dispo` las horas por día;
  // `carreras` las del calendario que caen esta semana; `dias` [desde, hasta] (0–6) los
  // días a planificar (para reajustar el resto de la semana en curso).
  const iFCarrera = (h) => (h > 5 ? 0.72 : h > 2.5 ? 0.78 : 0.85);
  const construir = ({lunes, fase, tipo, target, dispo, carreras = [], durCarrera = () => 4, diasCarrera = () => 1, dias = [0, 6], fijos = {}, ajustes = null, niveles = null, bloque, bProxima = false, topeLargo = Infinity}) => {
    const nv = (t) => niveles?.[t] ?? nivelDe(lunes);
    const S = Array.from({length: 7}, (_, i) => ({fecha: addDias(lunes, i), i, dispo: dispo[i] || 0, tipo: null, h: 0, tss: 0}));
    const activo = (i) => i >= dias[0] && i <= dias[1];
    // Ajustes hechos en la revisión: el día queda fijo con ese tipo (y duración, si la trae).
    for (const s of S) {
      const a = ajustes?.get(s.fecha);
      if (a && TIPOS[a.tipo] && a.tipo !== 'carrera') Object.assign(s, {tipo: a.tipo, h: a.h || 0, ajustado: true, dispo: Math.max(s.dispo, a.h || 0)});
    }
    for (const [i, s] of Object.entries(fijos)) Object.assign(S[i], s);
    // Carreras y sus días de alrededor.
    // Una carrera por etapas ocupa varios días seguidos, con sus horas repartidas.
    // Carrera A: activación dos días antes y descanso el día antes. Carreras B y C: nada de
    // series los 3 días antes (Z2 y activación el día antes) y recuperación y Z2 los 2 días después.
    const libre = (j) => j >= 0 && j <= 6 && !S[j].tipo;
    for (const c of carreras) {
      const i0 = difDias(lunes, c.fecha), n = Math.max(1, diasCarrera(c)), hDia = durCarrera(c) / n, iF = iFCarrera(hDia);
      for (let j = i0; j < i0 + n; j++) if (j >= 0 && j <= 6) Object.assign(S[j], {tipo: 'carrera', h: hDia, tss: tssDe(hDia, iF), carrera: c});
      const i1 = i0 + n - 1;
      if (i1 < -2 || i0 > 9) continue;
      if (c.prioridad === 'A') {
        if (libre(i0 - 1)) Object.assign(S[i0 - 1], {tipo: 'descanso'});
        if (libre(i0 - 2)) Object.assign(S[i0 - 2], S[i0 - 2].dispo ? {tipo: 'activacion', h: Math.min(1, Math.max(0.75, S[i0 - 2].dispo))} : {tipo: 'descanso'});
      } else {
        if (libre(i0 - 1)) Object.assign(S[i0 - 1], S[i0 - 1].dispo ? {tipo: 'activacion', h: Math.min(1, Math.max(0.75, S[i0 - 1].dispo))} : {tipo: 'descanso'});
        for (const j of [i0 - 2, i0 - 3]) if (libre(j)) S[j].tipo = S[j].dispo ? 'z2' : 'descanso';
      }
      if (libre(i1 + 1)) Object.assign(S[i1 + 1], S[i1 + 1].dispo ? {tipo: 'recup', h: Math.min(1.25, S[i1 + 1].dispo)} : {tipo: 'descanso'});
      if (c.prioridad !== 'A') for (const j of [i1 + 2, i1 + 3]) if (libre(j)) S[j].tipo = S[j].dispo ? 'z2' : 'descanso';
    }
    // Semana antes de la carrera A: un toque de umbral el martes y los dos días del finde,
    // el más largo de 4 h y el otro de 2,5 h. El resto, Z2 hasta el tope de carga.
    const semanaA = carreras.some((c) => c.prioridad === 'A' && difDias(lunes, c.fecha) >= 0 && difDias(lunes, c.fecha) <= 6);
    if (tipo === 'puesta' && !semanaA) {
      if (libre(1) && S[1].dispo) Object.assign(S[1], {tipo: 'umbral', h: Math.min(S[1].dispo, 1)});
      const fds = [5, 6].filter((j) => libre(j) && S[j].dispo).sort((a, b) => S[b].dispo - S[a].dispo);
      fds.forEach((j, x) => Object.assign(S[j], {tipo: 'medio', h: Math.min(S[j].dispo, x === 0 ? 4.5 : 2.5)}));
    }
    const libres = () => S.filter((s) => !s.tipo && activo(s.i));
    for (const s of S) if (!s.tipo && !s.dispo) s.tipo = 'descanso';
    // Fondo largo: el día del fin de semana con más tiempo; el otro, fondo medio.
    const finde = libres().filter((s) => s.i >= 5).sort((a, b) => b.dispo - a.dispo);
    // La semana antes de una carrera B no hay simulacro: como mucho un fondo de 5 h.
    const larga = tipo === 'descarga' || fase === 'Puesta a punto' ? 'medio' : fase === 'Específico' && !bProxima ? 'simulacro' : 'fondo';
    if (finde[0]) finde[0].tipo = larga;
    if (finde[1]) finde[1].tipo = 'medio';
    // Sesiones de calidad entre semana, sin dos días seguidos.
    // Semana de carrera: una sola sesión corta de umbral (3 × 8 min).
    const nCal = tipo === 'descarga' || tipo === 'puesta' ? 0 : tipo === 'carrera' || fase === 'Puesta a punto' ? 1 : 2;
    const cand = libres().filter((s) => s.i <= 4).sort((a, b) => b.dispo - a.dispo || a.i - b.i);
    const elegidos = [];
    for (const s of cand) {
      if (elegidos.length >= nCal) break;
      if (elegidos.some((e) => Math.abs(e.i - s.i) < 2)) continue;
      elegidos.push(s);
    }
    elegidos.sort((a, b) => a.i - b.i).forEach((s, k) => { s.tipo = tipo === 'carrera' ? 'umbral' : CALIDAD[fase][k % CALIDAD[fase].length]; });
    if (tipo === 'carrera') for (const s of elegidos) s.h = Math.min(s.dispo, 1);
    // El resto, rodaje Z2 (recuperación si va detrás de una carrera o un fondo).
    for (const s of libres()) s.tipo = S[s.i - 1] && ['carrera', 'simulacro'].includes(S[s.i - 1].tipo) ? 'recup' : 'z2';
    // Duraciones: calidad y recuperación fijas; Z2 y fondos escalan para cuadrar la carga.
    const variables = [];
    for (const s of S) {
      if (!activo(s.i) || s.h || s.tipo === 'descanso' || s.tipo === 'carrera') continue;
      if (['ss', 'umbral', 'vo2', 'tempo', 'fuerza', 'test'].includes(s.tipo)) s.h = Math.min(s.dispo, Math.max(s.tipo === 'vo2' ? 1.25 : 1.5, P.horasNivel(s.tipo, nv(s.tipo))));
      else if (s.tipo === 'recup') s.h = Math.min(s.dispo, 1);
      else if (s.tipo === 'activacion') s.h = Math.min(s.dispo, 1);
      else variables.push(s);
    }
    // Las horas se escalan con el mismo TSS previsto que se muestra (centro del rango).
    const iFde = (s, h = s.h) => P.iFPrevisto(s.tipo, s.fecha, tipo, bloque, h);
    const fijo = S.filter((s) => activo(s.i) && !variables.includes(s)).reduce((a, s) => a + (s.tss || tssDe(s.h, iFde(s))), 0);
    const fuera = S.filter((s) => !activo(s.i)).reduce((a, s) => a + (s.tss || 0), 0);
    // Mínimos: el fondo largo de las semanas de carga crece hacia la Gigante; el simulacro, de 7 a 8 h.
    // Sin pasar de la holgura del día (dispo ya la incluye).
    const minH = (s) => (s.tipo === 'simulacro' ? Math.min(Math.max(s.dispo, 7), 8)
      : s.tipo === 'fondo' && tipo === 'carga' ? Math.min(s.dispo, P.fondoMinimo(s.fecha)) : 0);
    // En las semanas de carga, el fondo medio del domingo crece como un segundo fondo
    // largo, de como mucho el 70 % del largo.
    const largo = finde[0] && variables.includes(finde[0]) ? finde[0] : null;
    // El fondo largo y el simulacro no pasan del tope del mes ni de +0,5 h sobre el largo
    // de la semana de carga anterior (topeLargo).
    const maxH = (s) => (s.tipo === 'fondo' || s.tipo === 'simulacro' ? Math.min(bProxima && s.tipo === 'fondo' ? 5 : Infinity, P.fondoTope(s.fecha), topeLargo) : Infinity);
    const hBase = (s, k) => Math.min(maxH(s), Math.max(minH(s), Math.max(0.75, s.dispo * k)));
    const hDe = (s, k) => (tipo === 'carga' && s.tipo === 'medio' && largo && s !== largo ? Math.min(hBase(s, k), Math.max(0.75, 0.7 * hBase(largo, k))) : hBase(s, k));
    const conEscala = (k) => variables.reduce((a, s) => { const h = hDe(s, k); return a + tssDe(h, iFde(s, h)); }, 0);
    let lo = 0.3, hi = 1;
    const resto = target - fijo - fuera;
    if (conEscala(hi) <= resto) lo = hi;
    else for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (conEscala(m) > resto) hi = m; else lo = m; }
    for (const s of variables) s.h = hDe(s, lo);
    for (const s of S) {
      if (s.tipo === 'descanso') { s.h = 0; s.tss = 0; continue; }
      s.h = r4(s.h);
      if (s.tipo !== 'carrera' && activo(s.i)) s.tss = tssDe(s.h, iFde(s));
    }
    return S;
  };
  P.construirSemana = construir;
  const sumar = (S) => S.reduce((a, s) => a + (s.tss || 0), 0);
  const capacidad = (args) => sumar(construir({...args, target: 1e6}));

  dash.calc('plan', {
    inputs: ['camino', 'carga_total', 'todas', 'tss', 'semana', 'carreras_grp', 'ajustes', 'calendario'],
    fn: (c, C, todas, T, sem, grupos, aj, calendario) => {
      const ajustes = new Map((Array.isArray(aj) ? aj : []).filter((a) => a && a.fecha && a.tipo).map((a) => [a.fecha, a]));
      if (!c || c.sinA || !C.length) return null;
      const dispo = Array.isArray(sem?.[0]?.horas) && sem[0].horas.length === 7 ? sem[0].horas.map(Number) : SEMANA_DEFECTO;
      const hoy = dash.hoyLocal(), lunes0 = lunesDe(hoy), A = c.A;
      const lunesA = lunesDe(A.fecha), nSem = difDias(lunes0, lunesA) / 7 + 1;
      const cal = [...(c.hitos || []), A];
      const durCarrera = (r, esA) => {
        if (esA || r === A) return c.durCarrera || 10;
        const e = edicion(r);
        return e ? Math.min(14, e.horas) : r.prioridad === 'A' ? 10 : 4;
      };
      // Días que dura: los de la última edición si fue por etapas (como mucho 4).
      const edicion = (r) => P.ediciones(r.nombre, r.fecha, grupos).find((x) => !x.dnf && x.horas);
      const diasCarrera = (r) => (r === A ? 1 : Math.min(4, edicion(r)?.etapas?.length || 1));
      const tssCarrera = (r) => { const n = diasCarrera(r), h = durCarrera(r) / n; return n * tssDe(h, iFCarrera(h)); };
      // Semanas desde el ancla hasta la carrera A: fase, tipo (carga, descarga, carrera o puesta
      // a punto) y factor de carga. Las carreras B, también las ya pasadas, reinician el ciclo
      // 3+1, así que las descargas no cambian de sitio al pasar una carrera.
      const fechasB = new Set([...(calendario || []), ...cal].filter((r) => r.prioridad === 'B' && r.fecha >= ANCLA).map((r) => lunesDe(r.fecha)));
      const todasSem = [];
      let k = 0;
      for (let lunes = lunesDe(ANCLA < lunes0 ? ANCLA : lunes0); lunes <= lunesA; lunes = addDias(lunes, 7)) {
        const domingo = addDias(lunes, 6);
        const dA = difDias(addDias(lunes, 3), A.fecha), fase = faseDe(dA);
        let tipo = 'carga', f = 1;
        if (lunes === lunesA) { tipo = 'puesta'; f = 0.5; }
        else if (difDias(domingo, A.fecha) <= 10) { tipo = 'puesta'; f = 0.75; }
        else if (fechasB.has(lunes)) { tipo = 'carrera'; f = 0.55; k = 0; }
        else if (k % 4 === 3) { tipo = 'descarga'; f = 0.6; k++; }
        else { k++; f = [1, 1.05, 1.1][(k - 1) % 4] || 1; }
        todasSem.push({lunes, fase, tipo, f, bProxima: fechasB.has(addDias(lunes, 7))});
      }
      // Escalera de cada tipo de sesión de calidad: sube un escalón después de cada semana de
      // carga en que se hizo; la descarga y las semanas de carrera no suben, y nunca baja. El
      // umbral y el VO2 empiezan abajo el día que aparecen. Tope de minutos en zona por semana
      // (180 en marzo y abril, 150 el resto) sumando sweet spot, umbral y los bloques dentro del
      // fondo: si se pasa, primero se acortan los del fondo (como poco 1 × 20) y después el
      // escalón se queda igual esa semana.
      const ultimo = (t) => (ESCALERA[t] ? ESCALERA[t].length - 1 : 0);
      const enZona = (t, n) => { const e = ESCALERA[t]?.[Math.min(n, ultimo(t))]; return e ? e[0] * e[1] : 0; };
      const lv = {ss: 1, fuerza: 1, umbral: 0, vo2: 0, tempo: 0}, usado = {...lv};
      let previa = null;
      for (const w of todasSem) {
        // Los tipos que salen de verdad esa semana (con sus carreras y tus ajustes).
        const cerca = cal.filter((r) => r.fecha >= addDias(w.lunes, -4) && r.fecha <= addDias(w.lunes, 9));
        const tipos = [...new Set(construir({lunes: w.lunes, fase: w.fase, tipo: w.tipo, target: 1e6, dispo: dispo.map((h) => h * HOLGURA), carreras: cerca, durCarrera, diasCarrera, ajustes, bProxima: w.bProxima})
          .map((d) => d.tipo).filter((t) => ESCALERA[t] && !(['puesta', 'carrera'].includes(w.tipo) && t === 'umbral')))];
        // Tras una descarga o una semana de carrera se repite el último escalón hecho.
        if (previa && previa !== 'carga') for (const t of Object.keys(lv)) lv[t] = usado[t];
        previa = w.tipo;
        const niveles = {};
        for (const t of Object.keys(lv)) niveles[t] = Math.min(lv[t], ultimo(t));
        const conFondo = w.tipo === 'carga' && !['Específico', 'Puesta a punto'].includes(w.fase);
        let bloque = conFondo ? P.bloqueFondo(addDias(w.lunes, 5)) : 0;
        const total = () => tipos.filter((t) => t === 'ss' || t === 'umbral').reduce((a, t) => a + enZona(t, niveles[t]), 0) + bloque;
        const tope = ['2027-03', '2027-04'].includes(addDias(w.lunes, 5).slice(0, 7)) ? 180 : 150;
        while (total() > tope && bloque > 20) bloque = bloque > 30 ? 30 : 20;
        if (total() > tope) for (const t of ['ss', 'umbral']) if (tipos.includes(t) && niveles[t] > usado[t]) { niveles[t] = usado[t]; lv[t] = usado[t]; }
        for (const t of tipos) usado[t] = niveles[t];
        if (w.tipo === 'carga') for (const t of tipos) lv[t] = Math.min(niveles[t] + 1, ultimo(t));
        Object.assign(w, {niveles, bloque});
      }
      const semanasBase = todasSem.filter((w) => w.lunes >= lunes0).map((w) => {
        const domingo = addDias(w.lunes, 6);
        // También las carreras de justo antes y justo después, por los días de alrededor.
        const cerca = cal.filter((r) => r.fecha >= addDias(w.lunes, -4) && r.fecha <= addDias(domingo, 3));
        const carreras = cerca.filter((r) => r.fecha >= w.lunes && r.fecha <= domingo);
        // Carga de las carreras de la semana (los días de etapa que caen en ella), que se suma a
        // la del entrenamiento.
        const tssCarreras = cerca.filter((r) => r !== A || w.lunes === lunesA).reduce((a, r) => {
          const n = diasCarrera(r), dentro = Array.from({length: n}, (_, j) => addDias(r.fecha, j)).filter((f) => f >= w.lunes && f <= domingo).length;
          return a + tssCarrera(r) * dentro / n;
        }, 0);
        return {...w, carreras, cerca, tssCarreras, nivel: w.niveles.ss};
      });
      // Carga real de las 3 últimas semanas completas sin carrera (lunes a domingo): una semana
      // de carrera no es la carga de entrenamiento que llevas.
      const conCarrera = new Set((grupos || []).flatMap((g) => [g.fecha, g.fecha_fin].filter(Boolean)).map((f) => lunesDe(f.slice(0, 10))));
      const semRef = [1, 2, 3, 4, 5, 6].map((i) => addDias(lunes0, -7 * i)).filter((l) => !conCarrera.has(l)).slice(0, 3);
      const cargaReciente = semRef.length ? semRef.map((l) => { const fin = addDias(l, 6); return C.filter((r) => r.fecha >= l && r.fecha <= fin).reduce((a, r) => a + r.carga, 0); })
        .reduce((a, x) => a + x, 0) / semRef.length : 0;
      // Las horas de tu reparto son la referencia de qué días entrenas, no un tope: el plan
      // puede pedir hasta un 50 % más esos días si la carga lo necesita.
      const dispoPlan = dispo.map((h) => h * HOLGURA);
      // Genera el plan completo con unas horas por semana dadas (para el plan y para
      // comparar escenarios de horas).
      const generar = (dispoDe) => {
        const semanas = semanasBase.map((x) => ({...x}));
        // Carga base de las semanas de carga: sube en línea recta desde la carga que llevas de
        // verdad (media de las 3 últimas semanas, nunca menos de la que mantiene tu forma)
        // hasta la que lleva la forma al objetivo justo antes de la puesta a punto.
        const b0 = Math.max(150, 7 * c.hoy.ctl, cargaReciente);
        const iniTaper = semanas.findIndex((s) => s.tipo === 'puesta');
        const nCarga = iniTaper < 0 ? semanas.length : iniTaper;
        const capa = semanas.map((s) => capacidad({lunes: s.lunes, fase: s.fase, tipo: s.tipo, dispo: dispoDe(s), carreras: s.cerca, durCarrera, diasCarrera, ajustes, niveles: s.niveles, bloque: s.bloque, bProxima: s.bProxima}));
        // Lo máximo que cabe en tus horas con una semana normal de carga de esa fase: las
        // semanas de descarga y de carrera se calculan sobre eso, no sobre lo imposible.
        const capaCarga = semanas.map((s) => capacidad({lunes: s.lunes, fase: s.fase === 'Puesta a punto' ? 'Pico' : s.fase, tipo: 'carga', dispo: dispoDe(s), carreras: [], durCarrera, niveles: s.niveles, bloque: s.bloque, bProxima: s.bProxima}));
        let fp = 0.7;   // puesta a punto: factor de la semana anterior a la A (0,6–0,9)
        const planDe = (b1) => {
          const cargas = semanas.map((s, i) => {
            if (s.tipo === 'puesta') return 0;
            const base = b0 + (b1 - b0) * (nCarga > 1 ? Math.min(1, i / (nCarga - 1)) : 1);
            return Math.min(capa[i], Math.min(base, capaCarga[i]) * s.f + s.tssCarreras);
          });
          // Puesta a punto: la semana anterior a la carrera A, ~70 % de la carga media de las 3
          // últimas semanas de carga; la de la carrera, ~40 % (sin contar la carrera).
          // Pico en mayo: las dos últimas semanas de carga no bajan del 95 % de la semana de
          // carga más alta del bloque (si no caben en las horas, el plan sale limitado).
          const iCarga = cargas.map((x, i) => i).filter((i) => semanas[i].tipo === 'carga' && i < nCarga);
          const tope = Math.max(0, ...iCarga.map((i) => cargas[i]));
          for (const i of iCarga.slice(-2)) cargas[i] = Math.min(capa[i], Math.max(cargas[i], 0.95 * tope));
          const ult = iCarga.slice(-3).map((i) => cargas[i]);
          const media = ult.length ? ult.reduce((a, x) => a + x, 0) / ult.length : b1;
          return cargas.map((x, i) => (semanas[i].tipo !== 'puesta' ? x : Math.min(capa[i], media * (semanas[i].lunes === lunesA ? 0.6 * fp : fp) + semanas[i].tssCarreras)));
        };
        const ctlAntesTaper = (cargas) => {
          let ctl = c.hoy.ctl;
          const dias = Math.max(0, difDias(hoy, addDias(lunes0, 7 * nCarga)) - 1);
          for (let d = 1; d <= dias; d++) ctl += (cargas[Math.floor((difDias(lunes0, hoy) + d) / 7)] / 7 - ctl) / 42;
          return ctl;
        };
        let lo = b0, hi = b0 * 3;
        for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (ctlAntesTaper(planDe(m)) < c.objetivo) lo = m; else hi = m; }

        // Sesiones de cada semana y forma prevista (forma y frescura de la mañana de la carrera).
        const simularPlan = (cargas) => {
          let ctl = c.hoy.ctl, atl = c.hoy.atl, llegada = null;
          let largoPrev = null;
          const out = semanas.map((s, i) => {
            const topeLargo = s.tipo === 'carga' && largoPrev != null ? largoPrev + 0.5 : Infinity;
            const S = construir({lunes: s.lunes, fase: s.fase, tipo: s.tipo, target: cargas[i], dispo: dispoDe(s), carreras: s.cerca, durCarrera, diasCarrera, ajustes, niveles: s.niveles, bloque: s.bloque, bProxima: s.bProxima, topeLargo});
            if (s.tipo === 'carga' && !s.bProxima) largoPrev = Math.max(0, ...S.filter((d) => d.tipo === 'fondo' || d.tipo === 'simulacro').map((d) => d.h));
            for (const d of S) {
              if (d.fecha === A.fecha) llegada = {ctl: Math.round(ctl), tsb: Math.round(ctl - atl), tsbExacta: ctl - atl};
              if (d.fecha > hoy) { ctl += (d.tss - ctl) / 42; atl += (d.tss - atl) / 7; }
            }
            return {...s, tss: sumar(S), h: S.reduce((a, d) => a + d.h, 0), sesiones: S, ctl: Math.round(ctl), tsb: Math.round(ctl - atl), capacidad: Math.round(capa[i])};
          });
          return {out, llegada};
        };
        // Puesta a punto: el factor que deja la frescura del día de la carrera en +18 (vale de +15 a +25 en un ultra).
        let flo = 0.6, fhi = 0.9;
        if (iniTaper >= 0) for (let it = 0; it < 14; it++) { fp = (flo + fhi) / 2; const ll = simularPlan(planDe(hi)).llegada; if (ll && ll.tsbExacta > 18) flo = fp; else fhi = fp; }
        fp = iniTaper >= 0 ? (flo + fhi) / 2 : fp;
        const cargas = planDe(hi), r = simularPlan(cargas);
        // «Limitado» con la forma que sale de las sesiones de verdad, no de la carga objetivo,
        // y con las horas que faltan para la carga pedida (a ~45 TSS por hora).
        const fin = nCarga > 0 ? r.out[nCarga - 1]?.ctl : c.hoy.ctl;
        const falta = r.out.reduce((a, x, i) => a + (i < nCarga ? Math.max(0, cargas[i] - x.tss) : 0), 0);
        // Pico en mayo: si las dos últimas semanas de carga no llegan al 95 % de la más alta.
        const iC = r.out.map((x, i) => i).filter((i) => r.out[i].tipo === 'carga' && i < nCarga);
        const topeReal = Math.max(0, ...iC.map((i) => r.out[i].tss));
        const picoCorto = iC.slice(-2).some((i) => r.out[i].tss < 0.95 * topeReal - 10);
        const limitado = (fin != null && fin < c.objetivo - 2) || picoCorto;
        return {...r, limitado, horasFaltan: limitado ? Math.round((falta + iC.slice(-2).reduce((a, i) => a + Math.max(0, 0.95 * topeReal - r.out[i].tss), 0)) / 45) : 0, horas: r.out.reduce((a, x) => a + x.h, 0)};
      };
      const {out, llegada, limitado, horasFaltan} = generar(() => dispoPlan);
      // Escenarios de horas: con qué forma y frescura llegarías a la carrera con más tiempo
      // en los bloques clave o con un fin de semana largo al mes.
      const totalBase = dispo.reduce((a, x) => a + x, 0) || 1;
      const escala = (tot) => dispo.map((h) => Math.round(h * tot / totalBase * 4) / 4);
      const clave = (x) => ['Construcción', 'Específico', 'Pico'].includes(x.fase);
      const sClave = semanasBase.filter(clave);
      const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      const mesDe = (f) => MESES[Number(f.slice(5, 7)) - 1];
      const tramo = sClave.length ? `de ${mesDe(sClave[0].lunes)} a ${mesDe(addDias(sClave.at(-1).lunes, 6))}` : 'en los bloques clave';
      const iSem = new Map(semanasBase.map((x, i) => [x.lunes, i]));
      const fh = (h) => String(Math.round(h * 4) / 4).replace('.', ',');
      const escenarios = [
        {id: 'base', nombre: `${fh(totalBase)} h todas las semanas`},
        {id: 'mas1', nombre: `${fh(totalBase + 1)} h ${tramo}`, fn: (x) => (clave(x) ? escala(totalBase + 1) : dispo)},
        {id: 'mas2', nombre: `${fh(totalBase + 2)} h ${tramo}`, fn: (x) => (clave(x) ? escala(totalBase + 2) : dispo)},
        {id: 'finde', nombre: `${fh(totalBase)} h + un finde largo al mes (+3,5 h)`,
          fn: (x) => (x.tipo === 'carga' && x.fase !== 'Puesta a punto' && iSem.get(x.lunes) % 4 === 2 ? dispo.map((h, d) => h + (d === 5 ? 2 : d === 6 ? 1.5 : 0)) : dispo)}
      ].map((e) => {
        const r = generar(e.fn || (() => dispo));
        const ll = r.llegada || {ctl: Math.round(c.hoy.ctl), tsb: Math.round(c.hoy.tsb)};
        return {id: e.id, nombre: e.nombre, ctl: ll.ctl, tsb: ll.tsb, pico: Math.max(...r.out.filter((x) => x.tipo !== 'puesta').map((x) => x.ctl)), extra: e.fn ? Math.round(semanasBase.reduce((a, x) => a + e.fn(x).reduce((b, h) => b + h, 0) - totalBase, 0)) : 0};
      }).map((e) => ({...e, alcanza: e.pico >= c.objetivo - 1}));
      // Semana en curso: lo hecho cada día frente a lo previsto y reajuste del resto.
      const real = new Map();
      for (const a of todas) {
        const f = a.fecha.slice(0, 10);
        if (f < lunes0 || f > addDias(lunes0, 6)) continue;
        const r = real.get(f) || {tss: 0, h: 0, acts: []};
        r.tss += T.porId.get(a.id)?.tss || 0; r.h += +a.horas || 0; r.acts.push(a);
        real.set(f, r);
      }
      const s0 = out[0], iHoy = difDias(lunes0, hoy);
      const hecho = [...real.values()].reduce((a, r) => a + r.tss, 0);
      const hoyHecho = real.has(hoy);
      const desde = iHoy + (hoyHecho ? 1 : 0);
      let ajuste = null;
      if (desde <= 6) {
        const previstoResto = s0.sesiones.filter((d) => d.i >= desde).reduce((a, d) => a + d.tss, 0);
        const objetivoResto = Math.max(previstoResto * 0.6, Math.min(previstoResto * 1.15, s0.tss - hecho));
        const fijos = {};
        for (const d of s0.sesiones) if (d.i < desde) fijos[d.i] = {tipo: d.tipo, h: d.h, tss: real.get(d.fecha)?.tss || 0};
        const A2 = construir({lunes: lunes0, fase: s0.fase, tipo: s0.tipo, target: objetivoResto + hecho, dispo: dispoPlan, carreras: s0.cerca, durCarrera, diasCarrera, dias: [desde, 6], fijos, ajustes, niveles: s0.niveles, bloque: s0.bloque, bProxima: s0.bProxima});
        if (Math.abs(objetivoResto - previstoResto) > Math.max(25, previstoResto * 0.1)) ajuste = {previsto: Math.round(previstoResto), nuevo: Math.round(objetivoResto), sesiones: A2};
      }
      const ftpPlan = Number(dash.data('zonas')?.data?.[0]?.ftp) || null;
      const dias = s0.sesiones.map((d) => {
        const r = real.get(d.fecha) || null, aj = ajuste?.sesiones[d.i];
        let estado = null;
        if (d.fecha < hoy || (d.fecha === hoy && r)) {
          if (!d.tss) estado = r && r.tss > 20 ? 'extra' : 'descanso';
          else if (!r) estado = 'no';
          else if (P.suaveCumplida(d, r.acts, ftpPlan)) estado = r.tss >= d.tss * 1.3 ? 'mas' : 'hecho';
          else estado = r.tss >= d.tss * 1.3 ? 'mas' : r.tss >= d.tss * 0.8 ? 'hecho' : r.tss >= d.tss * 0.4 ? 'medias' : 'poco';
        }
        const nuevo = aj && d.fecha >= hoy && !estado && (aj.tipo !== d.tipo || Math.abs(aj.h - d.h) >= 0.25) ? {tipo: aj.tipo, h: aj.h, tss: aj.tss} : null;
        return {...d, dia: DIAS[d.i], real: r ? {tss: Math.round(r.tss), h: r.h, acts: r.acts} : null, estado, nuevo, hoy: d.fecha === hoy};
      });
      // Historia: carga real de las 8 semanas anteriores.
      const historia = [];
      for (let i = 8; i >= 1; i--) {
        const l = addDias(lunes0, -7 * i), fin = addDias(l, 6);
        historia.push({lunes: l, real: Math.round(C.filter((r) => r.fecha >= l && r.fecha <= fin).reduce((a, r) => a + r.carga, 0)), ctl: Math.round(C.find((r) => r.fecha === fin)?.forma ?? 0)});
      }
      // Bloques consecutivos de la misma fase.
      const bloques = [];
      for (const s of out) {
        const u = bloques[bloques.length - 1];
        if (u && u.fase === s.fase) { u.hasta = addDias(s.lunes, 6); u.semanas.push(s); } else bloques.push({fase: s.fase, desde: s.lunes, hasta: addDias(s.lunes, 6), semanas: [s]});
      }
      for (const b of bloques) {
        const carga = b.semanas.filter((s) => s.tipo === 'carga');
        b.horas = carga.length ? carga.reduce((a, s) => a + s.h, 0) / carga.length : b.semanas.reduce((a, s) => a + s.h, 0) / b.semanas.length;
        b.tss = carga.length ? carga.reduce((a, s) => a + s.tss, 0) / carga.length : b.semanas.reduce((a, s) => a + s.tss, 0) / b.semanas.length;
        b.foco = FOCO[b.fase];
      }
      return {A, hoy, dispo, horasDispo: dispo.reduce((a, x) => a + x, 0), horasTope: dispoPlan.reduce((a, x) => a + x, 0), cargaReciente: Math.round(cargaReciente), objetivo: c.objetivo, limitado, horasFaltan,
        semana: {...s0, hecho: Math.round(hecho), dias, ajuste: ajuste && {previsto: ajuste.previsto, nuevo: ajuste.nuevo}},
        semanas: out.map((s) => ({...s, largo: Math.max(0, ...s.sesiones.map((d) => (d.tipo === 'carrera' ? 0 : d.h))), claves: s.sesiones.filter((d) => !['descanso', 'z2', 'recup'].includes(d.tipo)).map((d) => d.tipo)})),
        historia, bloques, escenarios, llegada: llegada ? {ctl: llegada.ctl, tsb: llegada.tsb} : {ctl: Math.round(c.hoy.ctl), tsb: Math.round(c.hoy.tsb)}};
    }
  });

  // ---------- Dibujos ------------------------------------------------------------------
  const COL_FASE = {Base: 'var(--cat-2)', Construcción: 'var(--cat-5)', Específico: 'var(--accent)', Pico: 'var(--cat-6)', 'Puesta a punto': 'var(--cat-3)'};
  // Entreno cumplido: lo hecho llega a lo previsto (o era descanso y descansaste).
  const CUMPLIDO = new Set(['hecho', 'mas', 'descanso']);
  const tick = () => { const t = P.nodo('span', 'pe-tick', '✓'); t.setAttribute('aria-label', 'Hecho'); t.title = 'Hecho'; return t; };
  const ESTADO = {hecho: ['Hecho', 'pe-ok'], mas: ['Más de lo previsto', 'pe-warn'], medias: ['A medias', 'pe-warn'], poco: ['Muy corto', 'pe-bad'], no: ['No hecho', 'pe-bad'], descanso: ['Descansado', 'pe-ok'], extra: ['Entreno extra', 'pe-warn']};
  const plan = () => { const p = dash.data('plan'); return p.status === 'ok' ? p.data : null; };
  const fH = (h) => { const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}` : `${m} min`; };
  const ftpHoy = () => Number(dash.data('zonas').data?.[0]?.ftp) || null;
  const SUAVES_TXT = new Set(['recup', 'z2', 'fondo', 'medio']);
  const cargaTxt = (tipo, h, tss) => { const np = SUAVES_TXT.has(tipo) && P.npPrevista(h, tss, ftpHoy()); return np ? `~${tss} TSS (a unos ${np} W de normalizada)` : `${tss} TSS`; };
  const vatios = (tipo, sem) => { const z = P.zonaSesion(tipo, sem), f = ftpHoy(); return z && f ? (z[0] ? `${Math.round(z[0] * f / 100)}–${Math.round(z[1] * f / 100)} W` : `< ${Math.round(z[1] * f / 100)} W`) : null; };
  const nSemana = (p, lunes) => P.difDias(p.semanas[0].lunes, lunes) / 7 + 1;
  const vacio = (el, msg) => el.replaceChildren(P.nodo('div', 'pe-empty', msg));
  const stat = (k, v, u, sub, cls) => {
    const c = P.nodo('div', 'pe-stat'), pv = P.nodo('p', 'pe-v');
    pv.append(P.nodo('span', null, v)); if (u) pv.append(P.nodo('small', null, u));
    c.append(P.nodo('p', 'pe-k', k), pv, P.nodo('p', 'pe-s' + (cls ? ' ' + cls : ''), sub));
    return c;
  };
  const tipoSemana = (s) => (s.tipo === 'descarga' ? 'Descarga' : s.tipo === 'carrera' ? 'Semana de carrera' : s.tipo === 'puesta' ? 'Puesta a punto' : 'Carga');

  const fichaSesion = (d, s) => {
    const t = TIPOS[d.tipo], bloques = [];
    if (d.real?.acts?.length) {
      const ul = P.nodo('div', 'pe-plan-acts');
      for (const a of d.real.acts) ul.append(P.enlaceStrava(a.id, `${a.nombre} · ${fH(+a.horas || 0)}`));
      bloques.push(P.nodo('p', 'pe-s', 'Lo que hiciste:'), ul);
    }
    P.ficha({titulo: d.carrera ? d.carrera.nombre : t.n, sub: `${d.dia} ${P.fFecha(P.parse(d.fecha))} · Fase ${s.fase.toLowerCase()} · ${tipoSemana(s).toLowerCase()}`,
      datos: [['Qué hacer', P.textoSesion(d.tipo, d.h, s.niveles?.[d.tipo] ?? s.nivel, d.fecha, s.tipo, ftpHoy(), s.bloque)], ['Duración', d.h ? fH(d.h) : null], ['Vatios (normalizada)', vatios(d.tipo, s.tipo)], ['Carga prevista', d.tss ? cargaTxt(d.tipo, d.h, d.tss) : null],
        ['Reajustado', d.nuevo ? `${TIPOS[d.nuevo.tipo].n} · ${fH(d.nuevo.h)} · ${d.nuevo.tss} TSS` : null],
        ['Ajuste', d.ajustado ? 'Cambiado en tu revisión semanal' : null], ['Hecho', d.real ? `${fH(d.real.h)} · ${d.real.tss} TSS` : null], ['Estado', d.estado ? ESTADO[d.estado][0] : null]], bloques});
  };

  dash.draw('plan_sub', (el) => {
    const p = plan();
    el.replaceChildren();
    if (!p) return;
    el.append(`Generado con tu forma, tu carga de las últimas semanas (${P.fInt(p.cargaReciente)} TSS de media) y tu FTP hasta la ${p.A.nombre}. Manda la carga: las horas de cada semana son las que hacen falta para cumplirla. Se recalcula con cada actualización de Strava según lo que haces. `);
    const rv = dash.data('revision').data?.[0]?.fecha;
    const dias = rv ? P.difDias(rv, dash.hoyLocal()) : null;
    el.append(P.nodo('span', dias == null || dias > 8 ? 'pe-warn' : '', rv ? `Última revisión semanal: ${FECHA_LARGA(rv)}${dias === 0 ? ' (hoy)' : dias === 1 ? ' (ayer)' : ` (hace ${dias} días)`}.` : 'Primera revisión semanal: el lunes a las 7:52.'));
  });

  dash.draw('plan', (el) => {
    const p = plan();
    if (!p) return vacio(el, 'El plan aparece cuando hay una carrera con prioridad A en el calendario (secreto PANEL_CARRERAS).');
    el.replaceChildren();
    const m = P.metrics.plan || 'semana';
    if (m === 'semana') semana(el, p); else if (m === 'meses') meses(el, p); else largo(el, p);
  });

  // Horas de la semana: lo ya hecho (días pasados y hoy si ya entrenaste) más lo que queda
  // por hacer según el plan reajustado, no el plan original del lunes.
  const horasSemana = (s) => {
    let hecho = 0, queda = 0;
    for (const d of s.dias) {
      if (d.real) hecho += d.real.h;
      else if (d.fecha >= dash.hoyLocal()) queda += d.nuevo ? d.nuevo.h : d.h;
    }
    return {hecho, queda, total: hecho + queda};
  };
  const horasTile = (s) => {
    const H = horasSemana(s), f = (x) => P.f1(x).replace(',0', '');
    const larga = fH(Math.max(0, ...s.dias.filter((d) => d.tipo !== 'carrera' && !d.real && !d.estado).map((d) => (d.nuevo ? d.nuevo.h : d.h))));
    return stat('Horas de la semana', f(H.total), 'h', H.hecho ? `${f(H.hecho)} h hechas + ${f(H.queda)} h por hacer` : `Larga: ${larga}`, H.total > s.h * 1.3 ? 'pe-warn' : '');
  };
  P.horasSemana = horasSemana;

  function semana(el, p) {
    const s = p.semana, pct = s.tss ? Math.min(100, Math.round(s.hecho / s.tss * 100)) : 0;
    const tiles = P.nodo('div', 'pe-stats3');
    const carga = stat('Carga de la semana', P.fInt(s.hecho), `/ ${P.fInt(s.tss)}`, `TSS · ${pct} % hecho`, pct >= 90 ? 'pe-ok' : '');
    const barra = P.nodo('div', 'pe-plan-bar'), relleno = P.nodo('i'); relleno.style.width = pct + '%'; barra.append(relleno); carga.append(barra);
    tiles.append(stat(`Semana ${nSemana(p, s.lunes)} de ${p.semanas.length}`, s.fase, '', tipoSemana(s)), carga,
      horasTile(s));
    el.append(tiles);
    if (s.ajuste) el.append(P.nodo('p', 'pe-alerta pe-alerta-warn', s.ajuste.nuevo < s.ajuste.previsto
      ? `Llevas más carga de la prevista: el resto de la semana baja de ${s.ajuste.previsto} a ${s.ajuste.nuevo} TSS.`
      : `Vas por detrás: el resto de la semana sube de ${s.ajuste.previsto} a ${s.ajuste.nuevo} TSS, sin pasarte de tus horas.`));
    el.append(P.nodo('p', 'pe-s pe-plan-foco', FOCO[s.tipo === 'descarga' ? 'Descarga' : s.fase]));
    const lista = P.nodo('div', 'pe-plan-dias');
    for (const d of s.dias) {
      const t = TIPOS[d.nuevo?.tipo || d.tipo], hh = d.nuevo ? d.nuevo.h : d.h, tss = d.nuevo ? d.nuevo.tss : d.tss;
      const c = P.nodo('div', `pe-plan-dia pe-plan-${d.tipo}${d.hoy ? ' pe-plan-hoy' : ''}${d.estado ? ' pe-plan-pasado' : ''}`);
      const top = P.nodo('p', 'pe-plan-top');
      top.append(P.nodo('b', null, `${d.dia.slice(0, 3)} ${P.parse(d.fecha).getUTCDate()}`), P.nodo('span', 'pe-badge' + (['descanso', 'recup', 'z2'].includes(d.nuevo?.tipo || d.tipo) ? ' pe-badge-b' : ''), d.carrera ? d.carrera.nombre : t.n));
      if (d.hoy) top.append(P.nodo('span', 'pe-plan-chip', 'Hoy'));
      if (CUMPLIDO.has(d.estado)) { top.append(tick()); c.classList.add('pe-plan-ok'); }
      c.append(top);
      const linea = [hh ? fH(hh) : null, tss ? `${tss} TSS` : null, d.tipo !== 'carrera' ? vatios(d.nuevo?.tipo || d.tipo) : null].filter(Boolean).join(' · ');
      if (linea) c.append(P.nodo('p', 'pe-plan-l', linea));
      if (d.ajustado) c.append(P.nodo('p', 'pe-s pe-plan-aj', 'Ajustado en tu revisión semanal'));
      if (d.nuevo) c.append(P.nodo('p', 'pe-s pe-plan-aj', `Reajustado (antes: ${TIPOS[d.tipo].n.toLowerCase()}${d.h ? `, ${fH(d.h)}` : ''})`));
      if (d.estado) {
        const [txt, cls] = ESTADO[d.estado];
        c.append(P.nodo('p', `pe-s ${cls}`, d.real ? `${txt}: ${fH(d.real.h)} · ${d.real.tss} TSS` : txt));
      }
      c.tabIndex = 0; c.classList.add('pe-fila');
      c.addEventListener('click', () => fichaSesion(d, s));
      c.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fichaSesion(d, s); } });
      lista.append(c);
    }
    el.append(lista);
  }

  function largo(el, p) {
    const tiles = P.nodo('div', 'pe-stats3');
    const pico = Math.max(...p.semanas.map((s) => s.tss));
    tiles.append(stat('Semanas hasta la carrera', String(p.semanas.length), '', `${p.bloques.length} bloques · descarga cada 4 semanas`),
      stat('Semana más cargada', P.fInt(pico), 'TSS', `${fH(p.semanas.find((s) => s.tss === pico).h)} de entreno`),
      stat('Llegada prevista', `${P.fInt(p.llegada.ctl)} · ${p.llegada.tsb > 0 ? '+' : ''}${P.fInt(p.llegada.tsb)}`, '', 'Forma · frescura el día de la carrera', p.llegada.tsb >= 3 && p.llegada.tsb <= 20 ? 'pe-ok' : 'pe-warn'));
    el.append(tiles);
    if (p.limitado) el.append(P.nodo('p', 'pe-alerta pe-alerta-warn', `Ni con hasta ${P.f1(p.horasTope).replace(',0', '')} h por semana llegas a la forma objetivo (${p.objetivo}). Hará falta más tiempo, sobre todo el fin de semana${p.horasFaltan ? `: unas ${P.fInt(p.horasFaltan)} h más hasta la puesta a punto` : ''}.`));
    const fig = P.nodo('div', 'pe-fig pe-plan-fig'); el.append(fig);
    grafico(fig, p);
    const ley = P.nodo('p', 'pe-sub pe-plan-ley');
    for (const [f, c] of Object.entries(COL_FASE)) { const k = P.nodo('span', 'pe-sw'); k.style.background = c; ley.append(k, f + ' '); }
    const kr = P.nodo('span', 'pe-sw'); kr.style.background = 'var(--ref)'; ley.append(kr, 'Hecho ');
    const kl = P.nodo('span', 'pe-key-l'); kl.style.setProperty('--c', 'var(--c-forma)'); ley.append(kl, 'Forma prevista');
    el.append(ley);
    if (p.escenarios?.length) {
      el.append(P.nodo('h3', 'pe-h3', '¿Y si entrenas más horas?'), P.nodo('p', 'pe-sub', `Forma máxima antes de la puesta a punto (objetivo: ${p.objetivo}), forma · frescura el día de la ${p.A.nombre} y horas de más que tendrías que buscar hasta la carrera.`));
      const tw = P.nodo('div', 'pe-scroll'), t = P.nodo('table', 'pe-t pe-plan-esc'), th = P.nodo('thead'), tr0 = P.nodo('tr');
      tr0.append(P.nodo('th', null, 'Opción'), P.nodo('th', 'n', 'Forma máx.'), P.nodo('th', 'n', 'Día D'), P.nodo('th', 'n', 'Horas +'));
      th.append(tr0); t.append(th);
      const tb = P.nodo('tbody');
      for (const e of p.escenarios) {
        const tr = P.nodo('tr', e.id === 'base' ? 'pe-plan-esc-base' : '');
        const nm = P.nodo('td'); nm.append(e.nombre); if (e.id === 'base') nm.append(P.nodo('span', 'pe-plan-chip pe-plan-chip-b', 'Ahora'));
        const fo = P.nodo('td', 'n ' + (e.alcanza ? 'pe-ok' : 'pe-warn'), `${P.fInt(e.pico)}${e.alcanza ? ' ✓' : ''}`);
        tr.append(nm, fo, P.nodo('td', 'n', `${P.fInt(e.ctl)} · ${e.tsb > 0 ? '+' : ''}${P.fInt(e.tsb)}`), P.nodo('td', 'n', e.id === 'base' ? '—' : `+${P.fInt(e.extra)} h`));
        tb.append(tr);
      }
      t.append(tb); tw.append(t); el.append(tw);
      const baseE = p.escenarios.find((x) => x.id === 'base'), mejor = baseE.alcanza ? null : p.escenarios.filter((e) => e.id !== 'base' && e.alcanza).sort((a, b) => a.extra - b.extra)[0];
      if (baseE.alcanza) el.append(P.nodo('p', 'pe-s pe-note', 'Con tus horas actuales ya llegas a la forma objetivo: más horas no cambian el plan.'));
      else if (!mejor) el.append(P.nodo('p', 'pe-s pe-note', 'Ninguna de estas opciones llega al objetivo: el plan hace lo que cabe y te acerca todo lo posible.'));
      if (mejor) el.append(P.nodo('p', 'pe-s pe-note', `Con «${mejor.nombre}» llegarías a la forma objetivo. Si te encaja, cambia tus horas en el secreto PANEL_SEMANA o pídemelo y lo ajusto.`));
    }
    const bl = P.nodo('div', 'pe-hitos pe-plan-bloques');
    for (const b of p.bloques) {
      const h = P.nodo('div', 'pe-hito'); h.style.boxShadow = `inset 3px 0 0 ${COL_FASE[b.fase]}`;
      const t = P.nodo('p', 'pe-hito-t'); t.append(P.nodo('b', null, b.fase), ` · ${P.fFecha(P.parse(b.desde))} – ${P.fFecha(P.parse(b.hasta))}`);
      const carreras = b.semanas.flatMap((s) => s.carreras).map((c) => c.nombre);
      h.append(t, P.nodo('p', 'pe-s', `${b.semanas.length} ${b.semanas.length === 1 ? 'semana' : 'semanas'} · unas ${P.f1(b.horas).replace(',0', '')} h y ${P.fInt(b.tss)} TSS por semana · ${b.foco}${carreras.length ? ` Carreras: ${carreras.join(', ')}.` : ''}`));
      bl.append(h);
    }
    el.append(P.nodo('h3', 'pe-h3', 'Bloques'), bl);
  }

  // Por meses: las semanas de cada mes (una semana es del mes en el que cae su jueves).
  const MESES_N = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const mesDe = (lunes) => addDias(lunes, 3).slice(0, 7);
  const sesionesDe = (p, s, i) => (i === 0 ? p.semana.dias.map((d) => ({...d, ...(d.nuevo ? {tipo: d.nuevo.tipo, h: d.nuevo.h, tss: d.nuevo.tss} : {})})) : s.sesiones);
  const fichaSemana = (p, s, i) => {
    const datos = sesionesDe(p, s, i).map((d) => {
      const t = TIPOS[d.tipo], dd = P.parse(d.fecha);
      const txt = [d.carrera ? d.carrera.nombre : t.n, d.h ? fH(d.h) : null, d.tss ? `${d.tss} TSS` : null, d.tipo !== 'carrera' ? vatios(d.tipo) : null].filter(Boolean).join(' · ');
      return [`${DIAS[(dd.getUTCDay() + 6) % 7].slice(0, 3)} ${dd.getUTCDate()}`, txt + (d.estado ? ` — ${ESTADO[d.estado][0].toLowerCase()}` : '') + (d.ajustado ? ' (ajustado en la revisión)' : '')];
    });
    P.ficha({titulo: `Semana del ${P.fFecha(P.parse(s.lunes))}`, sub: `${s.fase} · ${tipoSemana(s)} · ${fH(s.h)} · ${P.fInt(s.tss)} TSS${s.ctl ? ` · forma prevista al final: ${s.ctl}` : ''}`,
      datos, bloques: [P.nodo('p', 'pe-s', FOCO[s.tipo === 'descarga' ? 'Descarga' : s.fase] || '')]});
  };
  function meses(el, p) {
    const grupos = [];
    p.semanas.forEach((s, i) => { const k = mesDe(s.lunes); let g = grupos[grupos.length - 1]; if (!g || g.mes !== k) grupos.push(g = {mes: k, semanas: []}); g.semanas.push({s, i}); });
    let sel = P.metrics.planMes;
    if (!grupos.some((g) => g.mes === sel)) sel = grupos[0].mes;
    const chips = P.nodo('div', 'pe-tabs pe-plan-meses');
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Mes');
    for (const g of grupos) {
      const b = P.nodo('button', null, `${MESES_N[+g.mes.slice(5) - 1].slice(0, 3)}${g.mes.slice(0, 4) !== p.hoy.slice(0, 4) ? ' ' + g.mes.slice(2, 4) : ''}`);
      b.type = 'button'; b.setAttribute('aria-pressed', String(g.mes === sel));
      b.addEventListener('click', () => { P.metrics.planMes = g.mes; dash.draw('plan'); });
      chips.append(b);
    }
    el.append(chips);
    const g = grupos.find((x) => x.mes === sel);
    const h = g.semanas.reduce((a, x) => a + x.s.h, 0), tss = g.semanas.reduce((a, x) => a + x.s.tss, 0);
    const fases = [...new Set(g.semanas.map((x) => x.s.fase))].join(' → ').toLowerCase();
    const carreras = g.semanas.flatMap((x) => x.s.carreras).map((c) => c.nombre);
    el.append(P.nodo('p', 'pe-s pe-plan-foco', `${MESES_N[+sel.slice(5) - 1]} ${sel.slice(0, 4)}: ${g.semanas.length} semanas · ${P.fInt(h)} h · ${P.fInt(tss)} TSS · fase ${fases}${carreras.length ? ` · carreras: ${carreras.join(', ')}` : ''}.`));
    const lista = P.nodo('div', 'pe-plan-sems');
    for (const {s, i} of g.semanas) {
      const c = P.nodo('div', `pe-plan-sem pe-fila${i === 0 ? ' pe-plan-hoy' : ''}`);
      c.style.boxShadow = `inset 3px 0 0 ${COL_FASE[s.fase]}`;
      const top = P.nodo('p', 'pe-plan-top');
      top.append(P.nodo('b', null, `Semana del ${P.fFecha(P.parse(s.lunes))}`), P.nodo('span', 'pe-badge' + (s.tipo === 'carga' ? '' : ' pe-badge-b'), `${s.fase} · ${tipoSemana(s).toLowerCase()}`));
      if (i === 0) top.append(P.nodo('span', 'pe-plan-chip', 'Esta semana'));
      c.append(top, P.nodo('p', 'pe-plan-l', `${fH(s.h)} · ${P.fInt(s.tss)} TSS · larga ${fH(s.largo)}${s.ctl ? ` · forma ${s.ctl}` : ''}`));
      const ses = P.nodo('p', 'pe-plan-mini');
      for (const d of sesionesDe(p, s, i)) {
        const dd = P.parse(d.fecha), t = TIPOS[d.tipo];
        const k = P.nodo('span', `pe-plan-ms pe-plan-${d.tipo}`, `${['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'][(dd.getUTCDay() + 6) % 7]} ${d.carrera ? d.carrera.nombre.split(' ').slice(0, 2).join(' ') : d.tipo === 'descanso' ? '—' : t.n.replace(/^Rodaje /, '')}`);
        k.title = `${t.n}${d.h ? ' · ' + fH(d.h) : ''}`;
        if (CUMPLIDO.has(d.estado)) { k.classList.add('pe-plan-ms-ok'); k.append(' ✓'); }
        ses.append(k);
      }
      c.append(ses);
      c.tabIndex = 0;
      c.addEventListener('click', () => fichaSemana(p, s, i));
      c.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fichaSemana(p, s, i); } });
      lista.append(c);
    }
    el.append(lista);
  }

  function grafico(el, p) {
    const filas = [...p.historia.map((h) => ({lunes: h.lunes, real: h.real, ctl: h.ctl, pasado: true})),
      ...p.semanas.map((s, i) => ({...s, real: i === 0 ? p.semana.hecho : null}))];
    const W = el.clientWidth || 600, H = Math.max(220, Math.min(300, W * 0.5)), mg = {t: 30, r: 34, b: 24, l: 40};
    const x = d3.scaleBand(filas.map((f) => f.lunes), [mg.l, W - mg.r]).padding(0.18);
    const yS = d3.scaleLinear([0, d3.max(filas, (f) => Math.max(f.tss || 0, f.real || 0)) * 1.1 || 1], [H - mg.b, mg.t]).nice();
    const yC = d3.scaleLinear([0, d3.max(filas, (f) => f.ctl || 0) * 1.15 || 1], [H - mg.b, mg.t]).nice();
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Carga semanal prevista hasta la ${p.A.nombre}`);
    const g = svg.append('g').attr('class', 'grid');
    for (const t of yS.ticks(4)) {
      g.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', Math.round(yS(t)) + 0.5).attr('y2', Math.round(yS(t)) + 0.5);
      svg.append('text').attr('x', mg.l - 6).attr('y', yS(t) + 4).attr('text-anchor', 'end').text(t);
    }
    for (const t of yC.ticks(3)) svg.append('text').attr('x', W - mg.r + 6).attr('y', yC(t) + 4).style('fill', 'var(--c-forma)').text(t);
    const bw = x.bandwidth();
    for (const f of filas) {
      if (f.tss != null) svg.append('rect').attr('x', x(f.lunes)).attr('width', bw).attr('y', yS(f.tss)).attr('height', yS(0) - yS(f.tss)).attr('rx', 2)
        .style('fill', COL_FASE[f.fase]).style('fill-opacity', f.tipo === 'descarga' || f.tipo === 'puesta' ? 0.4 : 0.8);
      if (f.real != null) svg.append('rect').attr('x', x(f.lunes) + (f.pasado ? 0 : bw * 0.25)).attr('width', f.pasado ? bw : bw * 0.5).attr('y', yS(f.real)).attr('height', yS(0) - yS(f.real)).attr('rx', 2).style('fill', 'var(--ref)');
      for (const c of f.carreras || []) {
        const cx = x(f.lunes) + bw * (P.difDias(f.lunes, c.fecha) + 0.5) / 7;
        svg.append('path').attr('d', d3.symbol(d3.symbolTriangle, c.prioridad === 'A' ? 70 : 40)()).attr('transform', `translate(${cx},${mg.t - 12}) rotate(180)`).style('fill', c.prioridad === 'A' ? 'var(--accent)' : 'var(--fg)');
        if (c.prioridad === 'A' || W >= 560) svg.append('text').attr('class', 'halo' + (c.prioridad === 'A' ? ' lbl' : '')).attr('x', cx).attr('y', mg.t - 20).attr('text-anchor', cx > W - 60 ? 'end' : 'middle').text(c.nombre.split(' ').slice(0, c.prioridad === 'A' ? 3 : 1).join(' '));
      }
    }
    const linea = filas.filter((f) => f.ctl);
    svg.append('path').attr('d', d3.line().x((f) => x(f.lunes) + bw / 2).y((f) => yC(f.ctl)).curve(d3.curveMonotoneX)(linea)).style('fill', 'none').style('stroke', 'var(--c-forma)').style('stroke-width', 2.25);
    const hoyX = x(p.semanas[0].lunes) - x.step() * x.paddingInner() / 2;
    svg.append('line').attr('x1', hoyX).attr('x2', hoyX).attr('y1', mg.t).attr('y2', H - mg.b).style('stroke', 'var(--line)');
    const meses = filas.filter((f, i) => i === 0 || f.lunes.slice(5, 7) !== filas[i - 1].lunes.slice(5, 7));
    svg.append('g').selectAll('text').data(meses.filter((f, i) => W >= 560 || i % 2 === 0)).join('text').attr('x', (f) => x(f.lunes)).attr('y', H - 6).text((f) => P.MES[Number(f.lunes.slice(5, 7)) - 1]);
    el.replaceChildren(svg.node());
    const t = P.nodo('div', 'pe-tip'); t.hidden = true; el.append(t);
    const mostrar = (px) => {
      const i = Math.max(0, Math.min(filas.length - 1, Math.floor((px - mg.l) / x.step()))), f = filas[i];
      t.replaceChildren(P.nodo('b', null, `Semana del ${P.fFecha(P.parse(f.lunes))}${f.fase ? ` · ${f.fase}` : ''}`));
      const fila = (col, k, v) => { const s = P.nodo('span'); const ii = P.nodo('i'); ii.style.background = col; s.append(ii, k, P.nodo('em', null, v)); t.append(s); };
      if (f.tss != null) fila(COL_FASE[f.fase], tipoSemana(f), `${f.tss} TSS · ${fH(f.h)}`);
      if (f.real != null) fila('var(--ref)', 'Hecho', `${f.real} TSS`);
      if (f.ctl) fila('var(--c-forma)', f.pasado ? 'Forma' : 'Forma prevista', P.fInt(f.ctl));
      for (const c of f.carreras || []) fila('var(--accent)', c.nombre, P.fFecha(P.parse(c.fecha)));
      t.hidden = false;
      const w = t.offsetWidth; t.style.left = Math.max(0, Math.min(W - w, x(f.lunes) + bw / 2 - w / 2)) + 'px'; t.style.top = mg.t + 'px';
    };
    let px = null;
    svg.attr('tabindex', 0).classed('pe-interactivo', true)
      .on('pointermove pointerdown', (ev) => { px = d3.pointer(ev)[0]; mostrar(px); })
      .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') t.hidden = true; })
      .on('keydown', (ev) => { if (ev.key === 'Escape') t.hidden = true; if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); px = Math.max(mg.l, Math.min(W - mg.r - 1, (px ?? x(p.semanas[0].lunes)) + (ev.key === 'ArrowRight' ? 1 : -1) * x.step())); mostrar(px); } })
      .on('blur', () => { t.hidden = true; });
  }

  // ---------- Vista «Hoy»: lo que toca hoy y cómo estás ---------------------------------
  const FECHA_LARGA = (f) => { const d = P.parse(f); return `${DIAS[(d.getUTCDay() + 6) % 7].toLowerCase()} ${d.getUTCDate()} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getUTCMonth()]}`; };
  // Semáforo: qué hacer hoy con la sesión según la carga y tus sensaciones.
  const DURAS = new Set(['ss', 'umbral', 'vo2', 'test', 'tempo', 'fuerza', 'fondo', 'simulacro', 'medio']);
  const SEM_N = {verde: 'Verde', ambar: 'Ámbar', rojo: 'Rojo'};
  P.fraseSemaforo = (color, tipo) => {
    const dura = DURAS.has(tipo), libre = !tipo || tipo === 'descanso';
    if (color === 'verde') return libre ? 'Todo en orden: disfruta del descanso.' : 'Todo en orden: haz la sesión tal cual.';
    if (color === 'ambar') return libre ? 'Descansa de verdad hoy: te viene bien.' : dura ? 'Hazla, pero suavízala: quita una serie o ve a la parte baja de la zona. Si en el calentamiento las piernas no responden, cámbiala por Z2.' : 'Hazla tal cual, sin alargarla.';
    return libre ? 'Descansa: hoy toca recuperar.' : dura ? 'Hoy no: cambia la sesión por 1 h muy suave o descansa.' : 'Como mucho 1 h muy suave, o descansa.';
  };
  function semaforo(d) {
    const S = dash.data('semaforo').data;
    if (!S) return null;
    const tipo = d ? (d.carrera ? 'carrera' : d.nuevo?.tipo || d.tipo) : null;
    const hecho = !!(d && d.real && CUMPLIDO.has(d.estado));
    const caja = P.nodo('div', `pe-semaforo pe-sem-${S.color}`);
    caja.append(P.nodo('span', 'pe-sem-luz'));
    const txt = P.nodo('div');
    txt.append(P.nodo('b', null, `Semáforo ${SEM_N[S.color].toLowerCase()}`));
    txt.append(P.nodo('p', 'pe-s', hecho ? 'Sesión de hoy ya hecha. Mañana se recalcula con tus notas.' : tipo === 'carrera' ? 'Día de carrera: sal a tu ritmo.' : P.fraseSemaforo(S.color, tipo)));
    const por = S.motivos.length ? `Por: ${S.motivos.join(', ')}.` : 'Carga equilibrada y buenas sensaciones.';
    txt.append(P.nodo('p', 'pe-s pe-sem-por', S.sinNotas ? `${por} Sin notas de hoy: apúntalas en «Anotar cómo estás» para afinarlo.` : por));
    caja.append(txt);
    return caja;
  }

  dash.draw('hoy_vista', (el) => {
    const p = plan(), H = dash.data('hoy').data, cm = dash.data('camino');
    const c = cm.status === 'ok' ? cm.data : null;
    el.replaceChildren();
    const hoy = dash.hoyLocal();
    el.append(P.nodo('p', 'pe-eyebrow', `Hoy · ${FECHA_LARGA(hoy)}`));
    const d = p?.semana.dias.find((x) => x.hoy), s = p?.semana;
    const caja = P.nodo('div', 'pe-hoy-sesion');
    if (d) {
      const tipo = d.nuevo?.tipo || d.tipo, t = TIPOS[tipo], h = d.nuevo ? d.nuevo.h : d.h, tss = d.nuevo ? d.nuevo.tss : d.tss;
      const tit = P.nodo('h2', 'pe-h1 pe-hoy-t', d.carrera ? d.carrera.nombre : t.n);
      if (CUMPLIDO.has(d.estado)) { tit.append(' ', tick()); tit.style.display = 'flex'; tit.style.alignItems = 'center'; tit.style.gap = '8px'; }
      caja.append(tit);
      const linea = [h ? fH(h) : null, tss ? `${SUAVES_TXT.has(tipo) ? '~' : ''}${tss} TSS` : null, tipo !== 'carrera' && vatios(tipo, s?.tipo) ? `${vatios(tipo, s?.tipo)} NP` : null].filter(Boolean).join(' · ');
      if (linea) caja.append(P.nodo('p', 'pe-hoy-l', linea));
      caja.append(P.nodo('p', 'pe-s', P.textoSesion(tipo, h, s?.niveles?.[tipo] ?? s?.nivel, d.fecha, s?.tipo, ftpHoy(), s?.bloque)));
      const np = SUAVES_TXT.has(tipo) && P.npPrevista(h, tss, ftpHoy());
      if (np && !d.real) caja.append(P.nodo('p', 'pe-s', s?.tipo === 'descarga' && tipo === 'z2' ? `Los ${tss} TSS salen a unos ${np} W de normalizada, en la parte baja del rango.` : `Los ${tss} TSS salen a unos ${np} W de normalizada, el centro del rango. Más abajo salen menos y la sesión cuenta como hecha igual.`));
      if (d.ajustado) caja.append(P.nodo('p', 'pe-s pe-plan-aj', 'Ajustado en tu revisión semanal'));
      else if (d.nuevo) caja.append(P.nodo('p', 'pe-s pe-plan-aj', 'Reajustado según lo que llevas de semana'));
      if (d.real) {
        const [txt, cls] = ESTADO[d.estado] || ['Hecho', 'pe-ok'];
        caja.append(P.nodo('p', `pe-s ${cls}`, `${txt}: ${fH(d.real.h)} · ${d.real.tss} TSS`));
      }
      caja.tabIndex = 0; caja.classList.add('pe-fila');
      caja.addEventListener('click', () => fichaSesion(d, s));
      caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fichaSesion(d, s); } });
    } else caja.append(P.nodo('p', 'pe-s', 'Añade una carrera A en el calendario para ver aquí la sesión de cada día.'));
    el.append(caja);
    const sem = semaforo(d);
    if (sem) el.insertBefore(sem, caja);
    // Mañana
    const iHoy = p ? p.semana.dias.findIndex((x) => x.hoy) : -1;
    const man = iHoy >= 0 && iHoy < 6 ? p.semana.dias[iHoy + 1] : p?.semanas?.[1] ? null : null;
    // Para hoy: lo que dicen las guías (comida, pesas, material, ritmo) de este día.
    const G = (dash.data('guias')?.data || [])[0];
    const proximos = new Map((p?.semanas || []).flatMap((w) => w.sesiones || []).map((x) => [x.fecha, x.tipo]));
    for (const x of p?.semana?.dias || []) proximos.set(x.fecha, x.nuevo?.tipo || x.tipo);
    if (man) {
      const tm = TIPOS[man.nuevo?.tipo || man.tipo]; const hm = man.nuevo ? man.nuevo.h : man.h;
      const pm = G && P.pesasCorto ? P.pesasCorto(G, {fecha: man.fecha, sem: s?.tipo, proximos, calendario: dash.data('calendario')?.data || []}) : null;
      el.append(P.nodo('p', 'pe-s pe-hoy-man', `Mañana: ${man.carrera ? man.carrera.nombre : tm.n}${hm ? ` · ${fH(hm)}` : ''}${pm ? ` · ${pm}` : ''}`));
    }
    if (G && P.guiasDia) {
      const tipo = d ? d.nuevo?.tipo || d.tipo : null, h = d ? (d.nuevo ? d.nuevo.h : d.h) : 0;
      const cg = P.cajaGuias(P.guiasDia(G, {fecha: hoy, tipo, h, sem: s?.tipo, ftp: ftpHoy(), proximos, calendario: dash.data('calendario')?.data || []}));
      if (cg) el.append(cg);
    }
    const hc = P.cajaHidratos?.();
    if (hc) el.append(hc);
    // Estado
    const st = P.nodo('div', 'pe-stats3 pe-hoy-stats');
    if (H) {
      const cls = {ok: 'pe-ok', warn: 'pe-warn', bad: 'pe-bad', '': ''};
      st.append(stat('Frescura', (H.frescura > 0 ? '+' : '') + P.fInt(H.frescura), '', H.estado[0], cls[H.estado[1]]),
        stat('Forma', P.fInt(H.forma), c && !c.sinA ? `/ ${c.objetivo}` : '', `${H.rampa >= 0 ? '+' : '−'}${P.f1(Math.abs(H.rampa))} esta semana`));
    }
    if (c && !c.sinA) st.append(stat(c.A.nombre.replace(/^(la|el)\s+/i, ''), P.fInt(c.dias), c.dias === 1 ? 'día' : 'días', s ? `Semana: ${P.fInt(s.hecho)} / ${P.fInt(s.tss)} TSS` : c.fase));
    // Columna lateral (en pantalla ancha): estado y tiempo. El de mañana, desde las 17 h.
    const lado = P.nodo('div', 'pe-hoy-lado');
    if (st.children.length) lado.append(st);
    const manana = new Date(Date.parse(`${hoy}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
    const tiempo = P.tiempoHoy?.(hoy, new Date().getHours() >= 17 ? manana : null);
    if (tiempo) lado.append(tiempo);
    if (lado.children.length) el.append(lado);
    if (H?.alertas?.length) for (const [nivel, txt] of H.alertas) el.append(P.nodo('p', `pe-alerta pe-alerta-${nivel}`, txt));
    const S = dash.data('sens').data;
    if (S?.alertas?.length) for (const [nivel, txt] of S.alertas) el.append(P.nodo('p', `pe-alerta pe-alerta-${nivel}`, txt));
    const IV = dash.data('intervals_cmp').data;
    if (IV?.alertas?.length) for (const [nivel, txt] of IV.alertas) el.append(P.nodo('p', `pe-alerta pe-alerta-${nivel}`, txt));
  });
}
