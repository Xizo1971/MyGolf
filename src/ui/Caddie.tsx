// El Caddie: preguntas sobre el curso y plan de práctica de la semana (Claude, con tu clave).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { tx } from '../i18n/t';
import { api, rest } from '../datos/sesion';
import { ConCuenta } from './Cuenta';
import { Nav } from './Nav';
import { Sello } from './Sello';
import { Texto } from './Texto';
import { useMano } from './preferencias';

interface Mensaje { role: 'user' | 'assistant'; content: string }
const SS = 'mygolf.caddie';

function leerConversacion(): Mensaje[] {
  try { return JSON.parse(sessionStorage.getItem(SS) ?? '[]') as Mensaje[]; } catch { return []; }
}

type Nivel = 'alta' | 'media' | 'baja';
const MARCA = /^\s*\[confianza:?\s*(alta|media|baja)\]\s*/i;
const PUNTOS: Record<Nivel, number> = { alta: 3, media: 2, baja: 1 };

/** Grado de confianza: tres puntos (llenos según el nivel) y la palabra. */
export function Confianza({ nivel }: { nivel: Nivel }) {
  const n = PUNTOS[nivel];
  return (
    <span className={`confianza confianza-${nivel}`} title={tx('Confianza {0}', [nivel])}>
      <span aria-hidden="true">{'●'.repeat(n)}{'○'.repeat(3 - n)}</span> {tx(nivel)}
    </span>
  );
}

/** Una línea con su marca de confianza delante (si la tiene). */
function Linea({ t }: { t: string }) {
  const m = MARCA.exec(t);
  if (!m) return <Texto t={t} />;
  return <><Confianza nivel={m[1]!.toLowerCase() as Nivel} /> <Texto t={t.slice(m[0].length)} /></>;
}

/** Respuesta del Caddie: párrafos y listas, con **negritas** y marcas de confianza. */
export function Respuesta({ texto }: { texto: string }) {
  const bloques = texto.split(/\n\s*\n/);
  const conMarcas = /\[confianza:?\s*(alta|media|baja)\]/i.test(texto);
  return (
    <>
      {bloques.map((b, i) => {
        const lineas = b.split('\n').filter((l) => l.trim());
        if (lineas.length > 0 && lineas.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
          return <ol key={i}>{lineas.map((l, k) => <li key={k}><Linea t={l.replace(/^\s*\d+[.)]\s+/, '')} /></li>)}</ol>;
        }
        if (lineas.length > 0 && lineas.every((l) => /^\s*([-•*]|\d+[.)])\s+/.test(l))) {
          return <ul key={i}>{lineas.map((l, k) => <li key={k}><Linea t={l.replace(/^\s*([-•*]|\d+[.)])\s+/, '')} /></li>)}</ul>;
        }
        return <p key={i}>{lineas.map((l, k) => <span key={k}>{k > 0 && <br />}<Linea t={l} /></span>)}</p>;
      })}
      {conMarcas && (
        <p className="leyenda-confianza">
          {tx('Confianza:')} <Confianza nivel="alta" /> {tx('se ve claro')} · <Confianza nivel="media" /> {tx('se ve, con dudas')} · <Confianza nivel="baja" /> {tx('impresión sin confirmar')}
        </p>
      )}
    </>
  );
}

function Charla() {
  const [mano] = useMano();
  const [mensajes, setMensajes] = useState<Mensaje[]>(leerConversacion);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState('');
  const [tieneClave, setTieneClave] = useState<boolean | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    rest('golf_ajustes?select=clave_pista').then((r) => (r.ok ? r.json() : [])).then((f: { clave_pista: string | null }[]) => setTieneClave(Boolean(f[0]?.clave_pista))).catch(() => setTieneClave(false));
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem(SS, JSON.stringify(mensajes)); } catch { /* nada */ }
    fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [mensajes, pensando]);

  const enviar = async (contenido: string, modo: 'pregunta' | 'plan') => {
    const nuevos: Mensaje[] = [...mensajes, { role: 'user', content: contenido }];
    setMensajes(nuevos);
    setTexto('');
    setError('');
    setPensando(true);
    try {
      const r = await api<{ texto: string }>('caddie', { method: 'POST', body: JSON.stringify({ modo, mensajes: nuevos, mano }) });
      if (!r.texto) throw new Error(tx('El Caddie no ha devuelto respuesta. Vuelve a intentarlo.'));
      setMensajes([...nuevos, { role: 'assistant', content: r.texto }]);
    } catch (err) {
      setError((err as Error).message);
      setMensajes(mensajes); // se quita la pregunta que no ha tenido respuesta
      setTexto(modo === 'pregunta' ? contenido : '');
    } finally {
      setPensando(false);
    }
  };
  const alEnviar = (e: FormEvent) => {
    e.preventDefault();
    if (texto.trim() && !pensando) void enviar(texto.trim(), 'pregunta');
  };

  if (tieneClave === null) return <p className="gris">{tx('Cargando…')}</p>;
  if (!tieneClave) {
    return <p className="lapiz grande">{tx('Para hablar con el Caddie, guarda antes tu clave de Claude en')} <a href="#/ajustes">{tx('Ajustes')}</a>.</p>;
  }
  return (
    <div className="charla">
      <a className="boton secundario ancho enlace-video" href="#/video">{tx('Analizar un vídeo de un golpe')}</a>
      {mensajes.length === 0 && (
        <p className="lapiz grande gris">{tx('Pregúntame dudas del curso («¿por qué se me va la bola a la derecha?») o pídeme un plan de práctica a partir de tus clases.')}</p>
      )}
      {mensajes.map((m, i) => (
        <div key={i} className={m.role === 'user' ? 'msj msj-yo' : 'msj msj-caddie'}>
          {m.role === 'assistant' && <span className="rotulo verde">{tx('Caddie')}</span>}
          {m.role === 'user' ? <p>{m.content}</p> : <Respuesta texto={m.content} />}
        </div>
      ))}
      {pensando && <p className="lapiz gris" aria-live="polite">{tx('El caddie está pensando…')}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div ref={fin} />
      <div className="fila-botones">
        <button className="boton secundario" type="button" disabled={pensando} onClick={() => void enviar(tx('Hazme un plan de práctica para esta semana con lo que he apuntado de mis clases.'), 'plan')}>
          {tx('Plan para esta semana')}
        </button>
        {mensajes.length > 0 && (
          <button className="boton secundario" type="button" disabled={pensando} onClick={() => { setMensajes([]); setError(''); }}>{tx('Empezar de nuevo')}</button>
        )}
      </div>
      <form className="formulario" onSubmit={alEnviar}>
        <label className="campo">
          <span className="rotulo">{tx('Tu pregunta')}</span>
          <textarea rows={3} maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <button className="boton ancho" type="submit" disabled={pensando || !texto.trim()}>{tx('Preguntar')}</button>
        <p className="nota-form">{tx('Responde Claude con tu clave. Puede equivocarse: lo que diga tu profe manda.')}</p>
      </form>
    </div>
  );
}

export function Caddie() {
  return (
    <div className="pantalla">
      <header className="cabecera-seccion">
        <span className="rotulo">{tx('Pregunta lo que quieras')}</span>
        <h1>{tx('Caddie')}</h1>
      </header>
      <main className="contenido">
        <ConCuenta><Charla /></ConCuenta>
        <Sello />
      </main>
      <Nav actual="caddie" />
    </div>
  );
}
