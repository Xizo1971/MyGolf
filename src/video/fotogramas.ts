// Fotogramas de un vídeo, sacados en el propio móvil: el vídeo nunca se sube.

/** `n` instantes repartidos entre `inicio` y `fin` (ambos incluidos), en segundos. */
export function instantes(inicio: number, fin: number, n: number): number[] {
  if (n < 2 || fin <= inicio) return [inicio];
  const paso = (fin - inicio) / (n - 1);
  return Array.from({ length: n }, (_, i) => Math.round((inicio + i * paso) * 1000) / 1000);
}

/** Tamaño reducido para que el lado largo no pase de `maxLado` (sin agrandar). */
export function reducir(ancho: number, alto: number, maxLado: number): { ancho: number; alto: number } {
  const k = Math.min(1, maxLado / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * k), alto: Math.round(alto * k) };
}

/**
 * Tokens que cuesta una imagen en la API de Claude: un token por cada bloque de 28×28 px
 * (documentación de Visión de Claude).
 */
export function tokensImagen(ancho: number, alto: number): number {
  return Math.ceil(ancho / 28) * Math.ceil(alto / 28);
}

/** Lleva el vídeo a un instante y espera a que esté pintado. */
function irA(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((ok, mal) => {
    const fuera = setTimeout(() => { limpiar(); mal(new Error('El vídeo no responde.')); }, 8000);
    const listo = () => { limpiar(); ok(); };
    const limpiar = () => { clearTimeout(fuera); video.removeEventListener('seeked', listo); };
    video.addEventListener('seeked', listo);
    video.currentTime = Math.min(Math.max(t, 0), Math.max(0, video.duration - 0.01));
  });
}

export interface Fotograma { t: number; datos: string; url: string }

/** Saca los fotogramas como JPEG (base64 para enviar y una URL para enseñarlos). */
export async function sacarFotogramas(video: HTMLVideoElement, tiempos: number[], maxLado = 784): Promise<Fotograma[]> {
  const { ancho, alto } = reducir(video.videoWidth, video.videoHeight, maxLado);
  if (!ancho || !alto) throw new Error('No se puede leer este vídeo en este navegador.');
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Este navegador no deja procesar el vídeo.');
  video.pause();
  const fotos: Fotograma[] = [];
  for (const t of tiempos) {
    await irA(video, t);
    ctx.drawImage(video, 0, 0, ancho, alto);
    const url = lienzo.toDataURL('image/jpeg', 0.82);
    fotos.push({ t, url, datos: url.slice(url.indexOf(',') + 1) });
  }
  return fotos;
}
