// Cliente mínimo de Supabase (Auth + REST) sin dependencias: entrar, renovar el token,
// salir y llamar a la base de datos y al Worker con el token del usuario.
import { useSyncExternalStore } from 'react';
import { SUPABASE_CLAVE_PUBLICA, SUPABASE_URL } from './config';

export interface Sesion {
  access_token: string;
  refresh_token: string;
  /** Segundos desde 1970. */
  expires_at: number;
  user: { id: string; email?: string };
}

const LS = 'mygolf.sesion';
const oyentes = new Set<() => void>();
let actual: Sesion | null = leer();

function leer(): Sesion | null {
  try {
    const s = JSON.parse(localStorage.getItem(LS) ?? 'null') as Sesion | null;
    return s?.access_token && s.refresh_token ? s : null;
  } catch {
    return null;
  }
}

function poner(s: Sesion | null) {
  actual = s;
  try {
    if (s) localStorage.setItem(LS, JSON.stringify(s));
    else localStorage.removeItem(LS);
  } catch { /* sin almacenamiento: la sesión dura lo que la pestaña */ }
  oyentes.forEach((f) => f());
}

export function useSesion(): Sesion | null {
  return useSyncExternalStore(
    (f) => { oyentes.add(f); return () => oyentes.delete(f); },
    () => actual,
    () => null,
  );
}

export class SinSesion extends Error {
  constructor() { super('Tienes que entrar con tu cuenta.'); }
}

async function pedirToken(tipo: 'password' | 'refresh_token', cuerpo: object): Promise<Sesion> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${tipo}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_CLAVE_PUBLICA, 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const d = (await r.json().catch(() => ({}))) as Partial<Sesion> & { expires_in?: number; error_code?: string; msg?: string };
  if (!r.ok || !d.access_token || !d.refresh_token || !d.user) {
    const codigo = d.error_code ?? '';
    if (codigo === 'invalid_credentials') throw new Error('Correo o contraseña incorrectos.');
    if (codigo === 'email_not_confirmed') throw new Error('Tienes que confirmar tu correo antes de entrar.');
    throw new Error(tipo === 'password' ? 'No se ha podido entrar. Inténtalo otra vez.' : 'Tu sesión ha caducado.');
  }
  return {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: d.expires_at ?? Math.floor(Date.now() / 1000) + (d.expires_in ?? 3600),
    user: { id: d.user.id, email: d.user.email },
  };
}

export async function entrar(correo: string, contrasena: string): Promise<void> {
  poner(await pedirToken('password', { email: correo.trim(), password: contrasena }));
}

export async function salir(): Promise<void> {
  const s = actual;
  poner(null);
  if (s) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: SUPABASE_CLAVE_PUBLICA, authorization: `Bearer ${s.access_token}` },
    }).catch(() => undefined);
  }
}

let renovando: Promise<Sesion> | null = null;

/** Token válido (lo renueva si le queda menos de un minuto). */
export async function token(): Promise<string> {
  const s = actual;
  if (!s) throw new SinSesion();
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  renovando ??= pedirToken('refresh_token', { refresh_token: s.refresh_token }).finally(() => { renovando = null; });
  try {
    const nueva = await renovando;
    poner(nueva);
    return nueva.access_token;
  } catch {
    poner(null);
    throw new SinSesion();
  }
}

/** Llamada a la base de datos (PostgREST) con el token del usuario. */
export async function rest(ruta: string, init: RequestInit = {}): Promise<Response> {
  const t = await token();
  return fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, {
    ...init,
    headers: { apikey: SUPABASE_CLAVE_PUBLICA, authorization: `Bearer ${t}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  });
}

/** Llamada al Worker de MyGolf (/api/...) con el token del usuario. Devuelve el JSON o lanza el error. */
export async function api<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const t = await token();
  const r = await fetch(`/api/${ruta}`, {
    ...init,
    headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  });
  const d = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
  return d;
}

/** ¿Esta cuenta está en la lista de MyGolf? */
export async function esMiembro(): Promise<boolean> {
  const r = await rest('rpc/golf_es_miembro', { method: 'POST', body: '{}' });
  return r.ok && (await r.json()) === true;
}
