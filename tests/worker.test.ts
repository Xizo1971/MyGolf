// El Worker: cifrado de la clave, validación de la conversación y las rutas /api con
// Supabase y Anthropic simulados (fetch sustituido).
import { afterEach, describe, expect, test } from 'bun:test';
import { cifrar, descifrar, pareceClave } from '../worker/cifrado';
import { instrucciones, limpiarMensajes } from '../worker/caddie';
import worker, { type Env } from '../worker/index';

const SECRETO = btoa(String.fromCharCode(...new Uint8Array(32).map((_, i) => i * 7)));
const CLAVE = 'sk-ant-api03-' + 'x'.repeat(40) + 'ABCD';

describe('cifrado', () => {
  test('ida y vuelta', async () => {
    const c = await cifrar(CLAVE, SECRETO, 'u1');
    expect(c.startsWith('v1:')).toBe(true);
    expect(c).not.toContain('sk-ant');
    expect(await descifrar(c, SECRETO, 'u1')).toBe(CLAVE);
  });
  test('el cifrado de un usuario no sirve para otro', async () => {
    const c = await cifrar(CLAVE, SECRETO, 'u1');
    await expect(descifrar(c, SECRETO, 'u2')).rejects.toThrow();
  });
  test('forma de la clave', () => {
    expect(pareceClave(CLAVE)).toBe(true);
    expect(pareceClave('hola')).toBe(false);
    expect(pareceClave('sk-ant-<script>alert(1)</script>xxxxxxxxxxxxxx')).toBe(false);
  });
});

describe('conversación', () => {
  test('acepta y recorta', () => {
    const ms = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }));
    const r = limpiarMensajes(ms)!;
    expect(r.length).toBeLessThanOrEqual(12);
    expect(r[0]!.role).toBe('user');
    expect(r[r.length - 1]!.content).toBe('m14');
  });
  test('rechaza basura', () => {
    expect(limpiarMensajes([])).toBeNull();
    expect(limpiarMensajes([{ role: 'system', content: 'x' }])).toBeNull();
    expect(limpiarMensajes([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }])).toBeNull();
  });
  test('las instrucciones llevan el curso, las clases y el plan', () => {
    const t = instrucciones('plan', [{ fecha: '2026-12-01', titulo: 'Grip', trabajado: 'V al hombro', a_practicar: 'Grip en casa' }], 'zurdo', 'hoy');
    expect(t).toContain('principiante zurdo');
    expect(t).toContain('principiante 6: El putt');
    expect(t).toContain('Grip en casa');
    expect(t).toContain('7 días');
  });
});

// --- Rutas con servicios simulados ---------------------------------------------------
const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });

function entorno(): Env {
  return { ASSETS: { fetch: async () => new Response('{}') }, SUPABASE_URL: 'https://sb.test', SUPABASE_CLAVE_PUBLICA: 'pub', MODELO_CADDIE: 'modelo-x', CLAVE_CIFRADO: SECRETO } as unknown as Env;
}

/** Simula Supabase (con una fila de ajustes en memoria) y Anthropic. */
function simular(opts: { miembro: boolean; claveValida?: boolean }) {
  const estado: { fila?: Record<string, unknown>; pedidoAnthropic?: { model: string; system: string } } = {};
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const auth = new Headers(init?.headers).get('authorization');
    if (url === 'https://sb.test/auth/v1/user') return auth === 'Bearer tok' ? Response.json({ id: 'u1', email: 'a@b.c' }) : new Response('', { status: 401 });
    if (url.endsWith('/rpc/golf_es_miembro')) return Response.json(opts.miembro);
    if (url.includes('/rest/v1/golf_ajustes') && init?.method === 'POST') { estado.fila = JSON.parse(String(init.body)); return new Response(null, { status: 201 }); }
    if (url.includes('/rest/v1/golf_ajustes')) return Response.json(estado.fila ? [estado.fila] : []);
    if (url.includes('/rest/v1/golf_clases')) return Response.json([{ fecha: '2026-12-01', titulo: 'Putt', trabajado: 'péndulo', a_practicar: 'escalera' }]);
    if (url.startsWith('https://api.anthropic.com/v1/models')) return new Response('{}', { status: opts.claveValida === false ? 401 : 200 });
    if (url === 'https://api.anthropic.com/v1/messages') {
      estado.pedidoAnthropic = JSON.parse(String(init?.body));
      return Response.json({ content: [{ type: 'text', text: 'Practica la escalera.' }] });
    }
    return new Response('no simulado: ' + url, { status: 599 });
  }) as typeof fetch;
  return estado;
}

const llamar = (ruta: string, init: RequestInit & { token?: string } = {}) =>
  worker.fetch(new Request(`https://aprende-golf.com${ruta}`, { ...init, headers: { authorization: `Bearer ${init.token ?? 'tok'}`, 'content-type': 'application/json' } }), entorno());

describe('rutas /api', () => {
  test('sin token válido: 401', async () => {
    simular({ miembro: true });
    expect((await llamar('/api/clave', { method: 'POST', body: '{}', token: 'malo' })).status).toBe(401);
  });
  test('cuenta sin acceso: 403', async () => {
    simular({ miembro: false });
    expect((await llamar('/api/clave', { method: 'POST', body: JSON.stringify({ clave: CLAVE }) })).status).toBe(403);
  });
  test('clave con mala forma o que Claude no acepta: 400', async () => {
    simular({ miembro: true, claveValida: false });
    expect((await llamar('/api/clave', { method: 'POST', body: JSON.stringify({ clave: 'hola' }) })).status).toBe(400);
    expect((await llamar('/api/clave', { method: 'POST', body: JSON.stringify({ clave: CLAVE }) })).status).toBe(400);
  });
  test('guarda la clave cifrada y el Caddie la usa', async () => {
    const e = simular({ miembro: true });
    const r = await llamar('/api/clave', { method: 'POST', body: JSON.stringify({ clave: CLAVE }) });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { pista: string }).pista).toBe('ABCD');
    expect(String(e.fila!.clave_cifrada)).not.toContain('sk-ant');
    const c = await llamar('/api/caddie', { method: 'POST', body: JSON.stringify({ modo: 'plan', mensajes: [{ role: 'user', content: 'plan' }] }) });
    expect(c.status).toBe(200);
    expect(((await c.json()) as { texto: string }).texto).toBe('Practica la escalera.');
    expect(e.pedidoAnthropic!.model).toBe('modelo-x');
    expect(e.pedidoAnthropic!.system).toContain('escalera');
  });
  test('Caddie sin clave guardada: 400', async () => {
    simular({ miembro: true });
    expect((await llamar('/api/caddie', { method: 'POST', body: JSON.stringify({ mensajes: [{ role: 'user', content: 'hola' }] }) })).status).toBe(400);
  });
});

// --- Análisis de vídeo ---------------------------------------------------------------
import { contenidoSwing, instruccionesSwing, leerAnalisis, validarSwing } from '../worker/swing';
import { instantes, reducir, tokensImagen } from '../src/video/fotogramas';

describe('análisis de swing', () => {
  const foto = (t: number) => ({ t, datos: 'QUJD' });
  test('valida la petición', () => {
    expect(validarSwing({ fotos: [foto(0)] })).toContain('entre 4');
    expect(validarSwing({ fotos: Array.from({ length: 37 }, (_, i) => foto(i)) })).toContain('entre 4');
    expect(typeof validarSwing({ fotos: Array.from({ length: 36 }, (_, i) => foto(i)) })).toBe('object');
    expect(validarSwing({ fotos: [foto(0), foto(1), foto(2), { t: 3, datos: '<script>' }] })).toContain('no válido');
    const p = validarSwing({ fotos: [0, 1, 2, 3].map(foto), golpe: 'nada', vista: 'nada', mano: 'zurdo', nota: 'x'.repeat(900) });
    expect(typeof p).toBe('object');
    if (typeof p === 'object') { expect(p.golpe).toBeNull(); expect(p.vista).toBe('otra'); expect(p.nota.length).toBe(500); expect(p.mano).toBe('zurdo'); }
  });
  test('cada imagen va con su número y segundo', () => {
    const p = validarSwing({ fotos: [0, 0.2, 0.4, 0.6].map(foto), golpe: 'chip', vista: 'frente' });
    if (typeof p === 'string') throw new Error(p);
    const c = contenidoSwing(p) as { type: string; text?: string }[];
    expect(c.filter((b) => b.type === 'image').length).toBe(4);
    expect(c[0]!.text).toBe('Fotograma 1 (segundo 0.00)');
    expect(instruccionesSwing(p, [])).toContain('Lo que no puedo ver');
  });
  test('instantes y tamaño de los fotogramas', () => {
    expect(instantes(1, 3.2, 12)).toHaveLength(12);
    expect(instantes(1, 3.2, 12)[11]).toBe(3.2);
    expect(reducir(1080, 1920, 784)).toEqual({ ancho: 441, alto: 784 });
    expect(reducir(400, 300, 784)).toEqual({ ancho: 400, alto: 300 });
    // 12 fotogramas de 441×784: unos 5.400 tokens (por debajo del límite por imagen de 1.568).
    expect(tokensImagen(441, 784)).toBe(16 * 28);
  });
});

test('ruta /api/swing con servicios simulados', async () => {
  const e = simular({ miembro: true });
  await llamar('/api/clave', { method: 'POST', body: JSON.stringify({ clave: CLAVE }) });
  const r = await llamar('/api/swing', { method: 'POST', body: JSON.stringify({ fotos: [0, 0.2, 0.4, 0.6].map((t) => ({ t, datos: 'QUJD' })), golpe: 'completo', vista: 'detras' }) });
  expect(r.status).toBe(200);
  expect(e.pedidoAnthropic!.system).toContain('desde detrás de la línea');
  expect(((await llamar('/api/swing', { method: 'POST', body: '{}' })).status)).toBe(400);
});

test('GET /api/clave dice si la clave guardada se puede leer', async () => {
  const e = simular({ miembro: true });
  expect(await (await llamar('/api/clave')).json()).toEqual({ estado: 'ninguna' });
  await llamar('/api/clave', { method: 'POST', body: JSON.stringify({ clave: CLAVE }) });
  expect(await (await llamar('/api/clave')).json()).toEqual({ estado: 'ok', pista: 'ABCD' });
  // Cifrada con otro secreto (el que había antes de cambiarlo): ilegible.
  const otro = btoa(String.fromCharCode(...new Uint8Array(32).fill(9)));
  e.fila!.clave_cifrada = await cifrar(CLAVE, otro, 'u1');
  expect(((await (await llamar('/api/clave')).json()) as { estado: string }).estado).toBe('ilegible');
});

test('respuesta vacía o cortada de Claude', async () => {
  const { preguntar, ErrorCaddie } = await import('../worker/caddie');
  const responder = (cuerpo: object) => { globalThis.fetch = (async () => Response.json(cuerpo)) as unknown as typeof fetch; };
  responder({ content: [{ type: 'thinking', thinking: '' }], stop_reason: 'max_tokens' });
  await expect(preguntar('k', 'm', 's', [{ role: 'user', content: 'x' }])).rejects.toBeInstanceOf(ErrorCaddie);
  responder({ content: [], stop_reason: 'refusal' });
  await expect(preguntar('k', 'm', 's', [{ role: 'user', content: 'x' }])).rejects.toThrow('no ha querido');
  responder({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Hola' }], stop_reason: 'max_tokens' });
  expect(await preguntar('k', 'm', 's', [{ role: 'user', content: 'x' }])).toContain('se ha cortado');
});

test('las instrucciones del análisis piden confianza en cada punto sin quitar correcciones', () => {
  const p = validarSwing({ fotos: [0, 0.2, 0.4, 0.6].map((t) => ({ t, datos: 'QUJD' })) });
  if (typeof p === 'string') throw new Error(p);
  const t = instruccionesSwing(p, []);
  expect(t).toContain('[confianza: alta]');
  expect(t).toContain('[confianza: baja]');
  expect(t).toContain('no es motivo para quitar una corrección');
  expect(t).toContain('como mucho dos cosas');
});

describe('tipo de golpe', () => {
  const fotos = [0, 0.2, 0.4, 0.6].map((t) => ({ t, datos: 'QUJD' }));
  test('sin golpe, pide detectarlo o decir «desconocido»', () => {
    const p = validarSwing({ fotos });
    if (typeof p === 'string') throw new Error(p);
    const t = instruccionesSwing(p, []);
    expect(t).toContain('GOLPE: desconocido');
    expect(t).toContain('putt:');
    expect(t).toContain('bunker:');
  });
  test('con golpe, lo analiza como tal', () => {
    const p = validarSwing({ fotos, golpe: 'putt' });
    if (typeof p === 'string') throw new Error(p);
    expect(instruccionesSwing(p, [])).toContain('El jugador dice que es un **putt**');
  });
  test('lee la primera línea', () => {
    expect(leerAnalisis('GOLPE: chip\n**Qué se ve bien**')).toEqual({ golpe: 'chip', texto: '**Qué se ve bien**' });
    expect(leerAnalisis('**GOLPE: búnker**\nTexto')).toEqual({ golpe: 'bunker', texto: 'Texto' });
    expect(leerAnalisis('GOLPE: desconocido\nNo se ve el palo.')).toEqual({ golpe: 'desconocido', texto: 'No se ve el palo.' });
    expect(leerAnalisis('Sin línea')).toEqual({ golpe: null, texto: 'Sin línea' });
  });
});
