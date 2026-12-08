// Ajustes: con qué mano juegas, la cuenta y la clave de Claude.
import { useEffect, useState, type FormEvent } from 'react';
import { tx } from '../i18n/t';
import { api, salir, useSesion } from '../datos/sesion';
import { ConCuenta, FormEntrar } from './Cuenta';
import { Nav, type Pestana } from './Nav';
import { useMano, type Mano } from './preferencias';
import { Sello } from './Sello';

function ClaveClaude() {
  const [pista, setPista] = useState<string | null | undefined>(undefined);
  const [ilegible, setIlegible] = useState(false);
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    api<{ estado: 'ninguna' | 'ok' | 'ilegible'; pista?: string | null }>('clave')
      .then((r) => { setPista(r.estado === 'ninguna' ? null : (r.pista ?? '····')); setIlegible(r.estado === 'ilegible'); })
      .catch(() => setPista(null));
  }, []);
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setOcupado(true);
    try {
      const r = await api<{ pista: string }>('clave', { method: 'POST', body: JSON.stringify({ clave }) });
      setPista(r.pista);
      setIlegible(false);
      setClave('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  };
  const borrar = async () => {
    setOcupado(true);
    try {
      await api('clave', { method: 'DELETE' });
      setPista(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  };
  if (pista === undefined) return <p className="gris">{tx('Cargando…')}</p>;
  return (
    <>
      {pista ? (
        <div className="fila-clave">
          <p>{ilegible
            ? <span className="error">{tx('La clave que termina en «{0}» ya no se puede usar: se guardó con un secreto del servidor que ha cambiado. Escríbela otra vez abajo.', [pista])}</span>
            : tx('Clave guardada, termina en «{0}».', [pista])}</p>
          <button className="boton secundario" type="button" onClick={borrar} disabled={ocupado}>{tx('Borrar')}</button>
        </div>
      ) : (
        <p className="gris">{tx('El Caddie usa tu propia clave de la API de Claude. Se guarda cifrada y nunca vuelve a la app.')}</p>
      )}
      <form className="formulario" onSubmit={guardar}>
        <label className="campo">
          <span className="rotulo">{pista ? tx('Cambiar la clave') : tx('Tu clave (sk-ant-…)')}</span>
          <input type="password" autoComplete="off" spellCheck={false} value={clave} onChange={(e) => setClave(e.target.value)} placeholder="sk-ant-…" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton ancho" type="submit" disabled={ocupado || clave.trim().length < 20}>{ocupado ? tx('Comprobando…') : tx('Guardar clave')}</button>
        <p className="nota-form">{tx('Se crea en console.anthropic.com, en «API Keys». Cada pregunta al Caddie gasta unos céntimos de tu saldo.')}</p>
      </form>
    </>
  );
}

export function Ajustes() {
  const [mano, ponerMano] = useMano();
  const sesion = useSesion();
  return (
    <div className="pantalla">
      <header className="cabecera-seccion">
        <span className="rotulo">{tx('Tarjeta del jugador')}</span>
        <h1>{tx('Ajustes')}</h1>
      </header>
      <main className="contenido">
        <div className="grupo">
          <span className="rotulo">{tx('Juegas como')}</span>
          <div className="segmentos" role="radiogroup" aria-label={tx('Mano con la que juegas')}>
            {(['diestro', 'zurdo'] as Mano[]).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mano === m} className={mano === m ? 'on' : undefined} onClick={() => ponerMano(m)}>
                {m === 'diestro' ? tx('Diestro') : tx('Zurdo')}
              </button>
            ))}
          </div>
          <p className="lapiz gris">{tx('Los dibujos del curso se giran según tu mano.')}</p>
        </div>
        <div className="grupo">
          <span className="rotulo">{tx('Tu cuenta')}</span>
          {sesion ? (
            <div className="fila-clave">
              <p>{sesion.user.email}</p>
              <button className="boton secundario" type="button" onClick={() => void salir()}>{tx('Salir')}</button>
            </div>
          ) : <FormEntrar />}
        </div>
        {sesion && (
          <div className="grupo">
            <span className="rotulo">{tx('Clave de Claude')}</span>
            <ConCuenta><ClaveClaude /></ConCuenta>
          </div>
        )}
        <Sello />
      </main>
      <Nav actual="ajustes" />
    </div>
  );
}

export function EnObras({ pestana, titulo, texto }: { pestana: Pestana; titulo: string; texto: string }) {
  return (
    <div className="pantalla">
      <header className="cabecera-seccion">
        <span className="rotulo">{tx('En obras')}</span>
        <h1>{titulo}</h1>
      </header>
      <main className="contenido">
        <p className="lapiz grande">{texto}</p>
        <Sello />
      </main>
      <Nav actual={pestana} />
    </div>
  );
}
