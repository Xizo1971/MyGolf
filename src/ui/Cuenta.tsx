// Entrar con la cuenta y la puerta de las secciones que la necesitan (Libreta, Caddie).
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { tx } from '../i18n/t';
import { entrar, esMiembro, useSesion } from '../datos/sesion';

export function FormEntrar() {
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      await entrar(correo, contrasena);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  return (
    <form className="formulario" onSubmit={enviar}>
      <label className="campo">
        <span className="rotulo">{tx('Correo')}</span>
        <input type="email" autoComplete="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
      </label>
      <label className="campo">
        <span className="rotulo">{tx('Contraseña')}</span>
        <input type="password" autoComplete="current-password" required value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="boton ancho" type="submit" disabled={enviando}>{enviando ? tx('Entrando…') : tx('Entrar')}</button>
      <p className="nota-form">{tx('Es la misma cuenta que usáis en Naipera.')}</p>
    </form>
  );
}

type Acceso = 'comprobando' | 'si' | 'no' | 'error';

/** Comprueba (una vez por sesión) si la cuenta tiene acceso a MyGolf. */
export function useAcceso(): Acceso {
  const sesion = useSesion();
  const [acceso, setAcceso] = useState<Acceso>('comprobando');
  useEffect(() => {
    if (!sesion) return;
    let vivo = true;
    setAcceso('comprobando');
    esMiembro().then((s) => vivo && setAcceso(s ? 'si' : 'no')).catch(() => vivo && setAcceso('error'));
    return () => { vivo = false; };
  }, [sesion?.user.id]);
  return acceso;
}

/** Muestra `children` solo con una cuenta con acceso; si no, explica qué falta. */
export function ConCuenta({ children }: { children: ReactNode }) {
  const sesion = useSesion();
  const acceso = useAcceso();
  if (!sesion) {
    return (
      <div className="grupo">
        <p className="lapiz grande">{tx('Para esto tienes que entrar con tu cuenta.')}</p>
        <FormEntrar />
      </div>
    );
  }
  if (acceso === 'comprobando') return <p className="gris">{tx('Comprobando tu cuenta…')}</p>;
  if (acceso === 'error') return <p className="error">{tx('No se ha podido comprobar tu cuenta. ¿Tienes conexión?')}</p>;
  if (acceso === 'no') return <p className="error">{tx('Tu cuenta ({0}) no tiene acceso a MyGolf. Pídeselo a Miguel.', [sesion.user.email ?? ''])}</p>;
  return <>{children}</>;
}
