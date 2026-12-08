// Análisis de un golpe (cualquiera: putt, chip, pitch, búnker, swing completo o salida) a
// partir de fotogramas. El vídeo no sale del móvil: la app extrae unos fotogramas (JPEG
// pequeños) y solo esos viajan, sin guardarse en ningún sitio.
//
// Si el jugador no dice qué golpe es, Claude lo detecta y lo dice en la primera línea
// («GOLPE: chip»). Si no está seguro, responde solo «GOLPE: desconocido» y la app le pide
// al jugador que lo elija.
import type { Clase, Contenido } from './caddie';

/** Hasta 36: por encima de 20 imágenes la API exige que ninguna pase de 2000 px (las nuestras tienen 784). */
export const MAX_FOTOS = 36;
const MAX_BYTES_FOTO = 400_000; // en base64

export type Golpe = 'putt' | 'chip' | 'pitch' | 'bunker' | 'completo' | 'salida';
export type Vista = 'frente' | 'detras' | 'otra';

export interface PeticionSwing {
  fotos: { t: number; datos: string }[];
  /** null = que lo detecte Claude. */
  golpe: Golpe | null;
  vista: Vista;
  nota: string;
  mano: 'diestro' | 'zurdo';
}

/** Cada golpe: nombre, en qué fijarse y en qué hoyo del curso se explica. */
export const GOLPES: Record<Golpe, { nombre: string; mirar: string }> = {
  putt: {
    nombre: 'putt',
    mirar: 'ojos encima de la bola; hombros, brazos y putter forman un triángulo que se mueve entero como un péndulo desde los hombros; muñecas quietas; cabeza quieta hasta después de golpear; recorrido tan largo hacia atrás como hacia delante (hoyos 6 y 7 de Principiante)',
  },
  chip: {
    nombre: 'chip',
    mirar: 'pies juntos y algo abiertos; bola algo retrasada; más peso en el pie adelantado durante todo el golpe; manos por delante de la bola con el palo inclinado hacia el objetivo; lo mueven los hombros, sin doblar las muñecas; golpe corto que no se frena (hoyo 8)',
  },
  pitch: {
    nombre: 'pitch',
    mirar: 'medio swing de 9 a 3 (brazo de arriba horizontal atrás, el otro brazo horizontal delante); algo de bisagra de muñecas al subir; peso adelante; el cuerpo gira y sigue girando después del golpe; mismo ritmo (hoyo 9)',
  },
  bunker: {
    nombre: 'golpe de búnker',
    mirar: 'pies clavados en la arena y algo abiertos; cara del palo abierta; más peso en el pie adelantado; el palo entra en la arena unos 5 cm detrás de la bola y saca arena; swing largo y terminado. Si se ve que el palo toca la arena antes de golpear (al preparar o en un swing de práctica), avisa de que es penalización (Regla 12.2b) (hoyo 14)',
  },
  completo: {
    nombre: 'swing completo con un hierro, una madera o un híbrido',
    mirar: 'postura (inclinado desde la cadera, espalda recta, rodillas flexionadas, brazos colgando); subida con giro de hombros hasta que la espalda mira al objetivo; inclinación de la espalda mantenida; impacto con las manos por delante y el peso en el pie adelantado (la chuleta, si se ve, después de la bola); final de cara al objetivo, en equilibrio y con el pie de atrás de puntillas (hoyos 4, 10 y 11)',
  },
  salida: {
    nombre: 'salida con el driver (bola en el tee)',
    mirar: 'pies más separados que los hombros; bola adelantada, frente al talón adelantado, sobre el tee; hombro de atrás algo más bajo; barrer la bola sin clavar el palo; mismo ritmo, sin intentar pegar más fuerte; final completo y en equilibrio (hoyos 10 y 13)',
  },
};

const VISTAS: Record<Vista, string> = {
  frente: 'de frente (la cámara mira al jugador de cara, a la altura de las manos)',
  detras: 'desde detrás de la línea (la cámara está detrás, en la línea del objetivo)',
  otra: 'desde otro ángulo',
};

const esGolpe = (x: unknown): x is Golpe => typeof x === 'string' && x in GOLPES;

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
  const golpe = esGolpe(o.golpe) ? o.golpe : null;
  const vista = (Object.keys(VISTAS) as Vista[]).includes(o.vista as Vista) ? (o.vista as Vista) : 'otra';
  const nota = typeof o.nota === 'string' ? o.nota.trim().slice(0, 500) : '';
  const mano = o.mano === 'zurdo' ? 'zurdo' : 'diestro';
  return { fotos, golpe, vista, nota, mano };
}

export function instruccionesSwing(p: PeticionSwing, clases: Clase[]): string {
  const notas = clases.length
    ? clases.slice(0, 4).map((c) => `- ${c.fecha} · ${c.titulo}. Trabajamos: ${c.trabajado || '—'}. A practicar: ${c.a_practicar || '—'}`).join('\n')
    : '(sin clases apuntadas)';
  const lista = (Object.keys(GOLPES) as Golpe[]).map((g) => `- ${g}: ${GOLPES[g].nombre}. En qué fijarse: ${GOLPES[g].mirar}.`).join('\n');
  const queGolpe = p.golpe
    ? `El jugador dice que es un **${GOLPES[p.golpe].nombre}**. Analízalo como tal. Empieza la respuesta con la línea «GOLPE: ${p.golpe}». Si las imágenes muestran claramente otro tipo de golpe, dilo al principio del análisis.`
    : `El jugador no ha dicho qué golpe es. Antes de nada, decide cuál es de esta lista mirando el palo (putter, wedge, hierro, driver), el tee, la arena, la postura y el largo del movimiento.
- Si estás seguro, empieza la respuesta con la línea «GOLPE: <clave>» (por ejemplo «GOLPE: chip») y analízalo como ese golpe.
- Si NO estás seguro, responde SOLO con dos líneas: «GOLPE: desconocido» y, en la siguiente, en una frase, qué te hace dudar. No analices nada más: la app le preguntará al jugador qué golpe es.`;

  return `Eres el Caddie de MyGolf y analizas un golpe de un jugador principiante ${p.mano} que recibe clases con un profesor.
Recibes ${p.fotos.length} fotogramas de un mismo golpe, grabado ${VISTAS[p.vista]}, en orden y con su segundo dentro del vídeo.

Tipos de golpe (clave: descripción y en qué fijarse):
${lista}

${queGolpe}

Después de esa primera línea, responde así (en español de España, claro, sin jerga sin explicar; **negrita** solo para lo clave; sin tablas ni encabezados con #):
1. **Qué se ve bien**: una o dos cosas concretas.
2. **Lo primero a corregir**: como mucho dos cosas, las que más influyen en ESE tipo de golpe, cada una con en qué fotograma se ve (por ejemplo «en el fotograma 4»), por qué importa y un ejercicio sencillo para practicarlo, y el hoyo del curso donde se explica.
3. **Lo que no puedo ver**: di con franqueza qué no se puede juzgar con estos fotogramas (la cara del palo en el impacto, la velocidad, el ritmo, adónde va la bola, lo que tape el ángulo de la cámara).
4. Una línea final: qué preguntarle al profesor en la próxima clase.

Grado de confianza: empieza CADA punto de «Qué se ve bien» y CADA corrección con una de estas tres marcas, exactamente así, y nada más delante:
- [confianza: alta] → se ve con claridad en varios fotogramas y el ángulo de la cámara permite juzgarlo.
- [confianza: media] → se ve en uno o dos fotogramas, o el ángulo o la nitidez lo dificultan algo.
- [confianza: baja] → es una impresión que el ángulo o la calidad no permiten confirmar.
Elige la marca con honestidad. Una confianza baja no es motivo para quitar una corrección: inclúyela igual con su marca.

Reglas:
- Basa todo en lo que se ve en las imágenes. Si una imagen está borrosa, el jugador no sale entero o el ángulo no deja ver algo, dilo en vez de suponerlo.
- Si los fotogramas no muestran un golpe de golf, o la calidad no permite analizar nada, dilo y explica cómo grabar mejor (móvil quieto a la altura de las manos, jugador entero, buena luz, ${VISTAS.frente} o ${VISTAS.detras}).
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
  bloques.push({ type: 'text', text: p.nota ? `Lo que me gustaría que miraras: ${p.nota}` : 'Analiza el golpe.' });
  return bloques;
}

export interface Analisis {
  /** Tipo de golpe (detectado o indicado); 'desconocido' si Claude no ha sabido cuál es. */
  golpe: Golpe | 'desconocido' | null;
  /** El análisis sin la línea «GOLPE: …» (o el motivo de la duda, si es desconocido). */
  texto: string;
}

/** Separa la primera línea «GOLPE: …» del resto de la respuesta. */
export function leerAnalisis(respuesta: string): Analisis {
  const m = /^\s*\**\s*GOLPE\s*:\s*\**\s*([a-zA-Záéíóúñ_]+)\**\s*\n?/i.exec(respuesta);
  if (!m) return { golpe: null, texto: respuesta.trim() };
  const clave = m[1]!.toLowerCase().replace('búnker', 'bunker');
  const golpe = clave === 'desconocido' ? 'desconocido' : esGolpe(clave) ? clave : null;
  return { golpe, texto: respuesta.slice(m[0].length).trim() };
}
