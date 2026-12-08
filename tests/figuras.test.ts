import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FIGURAS, type FiguraId } from '../src/figuras';

describe('dibujos', () => {
  for (const id of Object.keys(FIGURAS) as FiguraId[]) {
    const ficha = FIGURAS[id];
    for (const zurdo of ficha.porMano ? [false, true] : [false]) {
      test(`${id}${zurdo ? ' (zurdo)' : ''} se pinta sin números rotos y con texto alternativo`, () => {
        const svg = renderToStaticMarkup(createElement(ficha.componente, { zurdo }));
        // Los dibujos 3D van dentro de un visor (con botones); el dibujo es su primer <svg>.
        expect(svg.includes('<svg')).toBe(true);
        expect(svg).not.toContain('NaN');
        expect(svg).not.toContain('undefined');
        const etiqueta = /<svg[^>]*aria-label="([^"]+)"/.exec(svg)?.[1] ?? '';
        expect(etiqueta.length).toBeGreaterThan(30);
      });
    }
  }

  test('la versión para zurdos es distinta de la de diestros cuando importa la mano', () => {
    for (const [id, ficha] of Object.entries(FIGURAS)) {
      if (!ficha.porMano) continue;
      const d = renderToStaticMarkup(createElement(ficha.componente, { zurdo: false }));
      const z = renderToStaticMarkup(createElement(ficha.componente, { zurdo: true }));
      expect(z, id).not.toBe(d);
    }
  });
});

// Marcas de confianza en las respuestas del Caddie.
import { renderToStaticMarkup as html } from 'react-dom/server';
import { createElement as h } from 'react';
import { Respuesta } from '../src/ui/Caddie';
test('Respuesta pinta la confianza y la leyenda', () => {
  const r = html(h(Respuesta, { texto: '**Qué se ve bien**\n\n- [confianza: alta] **Giro.** Bien.\n\n1. [confianza: baja] **Rodillas.** Mirar.' }));
  expect(r).toContain('confianza-alta');
  expect(r).toContain('confianza-baja');
  expect(r).toContain('leyenda-confianza');
  expect(r).not.toContain('[confianza');
  expect(html(h(Respuesta, { texto: 'Sin marcas.' }))).not.toContain('leyenda-confianza');
});
