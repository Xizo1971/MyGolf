// Análisis de un swing a partir de fotogramas. El vídeo no sale del móvil: la app extrae
// unos pocos fotogramas (JPEG pequeños) y solo esos viajan, sin guardarse en ningún sitio.
import { PROGRAMA } from '../src/curso/programa';
import type { Clase, Contenido } from './caddie';

/** Hasta 36: por encima de 20 imágenes la API exige que ninguna pase de 2000 px (las nuestras tienen 784). */
export const MAX_FOTOS = 36;
const MAX_BYTES_FOTO = 400_000; // en base64

export type Palo = 'hierro' | 'wedge' | 'driver' | 'madera' | 'putter';
export type Vista = 'frente' | 'detras' | 'otra';

export interface PeticionSwing {
  fotos: { t: number; datos: string }[];
  palo: Palo;
  vista: Vista;
  nota: string;
  mano: 'diestro' | 'zurdo';
}

const PALOS: Record<Palo, string> = { hierro: 'un hierro', wedge: 'un wedge (golpe corto)', driver: 'el driver', madera: 'una madera o un híbrido', putter: 'el putter' };
const VISTAS: Record<Vista, string> = {
  frente: 'de frente (la cámara mira al jugador de cara, a la altura de las manos)',
  detras: 'desde detrás de la línea (la cámara está detrás, en la línea del objetivo)',
  otra: 'desde otro ángulo',
};

/** Valida lo que manda la app. Devuelve la petición limpia o un mensaje de error. */
export function validarSwing(x: unknown): PeticionSwing | string {
  const o = (x ?? {}) as Record<string, unknown>;
  if (!Array.isArray(o.fotos) || o.fotos.length < 4 || o.fotos.length > MAX_FOTOS) return `Hacen falta entre 4 y ${MAX_FOTOS} fotogramas.`;
  const fotos: PeticionSwing['fotos'] = [];
  for (const f of o.fotos) {
    const g = f as { t?: unknown; datos?: unknown };
    if (typeof g.t !== 'number' || !Number.isFinite(g.t) || typeof g.datos !== 'string') return 'Fotograma no válido.';
    if (g.datos.length > MAX_BYTES_FOTO || !/^[A-Za-z0-9+/=]+$/.test(g.datos)) return 'Fotograma demasiado grande o no válido.';
    fotos.push({ t: Math.round(g.t * 100) / 100, datos: g.datos });
  }
  const palo = (Object.keys(PALOS) as Palo[]).includes(o.palo as Palo) ? (o.palo as Palo) : 'hierro';
  const vista = (Object.keys(VISTAS) as Vista[]).includes(o.vista as Vista) ? (o.vista as Vista) : 'otra';
  const nota = typeof o.nota === 'string' ? o.nota.trim().slice(0, 500) : '';
  const mano = o.mano === 'zurdo' ? 'zurdo' : 'diestro';
  return { fotos, palo, vista, nota, mano };
}

export function instruccionesSwing(p: PeticionSwing, clases: Clase[]): string {
  const temas = PROGRAMA.filter((e) => e.nivel === 'principiante').map((e) => `${e.numero}: ${e.titulo}`).join('; ');
  const notas = clases.length
    ? clases.slice(0, 4).map((c) => `- ${c.fecha} · ${c.titulo}. Trabajamos: ${c.trabajado || '—'}. A practicar: ${c.a_practicar || '—'}`).join('\n')
    : '(sin clases apuntadas)';
  return `Eres el Caddie de MyGolf y analizas el swing de un jugador principiante ${p.mano} que recibe clases con un profesor.
Recibes ${p.fotos.length} fotogramas de un mismo golpe con ${PALOS[p.palo]}, grabado ${VISTAS[p.vista]}, en orden y con su segundo dentro del vídeo.

Cómo responder (en español de España, claro, sin jerga sin explicar; **negrita** solo para lo clave; sin tablas ni encabezados con #):
1. **Qué se ve bien**: una o dos cosas concretas.
2. **Lo primero a corregir**: como mucho dos cosas, las que más influyen, cada una con en qué fotograma se ve (por ejemplo «en el fotograma 4»), por qué importa y un ejercicio sencillo para practicarlo. Si viene al caso, remite a su hoyo del curso de Principiante (${temas}).

Grado de confianza: empieza CADA punto de «Qué se ve bien» y CADA corrección con una de estas tres marcas, exactamente así, y nada más delante:
- [confianza: alta] → se ve con claridad en varios fotogramas y el ángulo de la cámara permite juzgarlo.
- [confianza: media] → se ve en uno o dos fotogramas, o el ángulo o la nitidez lo dificultan algo.
- [confianza: baja] → es una impresión que el ángulo o la calidad no permiten confirmar.
Elige la marca con honestidad. Una confianza baja no es motivo para quitar una corrección: inclúyela igual con su marca.
3. **Lo que no puedo ver**: di con franqueza qué no se puede juzgar con estos fotogramas (la cara del palo en el impacto, la velocidad, el ritmo, lo que tape el ángulo de la cámara).
4. Una línea final: qué preguntarle al profesor en la próxima clase.

Reglas:
- Basa todo en lo que se ve en las imágenes. Si una imagen está borrosa, el jugador no sale entero o el ángulo no deja ver algo, dilo en vez de suponerlo.
- Si los fotogramas no muestran un swing de golf, o la calidad no permite analizar nada, dilo y explica cómo grabar mejor (móvil quieto a la altura de las manos, jugador entero, buena luz, ${VISTAS.frente} o ${VISTAS.detras}).
- Lo que diga el profesor manda: si algo choca con sus notas, señálalo y que lo pregunte.
- Nada de consejos médicos: si se aprecia una postura que pueda hacer daño, recomienda consultarlo con el profesor.
- No identifiques ni describas a la persona más allá de su postura y su movimiento.

Sus últimas clases con el profesor:
${notas}`;
}

/** El mensaje del usuario: cada fotograma precedido de su número y segundo. */
export function contenidoSwing(p: PeticionSwing): Contenido {
  const bloques: Exclude<Contenido, string> = [];
  p.fotos.forEach((f, i) => {
    bloques.push({ type: 'text', text: `Fotograma ${i + 1} (segundo ${f.t.toFixed(2)})` });
    bloques.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.datos } });
  });
  bloques.push({ type: 'text', text: p.nota ? `Lo que me gustaría que miraras: ${p.nota}` : 'Analiza mi swing.' });
  return bloques;
}
