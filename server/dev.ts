// Servidor local: sirve public/ y pasa /api/* al Worker (con las variables de wrangler.jsonc
// y el secreto CLAVE_CIFRADO del entorno, si lo hay).
import { VERSION } from '../src/version';
import worker, { type Env } from '../worker/index';
import { SUPABASE_CLAVE_PUBLICA, SUPABASE_URL } from '../src/datos/config';

const env = {
  ASSETS: { fetch: async () => new Response(Bun.file('public/version.json')) },
  SUPABASE_URL,
  SUPABASE_CLAVE_PUBLICA,
  MODELO_CADDIE: process.env.MODELO_CADDIE ?? 'claude-sonnet-5-5',
  CLAVE_CIFRADO: process.env.CLAVE_CIFRADO,
} as unknown as Env;

const PUERTO = Number(process.env.PORT ?? 8788);

Bun.serve({
  port: PUERTO,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/api/salud') {
      const f = Bun.file('public/version.json');
      const sello = (await f.exists()) ? await f.json() : { version: VERSION };
      return Response.json({ ok: true, ...sello, local: true });
    }
    if (url.pathname.startsWith('/api/')) return worker.fetch(req, env);
    const ruta = url.pathname === '/' ? '/index.html' : url.pathname;
    const f = Bun.file(`public${ruta}`);
    if (await f.exists()) return new Response(f);
    return new Response(Bun.file('public/index.html'));
  },
});
console.log(`MyGolf en http://localhost:${PUERTO}`);
