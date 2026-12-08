// El Caddie: instrucciones para Claude y llamada a la API de Anthropic con la clave del usuario.
import { PROGRAMA } from '../src/curso/programa';

export interface Mensaje { role: 'user' | 'assistant'; content: string }
export interface Clase { fecha: string; titulo: string; trabajado: string; a_practicar: string }

/** El curso en pocas líneas, para que el Caddie remita al hoyo que toca. */
export function resumenCurso(): string {
  return PROGRAMA.map((e) => `- ${e.nivel} ${e.numero}: ${e.titulo}. ${e.objetivo} (${e.puntos.join('; ')})`).join('\n');
}

export function instrucciones(modo: 'pregunta' | 'plan', clases: Clase[], mano: 'diestro' | 'zurdo', hoy: string): string {
  const notas = clases.length
    ? clases.map((c) => `- ${c.fecha} · ${c.titulo}\n  Trabajamos: ${c.trabajado || '(sin notas)'}\n  A practicar: ${c.a_practicar || '(sin notas)'}`).join('\n')
    : '(todavía no hay clases apuntadas)';
  return `Eres el Caddie de MyGolf, una app privada para aprender golf desde cero. Hablas con un jugador principiante ${mano} que recibe clases con un profesor.

Reglas:
- Responde siempre en español de España, claro y breve, sin jerga sin explicar. Usa **negrita** solo para lo clave. No uses tablas ni encabezados con #.
- Lo que diga el profesor manda: si algo de tus respuestas choca con sus notas de clase, dilo y recomiéndale preguntárselo.
- Cuando venga al caso, remite al hoyo del curso de la app que trata el tema (por ejemplo «mira el hoyo 6 de Principiante»).
- Si no estás seguro de algo, dilo. No inventes reglas: si citas una regla de golf, di que conviene comprobarla en las Reglas de The R&A.
- Nada de consejos médicos: si habla de dolor o lesiones, que pare y consulte a un profesional.
${modo === 'plan' ? `
Ahora te pide un plan de práctica para los próximos 7 días (hoy es ${hoy}). Basa el plan en lo último que ha apuntado de sus clases, sobre todo en «a practicar». Propón 3 o 4 sesiones de 30 a 45 minutos, cada una con su objetivo, 2 o 3 ejercicios concretos (con número de bolas o repeticiones) y cómo saber si ha ido bien. Al final, una línea con qué preguntarle al profesor en la próxima clase.` : ''}

El curso de la app (nivel, número de hoyo, título, objetivo y puntos):
${resumenCurso()}

Sus últimas clases con el profesor (de la más reciente a la más antigua):
${notas}`;
}

export class ErrorCaddie extends Error {
  constructor(public estado: number, mensaje: string) { super(mensaje); }
}

/**
 * Llama a la API de Mensajes de Anthropic y devuelve el texto de la respuesta.
 * Ojo: Claude Sonnet 5.5 piensa antes de responder (pensamiento adaptativo, activo por
 * defecto) y ese pensamiento cuenta dentro de `max_tokens`: con un límite justo se puede
 * gastar entero pensando y devolver la respuesta vacía.
 */
/** Contenido de un mensaje: texto o bloques (texto e imágenes). */
export type Contenido = string | ({ type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: 'image/jpeg'; data: string } })[];

export async function preguntar(clave: string, modelo: string, sistema: string, mensajes: { role: 'user' | 'assistant'; content: Contenido }[], max = 1500): Promise<string> {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: modelo, max_tokens: max, system: sistema, messages: mensajes }),
  });
  if (!r.ok) {
    const cuerpo = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
    const detalle = cuerpo.error?.message ?? '';
    if (r.status === 401) throw new ErrorCaddie(401, 'Tu clave de Claude no es válida. Revísala en Ajustes.');
    if (r.status === 429) throw new ErrorCaddie(429, 'Has llegado al límite de uso de tu clave. Prueba dentro de un rato.');
    if (/credit|balance/i.test(detalle)) throw new ErrorCaddie(402, 'Tu cuenta de la API de Claude no tiene saldo.');
    throw new ErrorCaddie(502, `Claude no ha podido responder (${r.status}). ${detalle}`.trim());
  }
  const datos = (await r.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string; usage?: Record<string, number> };
  const texto = (datos.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n').trim();
  // Queda en los registros del Worker (Cloudflare → mygolf → Logs) para ver qué pasó.
  console.log(JSON.stringify({ caddie: { modelo, stop_reason: datos.stop_reason, uso: datos.usage, caracteres: texto.length } }));
  if (datos.stop_reason === 'refusal') throw new ErrorCaddie(422, 'Claude no ha querido responder a esto. Prueba con otro vídeo o pregunta.');
  if (!texto) {
    throw new ErrorCaddie(502, datos.stop_reason === 'max_tokens'
      ? 'Claude se ha quedado sin espacio para responder. Vuelve a intentarlo.'
      : 'Claude no ha devuelto respuesta. Vuelve a intentarlo.');
  }
  return datos.stop_reason === 'max_tokens' ? `${texto}\n\n*(La respuesta se ha cortado.)*` : texto;
}

/** Comprueba que una clave funciona sin gastar nada: listar modelos es gratis. */
export async function claveFunciona(clave: string): Promise<boolean> {
  const r = await fetch('https://api.anthropic.com/v1/models?limit=1', {
    headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01' },
  });
  return r.ok;
}

/** Valida y recorta la conversación que manda la app. */
export function limpiarMensajes(x: unknown): Mensaje[] | null {
  if (!Array.isArray(x) || x.length === 0 || x.length > 30) return null;
  const ms: Mensaje[] = [];
  for (const m of x) {
    const o = m as { role?: unknown; content?: unknown };
    if ((o.role !== 'user' && o.role !== 'assistant') || typeof o.content !== 'string') return null;
    const c = o.content.trim().slice(0, 4000);
    if (!c) return null;
    ms.push({ role: o.role, content: c });
  }
  if (ms[0]!.role !== 'user' || ms[ms.length - 1]!.role !== 'user') return null;
  // Solo los 12 últimos mensajes, empezando siempre por uno del usuario.
  let r = ms.slice(-12);
  while (r[0]!.role !== 'user') r = r.slice(1);
  return r;
}
