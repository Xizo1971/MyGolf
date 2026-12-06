// Cifrado de la clave de Claude con AES-GCM. El secreto (32 bytes en base64) vive solo en
// el Worker (CLAVE_CIFRADO); en la base de datos se guarda «v1:» + base64(iv ‖ cifrado).
// El id del usuario va como dato asociado: el cifrado de uno no sirve en la fila de otro.

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function llave(secreto: string): Promise<CryptoKey> {
  const bytes = deB64(secreto);
  if (bytes.length !== 32) throw new Error('CLAVE_CIFRADO debe tener 32 bytes en base64');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function cifrar(texto: string, secreto: string, usuario: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = new TextEncoder().encode(texto);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(usuario) }, await llave(secreto), datos));
  const todo = new Uint8Array(iv.length + c.length);
  todo.set(iv);
  todo.set(c, iv.length);
  return 'v1:' + b64(todo);
}

export async function descifrar(guardado: string, secreto: string, usuario: string): Promise<string> {
  if (!guardado.startsWith('v1:')) throw new Error('Formato de clave desconocido');
  const todo = deB64(guardado.slice(3));
  const iv = todo.slice(0, 12);
  const c = todo.slice(12);
  const d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(usuario) }, await llave(secreto), c);
  return new TextDecoder().decode(d);
}

/** Forma de una clave de la API de Anthropic (sin comprobar que funcione). */
export function pareceClave(k: string): boolean {
  return /^sk-ant-[A-Za-z0-9_-]{20,200}$/.test(k);
}
