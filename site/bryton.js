// Página de prueba: conecta con el Bryton y lee batería y FTP. No cambia nada en él.
(() => {
  const B = window.BrytonCanal;
  const $ = (id) => document.getElementById(id);
  const lineas = [];
  const traza = (sentido, texto) => {
    lineas.push(`${sentido} ${texto}`);
    $('registro').textContent = lineas.join('\n');
  };
  const estado = (texto, clase = '') => { $('estado').textContent = texto; $('estado').className = `pe-msg ${clase}`; };

  if (!navigator.bluetooth) {
    $('sin-bluetooth').hidden = false;
    $('conectar').hidden = true;
    $('todos').hidden = true;
    return;
  }

  // Un dato que falla no impide leer los demás.
  async function dato(id, leer, texto) {
    try {
      const v = await leer();
      $(id).textContent = v === null ? 'respuesta no reconocida' : texto(v);
      return v;
    } catch (e) {
      $(id).textContent = e.message;
      traza('!', `${id}: ${e.message}`);
      return null;
    }
  }

  async function probar(todos) {
    lineas.length = 0;
    traza('·', todos ? 'buscando cualquier aparato' : 'buscando Bryton');
    $('conectar').disabled = $('todos').disabled = true;
    let ap = null, paso = 'elegir el aparato';
    try {
      estado('Elige tu Bryton en la lista…');
      ap = await navigator.bluetooth.requestDevice({
        ...(todos ? {acceptAllDevices: true} : {filters: [{services: [B.ANUNCIO]}]}),
        optionalServices: [B.SERVICIO]
      });
      $('resultado').hidden = false;
      for (const id of ['bateria', 'ftp', 'entrenos', 'nutricion']) $(id).textContent = '…';
      $('nombre').textContent = ap.name || 'sin nombre';
      traza('·', `aparato: ${ap.name || 'sin nombre'}`);
      estado('Conectando…');
      paso = 'conectar';
      const gatt = await ap.gatt.connect();
      paso = 'encontrar el canal de ajustes';
      const car = await (await gatt.getPrimaryService(B.SERVICIO)).getCharacteristic(B.CANAL);
      const canal = B.crearCanal(car, traza);
      paso = 'activar los avisos';
      await canal.abrir();
      estado('Leyendo…');
      const vBat = await canal.version(B.BATERIA).catch(() => 0);
      const bat = await dato('bateria', () => canal.bateria(vBat ?? 0), (v) => v);
      const ftp = await dato('ftp', () => canal.ftp(), (v) => `${v} W`);
      await dato('entrenos', () => canal.version(B.FIN_ENTRENO), (v) => `responde (versión ${v})`);
      await dato('nutricion', () => canal.funciones(), (f) =>
        f.nutricion === null ? `el Bryton no lo indica (versión ${f.version})` : f.nutricion ? 'Sí, lo admite' : 'No lo admite');
      if (bat !== null && ftp !== null) estado('Funciona: el panel puede hablar con tu Bryton.', 'pe-ok');
      else estado('Ha conectado, pero falta algún dato. Copia el registro y pásamelo.', 'pe-warn');
    } catch (e) {
      traza('!', `${paso}: ${e.name} ${e.message}`);
      estado(e.name === 'NotFoundError' && paso === 'elegir el aparato' ? 'No has elegido ningún aparato.' : `No se ha podido ${paso}. Copia el registro y pásamelo.`, 'pe-bad');
    } finally {
      if (ap?.gatt?.connected) ap.gatt.disconnect();
      $('conectar').disabled = $('todos').disabled = false;
      $('bloque-registro').hidden = false;
    }
  }

  $('conectar').addEventListener('click', () => probar(false));
  $('todos').addEventListener('click', () => probar(true));
  $('copiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lineas.join('\n')); $('copiar').textContent = 'Copiado'; }
    catch { getSelection().selectAllChildren($('registro')); }
  });
})();
