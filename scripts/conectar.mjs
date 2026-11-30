// Cambia el código de autorización de Strava por un refresh token y lo guarda cifrado.
import {pedirToken, guardarRefreshToken} from './strava.mjs';

const codigo = (process.env.CODIGO || '').trim();
if (!/^[0-9a-f]{20,80}$/i.test(codigo)) {
  console.error('El código no tiene el formato esperado. Cópialo de nuevo desde conectar.html.');
  process.exit(1);
}
const t = await pedirToken({grant_type: 'authorization_code', code: codigo});
const scope = String(t.scope || '');
guardarRefreshToken(t.refresh_token);
console.log(`Conectado como ${t.athlete?.firstname ?? 'atleta'} (${t.athlete?.id ?? '?'}).`);
if (scope && !(scope.includes('activity:read_all') && scope.includes('profile:read_all'))) {
  console.log(`Aviso: permisos concedidos "${scope}". Sin activity:read_all y profile:read_all faltarán datos.`);
}
