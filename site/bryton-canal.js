// Canal de ajustes por Bluetooth de los Bryton, SOLO LECTURA.
// Mensaje: [orden, tipo, ...datos, suma], con suma = (suma de los bytes anteriores) % 256.
// Tipos: 1 valor, 2 consulta, 4 consulta de versión, 5 respuesta de versión.
// Confirmación en ambos sentidos: [orden, 10] (sin suma).
(function (raiz) {
  const SERVICIO = '50b85566-c2de-a994-094d-340090726877';
  const CANAL = '50b81188-c2de-a994-094d-340090726877';
  const ANUNCIO = 0x2014;
  const PAGINAS = 21, CAMPOS = 22, BATERIA = 24, FTP = 33, FUNCIONES = 47, FIN_ENTRENO = 70;
  const VALOR = 1, CONSULTA = 2, VERSION = 4, VERSION_RESP = 5, OK = 10;

  const suma = (b) => b.reduce((s, x) => s + x, 0) % 256;
  const conSuma = (b) => Uint8Array.from([...b, suma(b)]);
  const sumaOk = (b) => b.length > 2 && suma([...b].slice(0, -1)) === b[b.length - 1];
  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ');

  // Únicas consultas que se pueden enviar. No hay ninguna forma de mandar un tipo 1 (cambiar).
  const consultas = {
    version: (orden) => conSuma([orden, VERSION]),
    bateria: () => conSuma([BATERIA, CONSULTA]),
    ftp: () => conSuma([FTP, CONSULTA, 0]),
    // Con versión 1 la respuesta llega en trozos y cada trozo se pide por su número.
    paginas: (version, trozo, bici) => conSuma(version >= 1 ? [PAGINAS, CONSULTA, trozo, bici] : [PAGINAS, CONSULTA]),
    campos: (version, trozo, bici, p) => conSuma(version >= 1
      ? [CAMPOS, CONSULTA, trozo, bici, p.tipo, p.numero, p.casillas, p.modo]
      : [CAMPOS, CONSULTA, p.tipo, p.numero, p.casillas])
  };

  function leerVersion(b) { return b.length >= 5 ? u16(b, 2) : null; }

  function leerBateria(b, version) {
    if (version >= 1) {
      if (b.length < 5) return null;
      if (b[2] !== 0) return `${b[3]} %`;
      return b.length < 6 ? null : rayas(b[3], b[4]);
    }
    return b.length < 5 ? null : rayas(b[2], b[3]);
  }
  function rayas(total, n) {
    if (n === 0) return 'cargando';
    if (n === 1) return 'vacía';
    return `${n - 1} de ${total} rayas`;
  }

  function leerFtp(b) { return b.length >= 6 && b[2] === 0 ? u16(b, 3) : null; }

  const TIPOS = ['Página', 'Vuelta', 'Ruta', 'Altitud', 'Mapa', 'Entreno', 'Altitud y subida', 'Subida'];

  // Las páginas normales y las de vuelta se numeran desde 0; de las demás solo hay una.
  function numerar(lista) {
    const van = [0, 0];
    return lista.map((p) => {
      const numero = p.tipo < 2 ? van[p.tipo]++ : 0;
      return {...p, numero, nombre: (TIPOS[p.tipo] || `Tipo ${p.tipo}`) + (p.tipo < 2 ? ` ${numero + 1}` : '')};
    });
  }

  // La respuesta de versión de la orden 47 trae, desde la versión 7, las funciones que admite el
  // aparato: 32 bits en el byte 5 y otros 32 en el 9. El bit 1 del segundo grupo es el entreno
  // inteligente, que es el que lleva las reglas de nutrición.
  function leerFunciones(b) {
    const version = leerVersion(b);
    if (version === null) return null;
    return {version, nutricion: version >= 7 && b.length >= 13 ? (b[9] & 2) !== 0 : null};
  }

  // `car` es la característica Bluetooth; `traza(sentido, texto)` recibe cada mensaje.
  function crearCanal(car, traza = () => {}, espera = 6000) {
    let cola = Promise.resolve();
    let pendiente = null;
    const enviar = (b) => {
      const p = cola.then(() => {
        traza('→', hex(b));
        return car.writeValueWithResponse ? car.writeValueWithResponse(b) : car.writeValue(b);
      });
      cola = p.catch(() => {});
      return p;
    };
    const recibir = (e) => {
      const v = e.target.value;
      const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      traza('←', hex(b));
      if (!sumaOk(b)) return;             // confirmaciones (2 bytes) o mensajes dañados
      enviar(Uint8Array.of(b[0], OK)).catch(() => {});
      if (pendiente && b[0] === pendiente.orden && b[1] === pendiente.tipo) pendiente.listo(b);
    };
    async function preguntar(mensaje, tipoRespuesta) {
      if (pendiente) throw new Error('Ya hay una consulta en marcha');
      let reloj;
      const respuesta = new Promise((listo, mal) => {
        pendiente = {orden: mensaje[0], tipo: tipoRespuesta, listo};
        reloj = setTimeout(() => mal(new Error('sin respuesta')), espera);
      });
      respuesta.catch(() => {});
      try { await enviar(mensaje); return await respuesta; }
      finally { clearTimeout(reloj); pendiente = null; }
    }
    // Pide todos los trozos. El primero dice en el byte `iTotal` cuántos hay; los demás traen datos.
    async function porTrozos(pedir, iTotal) {
      const leer = async (n) => {
        const b = await preguntar(pedir(n), VALOR);
        if (b[2] !== n) throw new Error('trozo inesperado');
        return b;
      };
      const cabecera = await leer(0);
      if (cabecera.length < iTotal + 2) throw new Error('respuesta no reconocida');
      const datos = [];
      for (let n = 1; n < cabecera[iTotal]; n++) datos.push(...(await leer(n)).slice(3, -1));
      return {cabecera, datos};
    }
    async function paginas(version, bici = 0) {
      const lista = [];
      if (version >= 1) {
        const {cabecera, datos} = await porTrozos((n) => consultas.paginas(version, n, bici), 4);
        if (cabecera[3] !== bici) throw new Error('responde otra bici');
        for (let i = 0; i + 3 < datos.length && lista.length < cabecera[5]; i += 4)
          lista.push({tipo: datos[i], casillas: datos[i + 1], modo: datos[i + 2], visible: datos[i + 3]});
      } else {
        const b = await preguntar(consultas.paginas(version), VALOR);
        for (const x of b.slice(2, -1)) lista.push({tipo: x >> 6, casillas: (x >> 2) & 15, modo: 0, visible: x & 3});
      }
      return numerar(lista);
    }
    // Códigos de los datos que enseña una página, en orden.
    async function campos(version, p, bici = 0) {
      if (version >= 1) return (await porTrozos((n) => consultas.campos(version, n, bici, p), 8)).datos.slice(0, p.casillas);
      return [...(await preguntar(consultas.campos(version, 0, bici, p), VALOR)).slice(7, -1)];
    }
    return {
      paginas, campos,
      async abrir() { car.addEventListener('characteristicvaluechanged', recibir); await car.startNotifications(); },
      version: async (orden) => leerVersion(await preguntar(consultas.version(orden), VERSION_RESP)),
      funciones: async () => leerFunciones(await preguntar(consultas.version(FUNCIONES), VERSION_RESP)),
      bateria: async (version) => leerBateria(await preguntar(consultas.bateria(), VALOR), version),
      ftp: async () => leerFtp(await preguntar(consultas.ftp(), VALOR))
    };
  }

  raiz.BrytonCanal = {SERVICIO, CANAL, ANUNCIO, PAGINAS, CAMPOS, BATERIA, FTP, FUNCIONES, FIN_ENTRENO, conSuma, sumaOk, consultas, leerVersion, leerBateria, leerFtp, leerFunciones, crearCanal};
})(typeof window === 'undefined' ? globalThis : window);
