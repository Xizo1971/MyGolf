// Worker de MyGolf. Los ficheros estáticos los sirve Cloudflare (Static Assets);
// aquí solo llegan las rutas /api/* (ver run_worker_first en wrangler.jsonc).
//
// La app habla con Supabase directamente para entrar y para la Libreta. El Worker solo
// interviene donde hace falta un secreto: guardar la clave de Claude cifrada y usarla para
// el Caddie. Siempre actúa con el token del propio usuario, así que la seguridad de las
// filas (RLS) de Supabase se aplica igual que desde la app.
import { VERSION } from '../src/version';
import { cifrar, descifrar, pareceClave } from './cifrado';
import { ErrorCaddie, claveFunciona, instrucciones, limpiarMensajes, preguntar, type Clase } from './caddie';
import { contenidoSwing, instruccionesSwing, leerAnalisis, validarSwing } from './swing';

export interface Env {
  ASSETS: Fetcher;
  SUPABASE_URL: string;
  SUPABASE_CLAVE_PUBLICA: string;
  MODELO_CADDIE: string;
  /** Secreto de 32 bytes en base64 (wrangler secret put CLAVE_CIFRADO). */
  CLAVE_CIFRADO?: string;
}

const json = (datos: unknown, estado = 200) =>
  Response.json(datos, { status: estado, headers: { 'cache-control': 'no-store' } });
const error = (estado: number, mensaje: string) => json({ error: mensaje }, estado);

/** Supabase con el token del usuario. */
function supa(env: Env, token: string) {
  const cab = { apikey: env.SUPABASE_CLAVE_PUBLICA, authorization: `Bearer ${token}` };
  return {
    async usuario(): Promise<{ id: string; email?: string } | null> {
      const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: cab });
      return r.ok ? ((await r.json()) as { id: string; email?: string }) : null;
    },
    rest(ruta: string, init: RequestInit = {}) {
      return fetch(`${env.SUPABASE_URL}/rest/v1/${ruta}`, {
        ...init,
        headers: { ...cab, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
      });
    },
  };
}

async function esMiembro(s: ReturnType<typeof supa>): Promise<boolean> {
  const r = await s.rest('rpc/golf_es_miembro', { method: 'POST', body: '{}' });
  return r.ok && (await r.json()) === true;
}

/** La clave de Claude descifrada y las últimas clases del usuario (o la respuesta de error). */
async function claveYClases(s: ReturnType<typeof supa>, env: Env, usuario: string): Promise<{ clave: string; clases: Clase[] } | Response> {
  const [rA, rC] = await Promise.all([
    s.rest(`golf_ajustes?user_id=eq.${usuario}&select=clave_cifrada`),
    // Solo las clases con el profesor: los análisis de vídeo guardados no son indicaciones suyas.
    s.rest('golf_clases?select=fecha,titulo,trabajado,a_practicar&tipo=eq.clase&order=fecha.desc,creado.desc&limit=8'),
  ]);
  const ajustes = rA.ok ? ((await rA.json()) as { clave_cifrada: string | null }[]) : [];
  const guardada = ajustes[0]?.clave_cifrada;
  if (!guardada) return error(400, 'Primero guarda tu clave de Claude en Ajustes.');
  const clases = rC.ok ? ((await rC.json()) as Clase[]) : [];
  try {
    return { clave: await descifrar(guardada, env.CLAVE_CIFRADO!, usuario), clases };
  } catch {
    return error(400, 'Tu clave se guardó con un secreto del servidor que ya no existe. Escríbela otra vez en Ajustes.');
  }
}

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return error(401, 'Tienes que entrar con tu cuenta.');
  const s = supa(env, token);
  const yo = await s.usuario();
  if (!yo) return error(401, 'Tu sesión ha caducado. Vuelve a entrar.');
  if (!(await esMiembro(s))) return error(403, 'Tu cuenta no tiene acceso a MyGolf.');
  if (!env.CLAVE_CIFRADO) return error(503, 'Falta configurar el secreto CLAVE_CIFRADO en el Worker.');

  // Guardar o borrar la clave de Claude.
  if (url.pathname === '/api/clave' && req.method === 'POST') {
    const { clave } = (await req.json().catch(() => ({}))) as { clave?: unknown };
    const k = typeof clave === 'string' ? clave.trim() : '';
    if (!pareceClave(k)) return error(400, 'Eso no parece una clave de la API de Claude (empieza por «sk-ant-»).');
    if (!(await claveFunciona(k))) return error(400, 'Claude no acepta esa clave. Comprueba que la has copiado entera.');
    const fila = { user_id: yo.id, clave_cifrada: await cifrar(k, env.CLAVE_CIFRADO, yo.id), clave_pista: k.slice(-4) };
    const r = await s.rest('golf_ajustes?on_conflict=user_id', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(fila),
    });
    if (!r.ok) return error(500, 'No se ha podido guardar la clave.');
    return json({ ok: true, pista: fila.clave_pista });
  }
  // Estado de la clave guardada: si no hay, si se puede leer o si hay que volver a guardarla.
  if (url.pathname === '/api/clave' && req.method === 'GET') {
    const r = await s.rest(`golf_ajustes?user_id=eq.${yo.id}&select=clave_cifrada,clave_pista`);
    const fila = r.ok ? ((await r.json()) as { clave_cifrada: string | null; clave_pista: string | null }[])[0] : undefined;
    if (!fila?.clave_cifrada) return json({ estado: 'ninguna' });
    try {
      await descifrar(fila.clave_cifrada, env.CLAVE_CIFRADO, yo.id);
      return json({ estado: 'ok', pista: fila.clave_pista });
    } catch {
      return json({ estado: 'ilegible', pista: fila.clave_pista });
    }
  }
  if (url.pathname === '/api/clave' && req.method === 'DELETE') {
    const r = await s.rest(`golf_ajustes?user_id=eq.${yo.id}`, {
      method: 'PATCH',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({ clave_cifrada: null, clave_pista: null }),
    });
    return r.ok ? json({ ok: true }) : error(500, 'No se ha podido borrar la clave.');
  }

  // Análisis de un golpe a partir de fotogramas (el vídeo no sale del móvil).
  if (url.pathname === '/api/swing' && req.method === 'POST') {
    const p = validarSwing(await req.json().catch(() => null));
    if (typeof p === 'string') return error(400, p);
    const r = await claveYClases(s, env, yo.id);
    if (r instanceof Response) return r;
    try {
      const respuesta = await preguntar(r.clave, env.MODELO_CADDIE, instruccionesSwing(p, r.clases), [{ role: 'user', content: contenidoSwing(p) }], 16000);
      // { golpe, texto }: si golpe es 'desconocido', texto explica la duda y la app pregunta.
      const a = leerAnalisis(respuesta);
      return json({ golpe: a.golpe ?? p.golpe, texto: a.texto });
    } catch (e) {
      if (e instanceof ErrorCaddie) return error(e.estado, e.message);
      return error(502, 'No se ha podido hablar con Claude.');
    }
  }

  // El Caddie: preguntas sobre el curso o plan de práctica.
  if (url.pathname === '/api/caddie' && req.method === 'POST') {
    const cuerpo = (await req.json().catch(() => ({}))) as { modo?: unknown; mensajes?: unknown; mano?: unknown };
    const modo = cuerpo.modo === 'plan' ? 'plan' : 'pregunta';
    const mensajes = limpiarMensajes(cuerpo.mensajes);
    if (!mensajes) return error(400, 'Conversación no válida.');
    const mano = cuerpo.mano === 'zurdo' ? 'zurdo' : 'diestro';

    const r = await claveYClases(s, env, yo.id);
    if (r instanceof Response) return r;
    const { clave, clases } = r;
    const hoy = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
    try {
      const texto = await preguntar(clave, env.MODELO_CADDIE, instrucciones(modo, clases, mano, hoy), mensajes, modo === 'plan' ? 16000 : 8000);
      return json({ texto });
    } catch (e) {
      if (e instanceof ErrorCaddie) return error(e.estado, e.message);
      return error(502, 'No se ha podido hablar con Claude.');
    }
  }
  return error(404, 'No existe');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/salud') {
      // El sello (versión, commit, fecha) lo escribe build.ts en public/version.json.
      const r = await env.ASSETS.fetch(new Request(new URL('/version.json', url)));
      const sello = r.ok ? ((await r.json()) as Record<string, string>) : { version: VERSION };
      return json({ ok: true, ...sello, cifrado: Boolean(env.CLAVE_CIFRADO) });
    }
    if (['/api/clave', '/api/caddie', '/api/swing'].includes(url.pathname)) return api(req, env, url);
    if (url.pathname.startsWith('/api/')) return error(404, 'No existe');
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
