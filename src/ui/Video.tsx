// Analizar un swing grabado: el vídeo se queda en el móvil; se sacan 12 fotogramas
// pequeños, se envían al Caddie (Claude, con tu clave) y no se guardan en ningún sitio.
import { useEffect, useRef, useState } from 'react';
import { tx } from '../i18n/t';
import { api, rest } from '../datos/sesion';
import { instantes, sacarFotogramas, type Fotograma } from '../video/fotogramas';
import { ConCuenta } from './Cuenta';
import { Respuesta } from './Caddie';
import { Nav } from './Nav';
import { Sello } from './Sello';
import { useMano } from './preferencias';

type Palo = 'hierro' | 'wedge' | 'driver' | 'madera' | 'putter';
type Vista = 'frente' | 'detras' | 'otra';
const PALOS: [Palo, string][] = [['hierro', 'Hierro'], ['wedge', 'Wedge'], ['driver', 'Driver'], ['madera', 'Madera'], ['putter', 'Putter']];
const VISTAS: [Vista, string][] = [['frente', 'De frente'], ['detras', 'Detrás de la línea'], ['otra', 'Otra']];
/** Fotogramas que se pueden pedir: más fotos = más cerca unas de otras (y algo más caro). */
const CANTIDADES: [string, string][] = [['12', '12'], ['24', '24'], ['36', '36']];
const seg = (t: number) => `${t.toFixed(1).replace('.', ',')} s`;

function Elegir<T extends string>({ titulo, opciones, valor, poner }: { titulo: string; opciones: [T, string][]; valor: T; poner: (v: T) => void }) {
  return (
    <div className="campo">
      <span className="rotulo">{titulo}</span>
      <div className="fichas" role="radiogroup" aria-label={titulo}>
        {opciones.map(([v, n]) => (
          <button key={v} type="button" role="radio" aria-checked={valor === v} className={valor === v ? 'on' : undefined} onClick={() => poner(v)}>{tx(n)}</button>
        ))}
      </div>
    </div>
  );
}

function Analisis() {
  const [mano] = useMano();
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [duracion, setDuracion] = useState(0);
  const [inicio, setInicio] = useState(0);
  const [fin, setFin] = useState(0);
  const [palo, setPalo] = useState<Palo>('hierro');
  const [vista, setVista] = useState<Vista>('detras');
  const [nota, setNota] = useState('');
  const [n, setN] = useState('24');
  const [fotos, setFotos] = useState<Fotograma[] | null>(null);
  const [estado, setEstado] = useState<'' | 'sacando' | 'analizando'>('');
  const [resultado, setResultado] = useState('');
  const [error, setError] = useState('');
  const [guardado, setGuardado] = useState(false);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  const elegirVideo = (f: File | undefined) => {
    if (!f) return;
    if (src) URL.revokeObjectURL(src);
    setSrc(URL.createObjectURL(f));
    setFotos(null); setResultado(''); setError(''); setGuardado(false);
  };
  const alCargar = () => {
    const d = video.current?.duration ?? 0;
    if (!Number.isFinite(d) || d <= 0) { setError(tx('Este navegador no puede leer el vídeo. Prueba a grabarlo de nuevo o con otro navegador.')); return; }
    setDuracion(d); setInicio(0); setFin(d);
  };
  const marcar = (cual: 'inicio' | 'fin') => {
    const t = video.current?.currentTime ?? 0;
    if (cual === 'inicio') { setInicio(Math.min(t, fin - 0.3)); } else { setFin(Math.max(t, inicio + 0.3)); }
    setFotos(null); setResultado('');
  };
  const sacar = async () => {
    if (!video.current) return;
    setEstado('sacando'); setError('');
    try {
      setFotos(await sacarFotogramas(video.current, instantes(inicio, fin, Number(n))));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEstado('');
    }
  };
  const analizar = async () => {
    if (!fotos) return;
    setEstado('analizando'); setError(''); setResultado(''); setGuardado(false);
    try {
      const r = await api<{ texto: string }>('swing', {
        method: 'POST',
        body: JSON.stringify({ fotos: fotos.map((f) => ({ t: f.t, datos: f.datos })), palo, vista, nota, mano }),
      });
      if (!r.texto) throw new Error(tx('El Caddie no ha devuelto respuesta. Vuelve a intentarlo.'));
      setResultado(r.texto);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEstado('');
    }
  };
  const guardar = async () => {
    const nombre = PALOS.find(([v]) => v === palo)![1].toLowerCase();
    const r = await rest('golf_clases', {
      method: 'POST',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({ tipo: 'analisis', titulo: tx('Análisis de vídeo · {0}', [nombre]), trabajado: resultado.slice(0, 4000), a_practicar: '' }),
    }).catch(() => null);
    if (r?.ok) setGuardado(true); else setError(tx('No se ha podido guardar en la Libreta.'));
  };

  const largo = fin - inicio;
  return (
    <div className="analisis">
      <div className="ejercicio">
        <p className="rotulo verde">{tx('Cómo grabar')}</p>
        <ul>
          <li>{tx('Móvil quieto (en un trípode o apoyado), a la altura de tus manos.')}</li>
          <li>{tx('Que salgas entero, con el palo y la bola, y con buena luz.')}</li>
          <li>{tx('De frente o desde detrás de la línea. Un solo golpe por vídeo.')}</li>
        </ul>
        <p className="nota-form">{tx('El vídeo no sale de tu móvil: solo se envían al Caddie unas fotos pequeñas sacadas de él, y no se guardan.')}</p>
      </div>

      <label className="boton ancho subir">
        {src ? tx('Elegir otro vídeo') : tx('Grabar o elegir un vídeo')}
        <input type="file" accept="video/*" onChange={(e) => elegirVideo(e.target.files?.[0])} hidden />
      </label>

      {src && (
        <>
          <video ref={video} src={src} className="video" controls playsInline muted preload="auto" onLoadedMetadata={alCargar} />
          {duracion > 0 && (
            <div className="grupo">
              <p>{tx('Mueve el vídeo y marca dónde empieza y acaba el golpe (de la postura al final).')}</p>
              <div className="fila-botones">
                <button className="boton secundario" type="button" onClick={() => marcar('inicio')}>{tx('Marcar inicio')}</button>
                <button className="boton secundario" type="button" onClick={() => marcar('fin')}>{tx('Marcar final')}</button>
              </div>
              <p className="lapiz">{tx('Del {0} al {1} ({2})', [seg(inicio), seg(fin), seg(largo)])}</p>
              {largo > 8 && <p className="error">{tx('Es muy largo para un solo golpe: las fotos quedarán separadas y el swing puede caer entre ellas.')}</p>}
              <Elegir titulo={tx('Fotogramas')} opciones={CANTIDADES} valor={n} poner={(v) => { setN(v); setFotos(null); setResultado(''); }} />
              <p className="nota-form">{tx('Una foto cada {0}. Más fotos = más detalle del movimiento y algo más de coste.', [`${(largo / (Number(n) - 1)).toFixed(2).replace('.', ',')} s`])}</p>
              <Elegir titulo={tx('Palo')} opciones={PALOS} valor={palo} poner={setPalo} />
              <Elegir titulo={tx('Desde dónde está grabado')} opciones={VISTAS} valor={vista} poner={setVista} />
              <label className="campo">
                <span className="rotulo">{tx('¿Algo en concreto? (opcional)')}</span>
                <textarea rows={2} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} placeholder={tx('Por ejemplo: se me va a la derecha')} />
              </label>
              <button className="boton ancho" type="button" onClick={sacar} disabled={estado !== ''}>{estado === 'sacando' ? tx('Sacando fotogramas…') : tx('Sacar fotogramas')}</button>
            </div>
          )}
        </>
      )}

      {fotos && (
        <div className="grupo">
          <span className="rotulo">{tx('Esto es lo que verá el Caddie')}</span>
          <ol className={fotos.length > 12 ? 'hoja-contactos densa' : 'hoja-contactos'}>
            {fotos.map((f, i) => (
              <li key={i}><img src={f.url} alt={tx('Fotograma {0}, segundo {1}', [i + 1, f.t.toFixed(2)])} /><span>{i + 1}</span></li>
            ))}
          </ol>
          <button className="boton ancho" type="button" onClick={analizar} disabled={estado !== ''}>{estado === 'analizando' ? tx('El caddie está mirando tu swing… (puede tardar un minuto)') : tx('Analizar con el Caddie')}</button>
          <p className="nota-form">{tx('Responde Claude con tu clave (unos céntimos por análisis; algo más cuantas más fotos). Puede equivocarse: lo que diga tu profe manda.')}</p>
        </div>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {resultado && (
        <div className="grupo">
          <div className="msj msj-caddie">
            <span className="rotulo verde">{tx('Caddie')}</span>
            <Respuesta texto={resultado} />
          </div>
          {guardado
            ? <p className="lapiz">{tx('Guardado en tu Libreta.')}</p>
            : <button className="boton secundario" type="button" onClick={guardar}>{tx('Guardar en la Libreta')}</button>}
        </div>
      )}
    </div>
  );
}

export function Video() {
  return (
    <div className="pantalla">
      <header className="cabecera-seccion">
        <a className="rotulo" href="#/caddie">{tx('← Caddie')}</a>
        <h1>{tx('Analizar mi swing')}</h1>
      </header>
      <main className="contenido">
        <ConCuenta><Analisis /></ConCuenta>
        <Sello />
      </main>
      <Nav actual="caddie" />
    </div>
  );
}
