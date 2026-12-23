// Canal de ajustes por Bluetooth de los Bryton, SOLO LECTURA.
// Mensaje: [orden, tipo, ...datos, suma], con suma = (suma de los bytes anteriores) % 256.
// Tipos: 1 valor, 2 consulta, 4 consulta de versión, 5 respuesta de versión.
// Confirmación en ambos sentidos: [orden, 10] (sin suma).
(function (raiz) {
  const SERVICIO = '50b85566-c2de-a994-094d-340090726877';
  const CANAL = '50b81188-c2de-a994-094d-340090726877';
  const ANUNCIO = 0x2014;
  const BATERIA = 24, FTP = 33, FUNCIONES = 47, FIN_ENTRENO = 70;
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
    ftp: () => conSuma([FTP, CONSULTA, 0])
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
    return {
      async abrir() { car.addEventListener('characteristicvaluechanged', recibir); await car.startNotifications(); },
      version: async (orden) => leerVersion(await preguntar(consultas.version(orden), VERSION_RESP)),
      funciones: async () => leerFunciones(await preguntar(consultas.version(FUNCIONES), VERSION_RESP)),
      bateria: async (version) => leerBateria(await preguntar(consultas.bateria(), VALOR), version),
      ftp: async () => leerFtp(await preguntar(consultas.ftp(), VALOR))
    };
  }

  raiz.BrytonCanal = {SERVICIO, CANAL, ANUNCIO, BATERIA, FTP, FUNCIONES, FIN_ENTRENO, conSuma, sumaOk, consultas, leerVersion, leerBateria, leerFtp, leerFunciones, crearCanal};
})(typeof window === 'undefined' ? globalThis : window);
