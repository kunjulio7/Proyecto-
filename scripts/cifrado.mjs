// Cifrado AES-256-GCM con clave derivada de una contraseña (PBKDF2-SHA256).
// El formato es el mismo que descifra site/app.js con WebCrypto.
import {randomBytes, pbkdf2Sync, createCipheriv, createDecipheriv} from 'node:crypto';

const ITER = 310000;

export function cifrar(objeto, clave) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = pbkdf2Sync(clave, salt, ITER, 32, 'sha256');
  const c = createCipheriv('aes-256-gcm', key, iv);
  const datos = Buffer.concat([c.update(JSON.stringify(objeto), 'utf8'), c.final(), c.getAuthTag()]);
  return {v: 1, iter: ITER, salt: salt.toString('base64'), iv: iv.toString('base64'), data: datos.toString('base64')};
}

export function descifrar(sobre, clave) {
  const key = pbkdf2Sync(clave, Buffer.from(sobre.salt, 'base64'), sobre.iter, 32, 'sha256');
  const todo = Buffer.from(sobre.data, 'base64');
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(sobre.iv, 'base64'));
  d.setAuthTag(todo.subarray(todo.length - 16));
  const plano = Buffer.concat([d.update(todo.subarray(0, todo.length - 16)), d.final()]);
  return JSON.parse(plano.toString('utf8'));
}
