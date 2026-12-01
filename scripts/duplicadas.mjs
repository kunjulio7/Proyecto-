// Detecta actividades grabadas dos veces (dos dispositivos, Zwift + Garmin…): mismo
// tipo de deporte y más del 80 % del tiempo solapado. Se marca como duplicada la que
// tiene menos datos, para que no sume dos veces en el panel.

const familia = (d) => (/Ride$/.test(d) ? 'bici' : /Run$/.test(d) ? 'correr' : /Walk|Hike/.test(d) ? 'andar' : d);
const calidad = (a) => (a.np != null ? 4 : 0) + (a.fc != null ? 2 : 0) + (a.manual ? -5 : 0) + (a.km || 0) / 1000;

export function marcarDuplicadas(actividades) {
  const lista = actividades.filter((a) => a.ts).map((a) => ({a, ini: a.ts, fin: a.ts + Math.max(a.tiempo_s || 0, (a.horas || 0) * 3600, 60)}))
    .sort((x, y) => x.ini - y.ini);
  let n = 0;
  for (const x of lista) x.a.dup = false;
  for (let i = 0; i < lista.length; i++) {
    const x = lista[i];
    for (let j = i + 1; j < lista.length && lista[j].ini < x.fin; j++) {
      const y = lista[j];
      if (x.a.dup || y.a.dup || familia(x.a.deporte) !== familia(y.a.deporte)) continue;
      const solape = Math.min(x.fin, y.fin) - y.ini;
      if (solape > 0.8 * Math.min(x.fin - x.ini, y.fin - y.ini)) {
        (calidad(x.a) >= calidad(y.a) ? y.a : x.a).dup = true;
        n++;
      }
    }
  }
  return n;
}
