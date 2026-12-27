// Pruebas del análisis que ocurre en el navegador:  node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { leerCSV, separar, formatoNumerico, aNumero, aMes, adivinar, construir, resumir } from '../docs/analisis.js';

test('CSV con punto y coma, comillas y saltos dentro de un campo', () => {
  assert.deepEqual(leerCSV('a;b\r\n"x;1";"dos ""2""\nfin"\r\n'), [['a', 'b'], ['x;1', 'dos "2"\nfin']]);
});

test('salta títulos sueltos antes del encabezado', () => {
  const r = separar([['Reporte de ventas', null], [null, null], ['Cliente', 'Valor'], ['A', 1]]);
  assert.deepEqual(r.encabezado, ['Cliente', 'Valor']);
  assert.equal(r.filas.length, 1);
});

test('reconoce los formatos de número', () => {
  assert.equal(formatoNumerico(['$ 1.234.567', '12']).formato, 'coma');
  assert.equal(formatoNumerico(['1,234.50']).formato, 'punto');
  assert.deepEqual(formatoNumerico(['12.5', '3.25']), { formato: 'punto', dudoso: false });
  assert.deepEqual(formatoNumerico(['1.500', '2.300']), { formato: 'coma', dudoso: true });
  assert.equal(aNumero('$ 1.234,50', 'coma'), 1234.5);
  assert.equal(aNumero('(300)', 'coma'), -300);
  assert.ok(Number.isNaN(aNumero('pendiente', 'coma')));
});

test('reconoce fechas escritas de varias formas', () => {
  for (const f of ['2026-03-15', '15/03/2026', '03/2026', '202603', '15/3/26', 'marzo de 2026', 'mar 2026', new Date(Date.UTC(2026, 2, 1))]) assert.equal(aMes(f), '2026-03', String(f));
  assert.equal(aMes('03/15/2026', true), '2026-03');
  assert.equal(aMes('sin fecha'), null);
});

test('propone las columnas por nombre y contenido', () => {
  const c = adivinar(['Factura', 'Fecha', 'Cliente', 'Artículo', 'Total'], [['F1', '2026-01-02', 'Ana', 'Café', '1.500'], ['F2', '2026-01-03', 'Luis', 'Pan', '2.000']]);
  assert.deepEqual(c, { comprador: 2, valor: 4, fecha: 1, producto: 3 });
});

const col = { comprador: 0, valor: 1, fecha: 2, producto: null };
test('mide 50, 30 y 20 como 0,38 y une nombres escritos distinto', () => {
  const r = construir([['Café Sur', 25, '2026-01-05'], ['CAFE  SUR', 25, '2026-02-05'], ['B', 30, '2026-02-01'], ['C', 20, '2026-02-01']], col);
  const s = resumir(r.ambito.destinos, '', 2);
  assert.ok(Math.abs(s.hhi - 0.38) < 1e-9);
  assert.equal(r.informe.unidos, 1);
  assert.equal(s.lista[0].meses, 2);
  assert.equal(r.ventana, 2);
});

test('al unir nombres conserva la forma más usada', () => {
  const r = construir([['CAFÉ SUR', 1], ['Café Sur', 1], ['Café Sur', 1]], { comprador: 0, valor: 1, fecha: null, producto: null });
  assert.equal(r.ambito.destinos[0][0], 'Café Sur');
});

test('cuenta lo que descarta y no pierde nada en silencio', () => {
  const { informe: i } = construir([['A', 10, '2026-01-01'], ['A', 10, '2026-01-01'], ['', 5, '2026-01-01'], ['Total', 25, '2026-01-01'], ['B', 'x', '2026-01-01'], ['B', 5, '??'], ['B', -3, '2026-01-01']], col);
  assert.equal(i.usadas + i.sinValor + i.sinComprador + i.sinFecha + i.negativas, i.leidas);
  assert.deepEqual([i.usadas, i.repetidas, i.sinComprador, i.sinValor, i.sinFecha, i.negativas], [2, 1, 2, 1, 1, 1]);
});

test('solo entran los últimos 12 meses y se compara con los 12 anteriores', () => {
  const filas = []; for (let m = 0; m < 24; m++) filas.push(['A', m < 12 ? 10 : 20, `${2024 + Math.floor(m / 12)}-${m % 12 + 1}`]);
  const r = construir(filas, col), s = resumir(r.ambito.destinos);
  assert.deepEqual([s.total, r.ambito.previo, r.ambito.hhi.length, r.hasta, s.lista[0].meses], [240, 120, 13, '2025-12', 12]);
});

test('funciona sin fecha ni producto', () => {
  const r = construir([['A', '1.000,5'], ['B', '500']], { comprador: 0, valor: 1, fecha: null, producto: null });
  assert.equal(r.hasta, null);
  assert.equal(resumir(r.ambito.destinos).total, 1500.5);
});

test('ubica a cada comprador en la matriz de decisión', async () => {
  const { grupo } = await import('../docs/analisis.js');
  assert.equal(grupo({ parte: 0.30, meses: 12 }, 9), 'cuidar');
  assert.equal(grupo({ parte: 0.16, meses: 5 }, 9), 'asegurar');
  assert.equal(grupo({ parte: 0.03, meses: 11 }, 9), 'crecer');
  assert.equal(grupo({ parte: 0.01, meses: 2 }, 9), 'ocasional');
  assert.equal(grupo({ parte: 0.05, meses: 9 }, 9), 'cuidar', 'el 5 % y los 9 meses cuentan como grandes y frecuentes');
});

test('la meta de diversificación se verifica a mano', async () => {
  const { metaDiversificar, concentracion } = await import('../docs/analisis.js');
  // 60/20/20: HHI = 0,44. Con 40 más para B y C (quedan 40/40 y total 140): HHI = 6.800 / 19.600 = 0,3469.
  const lista = [{ valor: 60 }, { valor: 20 }, { valor: 20 }];
  const m = metaDiversificar(lista, lista.slice(1), 6800 / 19600);
  assert.ok(Math.abs(m.extra - 40) < 1e-6, String(m.extra));
  assert.ok(Math.abs(m.crecimiento - 1) < 1e-6);
  assert.ok(Math.abs(concentracion([60, 40, 40]) - 6800 / 19600) < 1e-12);
  assert.equal(metaDiversificar(lista, lista.slice(1), 0.3), null, 'por debajo de 1/3 no se llega: B y C pasarían a concentrar');
  assert.equal(metaDiversificar(lista, lista.slice(1), 0.5), null, 'ya está por debajo');
  assert.equal(metaDiversificar([{ valor: 1 }], [], 0.1), null, 'sin a quién venderle más');
});

test('las acciones salen en orden y con la plata en juego', async () => {
  const { decidir } = await import('../docs/analisis.js');
  const r = resumir([
    ['EE. UU.', 'Café', 50, 0xfff], ['India', 'Palma', 30, 0b11111],
    ...Array.from({ length: 10 }, (_, i) => [`País ${i}`, 'Café', 2, 0xfff]),
  ], '', 9);
  const d = decidir(r, { frecuente: 9 });
  assert.deepEqual(d.acciones.map((a) => a.tipo), ['asegurar', 'principal', 'diversificar', 'crecer']);
  assert.deepEqual(d.grupos.cuidar.map((p) => p.nombre), ['EE. UU.']);
  assert.equal(d.grupos.crecer.length, 10);
  assert.ok(d.meta.desdeCrecer === undefined && d.acciones[2].desdeCrecer);
  assert.equal(d.acciones[0].compradores[0].nombre, 'India');
  assert.ok(d.meta.extra > 0);
});
