// La Libreta: lo que se trabajó en cada clase con el profesor y lo que toca practicar.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { tx } from '../i18n/t';
import { rest } from '../datos/sesion';
import { ConCuenta } from './Cuenta';
import { Nav } from './Nav';
import { Sello } from './Sello';

export interface Clase {
  id: string;
  fecha: string;
  titulo: string;
  trabajado: string;
  a_practicar: string;
  tipo: 'clase' | 'analisis';
}

const hoyISO = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD en hora local

export function fechaLarga(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a!, m! - 1, d!).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function Editor({ clase, alTerminar }: { clase: Clase | null; alTerminar: (cambio: boolean) => void }) {
  const [fecha, setFecha] = useState(clase?.fecha ?? hoyISO());
  const [titulo, setTitulo] = useState(clase?.titulo ?? '');
  const [trabajado, setTrabajado] = useState(clase?.trabajado ?? '');
  const [aPracticar, setAPracticar] = useState(clase?.a_practicar ?? '');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    setError('');
    const fila = { fecha, titulo: titulo.trim(), trabajado: trabajado.trim(), a_practicar: aPracticar.trim() };
    try {
      const r = clase
        ? await rest(`golf_clases?id=eq.${clase.id}`, { method: 'PATCH', body: JSON.stringify(fila), headers: { prefer: 'return=minimal' } })
        : await rest('golf_clases', { method: 'POST', body: JSON.stringify(fila), headers: { prefer: 'return=minimal' } });
      if (!r.ok) throw new Error();
      alTerminar(true);
    } catch {
      setError(tx('No se ha podido guardar. ¿Tienes conexión?'));
      setOcupado(false);
    }
  };
  const borrar = async () => {
    if (!clase) return;
    if (!confirmarBorrado) { setConfirmarBorrado(true); return; }
    setOcupado(true);
    const r = await rest(`golf_clases?id=eq.${clase.id}`, { method: 'DELETE' }).catch(() => null);
    if (r?.ok) alTerminar(true);
    else { setError(tx('No se ha podido borrar.')); setOcupado(false); }
  };

  return (
    <form className="formulario tarjeta-clase" onSubmit={guardar}>
      <span className="rotulo verde">{clase ? tx('Editar clase') : tx('Nueva clase')}</span>
      <label className="campo">
        <span className="rotulo">{tx('Fecha')}</span>
        <input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </label>
      <label className="campo">
        <span className="rotulo">{tx('Tema de la clase')}</span>
        <input type="text" required maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={tx('Por ejemplo: grip y postura')} />
      </label>
      <label className="campo">
        <span className="rotulo">{tx('Qué trabajamos')}</span>
        <textarea rows={4} maxLength={4000} value={trabajado} onChange={(e) => setTrabajado(e.target.value)} placeholder={tx('Lo que te explicó y te corrigió el profe')} />
      </label>
      <label className="campo">
        <span className="rotulo">{tx('Qué tengo que practicar')}</span>
        <textarea rows={3} maxLength={4000} value={aPracticar} onChange={(e) => setAPracticar(e.target.value)} placeholder={tx('Los deberes hasta la próxima clase')} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="fila-botones">
        <button className="boton" type="submit" disabled={ocupado}>{tx('Guardar')}</button>
        <button className="boton secundario" type="button" onClick={() => alTerminar(false)} disabled={ocupado}>{tx('Cancelar')}</button>
        {clase && (
          <button className="boton peligro" type="button" onClick={borrar} disabled={ocupado}>
            {confirmarBorrado ? tx('¿Seguro? Toca otra vez') : tx('Borrar')}
          </button>
        )}
      </div>
    </form>
  );
}

function ListaClases() {
  const [clases, setClases] = useState<Clase[] | null>(null);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState<Clase | 'nueva' | null>(null);
  const cargar = useCallback(async () => {
    try {
      const r = await rest('golf_clases?select=id,fecha,titulo,trabajado,a_practicar,tipo&order=fecha.desc,creado.desc');
      if (!r.ok) throw new Error();
      setClases((await r.json()) as Clase[]);
      setError('');
    } catch {
      setError(tx('No se han podido cargar tus clases. ¿Tienes conexión?'));
    }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  if (editando) {
    return <Editor clase={editando === 'nueva' ? null : editando} alTerminar={(cambio) => { setEditando(null); if (cambio) void cargar(); }} />;
  }
  return (
    <>
      <button className="boton ancho" type="button" onClick={() => setEditando('nueva')}>{tx('+ Apuntar una clase')}</button>
      {error && <p className="error">{error}</p>}
      {clases === null && !error && <p className="gris">{tx('Cargando…')}</p>}
      {clases?.length === 0 && <p className="lapiz grande gris">{tx('Todavía no has apuntado ninguna clase. Después de cada una, apunta qué trabajasteis y qué tienes que practicar: el Caddie lo usará para tu plan.')}</p>}
      <ol className="lista-clases">
        {clases?.map((c) => (
          <li key={c.id}>
            <button type="button" className="clase" onClick={() => setEditando(c)}>
              <span className="rotulo">{fechaLarga(c.fecha)}{c.tipo === 'analisis' && <> · <span className="verde">{tx('Caddie, no el profe')}</span></>}</span>
              <span className="clase-titulo">{c.titulo}</span>
              {c.trabajado && <span className="clase-texto">{c.trabajado}</span>}
              {c.a_practicar && <span className="clase-practicar"><span className="lapiz">{tx('A practicar:')}</span> {c.a_practicar}</span>}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

export function Libreta() {
  return (
    <div className="pantalla">
      <header className="cabecera-seccion">
        <span className="rotulo">{tx('Tus clases con el profe')}</span>
        <h1>{tx('Libreta')}</h1>
      </header>
      <main className="contenido">
        <ConCuenta><ListaClases /></ConCuenta>
        <Sello />
      </main>
      <Nav actual="libreta" />
    </div>
  );
}
