// Arranque de la web y rutas por almohadilla (#/…): funciona igual como web, PWA o app.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Recorrido } from './ui/Recorrido';
import { HoyoPantalla } from './ui/HoyoPantalla';
import { Ajustes } from './ui/Secciones';
import { Libreta } from './ui/Libreta';
import { Caddie } from './ui/Caddie';
import { Video } from './ui/Video';
import { esNivel } from './curso';

function useRuta(): string {
  const [ruta, setRuta] = useState(() => location.hash.slice(1) || '/');
  useEffect(() => {
    const al = () => setRuta(location.hash.slice(1) || '/');
    window.addEventListener('hashchange', al);
    return () => window.removeEventListener('hashchange', al);
  }, []);
  return ruta;
}

function App() {
  const ruta = useRuta();
  const mHoyo = /^\/hoyo\/([a-z]+)\/(\d+)$/.exec(ruta);
  if (mHoyo && esNivel(mHoyo[1]!)) return <HoyoPantalla nivel={mHoyo[1]} numero={Number(mHoyo[2])} />;
  const mNivel = /^\/nivel\/([a-z]+)$/.exec(ruta);
  if (mNivel) return <Recorrido nivelRuta={mNivel[1]} />;
  if (ruta === '/ajustes') return <Ajustes />;
  if (ruta === '/libreta') return <Libreta />;
  if (ruta === '/caddie') return <Caddie />;
  if (ruta === '/video') return <Video />;
  return <Recorrido />;
}

createRoot(document.getElementById('root')!).render(<App />);
