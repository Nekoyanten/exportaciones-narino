// Lee, limpia y mide. No toca la página: por eso se puede probar aparte (tests/analisis.test.mjs).

export const LIMITE = 0.18;
const MES = /^(\d{4})-(\d{2})$/;

// ---------- Leer ----------
export function leerCSV(texto) {
  const linea = texto.slice(0, texto.search(/\r?\n|$/));
  const sep = [';', ',', '\t', '|'].sort((a, b) => linea.split(b).length - linea.split(a).length)[0];
  const filas = []; let fila = [], campo = '', dentro = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (dentro) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') dentro = false;
      else campo += c;
    } else if (c === '"' && !campo.trim()) { dentro = true; campo = ''; }
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo.replace(/\r$/, '')); filas.push(fila); fila = []; campo = ''; }
    else campo += c;
  }
  if (campo || fila.length) { fila.push(campo.replace(/\r$/, '')); filas.push(fila); }
  return filas;
}

// Quita filas vacías y toma como encabezado la primera fila con dos o más celdas llenas.
export function separar(filas) {
  const llenas = filas.filter((f) => f.some((c) => c != null && String(c).trim() !== ''));
  const i = llenas.findIndex((f) => f.filter((c) => c != null && String(c).trim() !== '').length >= 2);
  if (i < 0 || llenas.length - i < 2) throw new Error('El archivo necesita una fila de títulos y al menos una fila de datos.');
  const encabezado = llenas[i].map((c, j) => String(c ?? '').replace(/^\uFEFF/, '').trim() || `Columna ${j + 1}`);
  return { encabezado, filas: llenas.slice(i + 1) };
}

export const clave = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// ---------- Interpretar ----------
// "coma": 1.234,56   "punto": 1,234.56
export function formatoNumerico(valores) {
  const v = valores.filter((x) => typeof x === 'string').map((x) => x.replace(/[^\d.,-]/g, '')).filter(Boolean);
  for (const x of v) {
    const p = x.lastIndexOf('.'), c = x.lastIndexOf(',');
    if (p >= 0 && c >= 0) return { formato: c > p ? 'coma' : 'punto', dudoso: false };
    if ((x.match(/\./g) ?? []).length > 1) return { formato: 'coma', dudoso: false };
    if ((x.match(/,/g) ?? []).length > 1) return { formato: 'punto', dudoso: false };
  }
  const conPunto = v.filter((x) => x.includes('.')), conComa = v.filter((x) => x.includes(','));
  const deMiles = (l, s) => l.every((x) => x.split(s)[1].length === 3);
  if (conComa.length) return deMiles(conComa, ',') ? { formato: 'punto', dudoso: true } : { formato: 'coma', dudoso: false };
  if (conPunto.length) return deMiles(conPunto, '.') ? { formato: 'coma', dudoso: true } : { formato: 'punto', dudoso: false };
  return { formato: 'coma', dudoso: false };
}

export function aNumero(x, formato) {
  if (typeof x === 'number') return x;
  let s = String(x ?? '').trim();
  const negativo = /^\(.*\)$/.test(s) || /-/.test(s);
  if (/[a-z]/i.test(s.replace(/usd|cop|us|eur/gi, ''))) return NaN;
  s = s.replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return NaN;
  s = formato === 'coma' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  return (negativo ? -1 : 1) * Number(s);
}

const NOMBRES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const armar = (a, m) => (a >= 1990 && a <= 2100 && m >= 1 && m <= 12 ? `${a}-${String(m).padStart(2, '0')}` : null);

// Devuelve "2026-10". En fechas como 03/04/2026 el día va primero, salvo que la columna demuestre lo contrario.
export function aMes(x, mesPrimero = false) {
  if (x instanceof Date) return armar(x.getUTCFullYear(), x.getUTCMonth() + 1);
  const s = clave(x); let r;
  if ((r = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.]\d{1,2})?(?:[ t].*)?$/))) return armar(+r[1], +r[2]);
  if ((r = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?: .*)?$/))) return armar(+r[3] < 100 ? 2000 + +r[3] : +r[3], +r[mesPrimero ? 1 : 2]);
  if ((r = s.match(/^(\d{1,2})[-/.](\d{4})$/))) return armar(+r[2], +r[1]);
  if ((r = s.match(/^(\d{4})(\d{2})(\d{2})?$/))) return armar(+r[1], +r[2]);
  if ((r = s.match(/([a-z]{3})[a-z]*\.?(?: de)?[ -]+(\d{4})$/))) return armar(+r[2], NOMBRES.indexOf(r[1]) + 1);
  return null;
}
const esMesPrimero = (valores) => {
  const p = valores.filter((v) => typeof v === 'string').map((v) => v.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/)).filter(Boolean);
  return p.some((r) => +r[2] > 12) && !p.some((r) => +r[1] > 12);
};

// Propone qué columna es cada cosa, por su nombre y por lo que contiene.
export function adivinar(encabezado, filas) {
  const muestra = filas.slice(0, 200), libres = new Set(encabezado.keys());
  const llena = (j) => muestra.map((f) => f[j]).filter((c) => c != null && String(c).trim() !== '');
  const parte = (j, prueba) => { const v = llena(j); return v.length ? v.filter(prueba).length / v.length : 0; };
  const buscar = (patrones, prueba) => {
    for (const patron of patrones) for (const j of libres) if (patron.test(clave(encabezado[j])) && prueba(j)) { libres.delete(j); return j; }
    return null;
  };
  const esFecha = (j) => parte(j, (v) => aMes(v)) > 0.7;
  const esNumero = (j) => parte(j, (v) => !(v instanceof Date) && Number.isFinite(aNumero(v, 'coma'))) > 0.7;
  const esTexto = (j) => parte(j, (v) => typeof v === 'string' && !Number.isFinite(aNumero(v, 'coma'))) > 0.5;
  let fecha = buscar([/fecha|date/, /^mes$|month|periodo/], esFecha);
  let valor = buscar([/fob|total|valor|venta|importe|monto|ingreso|amount|revenue|sales/, /precio|price/], esNumero);
  let comprador = buscar([/cliente|comprador|customer|buyer|client/, /pais|destino|country/, /empresa|tercero|nombre|razon/], esTexto);
  let producto = buscar([/producto|product|articulo|item/, /categoria|linea|referencia|descripcion|category/], esTexto);
  for (const j of [...libres]) {
    if (fecha === null && esFecha(j)) { fecha = j; libres.delete(j); }
    else if (valor === null && esNumero(j)) { valor = j; libres.delete(j); }
    else if (comprador === null && esTexto(j)) { comprador = j; libres.delete(j); }
  }
  return { comprador, valor, fecha, producto };
}

// ---------- Medir ----------
export const mesesDe = (bits) => bits.toString(2).split('1').length - 1; // un bit por cada mes con compra

export function concentracion(valores) {
  const t = valores.reduce((a, b) => a + b, 0);
  return t ? valores.reduce((s, v) => s + (v / t) ** 2, 0) : 0;
}
export const nivel = (h) => (h > LIMITE ? 'Alta' : h >= 0.1 ? 'Moderada' : 'Baja');

export function resumir(destinos, producto, minimo = 9) {
  const m = new Map();
  for (const [nombre, prod, valor, bits] of destinos) {
    if (producto && prod !== producto) continue;
    const p = m.get(nombre) ?? { nombre, valor: 0, bits: 0 };
    p.valor += valor; p.bits |= bits; m.set(nombre, p);
  }
  const lista = [...m.values()].sort((a, b) => b.valor - a.valor);
  const total = lista.reduce((s, p) => s + p.valor, 0);
  for (const p of lista) { p.parte = p.valor / total; p.meses = mesesDe(p.bits); }
  return { lista, total, hhi: concentracion(lista.map((p) => p.valor)), estable: lista.filter((p) => p.meses >= minimo).reduce((s, p) => s + p.parte, 0) };
}

const indice = (mes) => { const [, a, m] = mes.match(MES); return a * 12 + (m - 1); };
const deIndice = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

// Convierte las filas de un archivo en la misma estructura que usa el tablero del DANE.
export function construir(filas, col, formato = 'auto') {
  const informe = { leidas: filas.length, usadas: 0, sinValor: 0, sinComprador: 0, sinFecha: 0, negativas: 0, unidos: 0, repetidas: 0 };
  const valores = filas.map((f) => f[col.valor]);
  const detectado = formatoNumerico(valores);
  informe.formato = formato === 'auto' ? detectado.formato : formato;
  informe.dudoso = formato === 'auto' && detectado.dudoso;
  informe.conTexto = valores.some((v) => typeof v === 'string' && /\d/.test(v));
  const mesPrimero = col.fecha != null && esMesPrimero(filas.map((f) => f[col.fecha]));

  const nombres = new Map(), escritos = new Map(), vistas = new Set();
  const unificar = (x) => { // "CAFÉ  Sur" y "Cafe sur" son el mismo comprador
    const k = clave(x), limpio = String(x).replace(/\s+/g, ' ').trim();
    if (!nombres.has(k)) { nombres.set(k, limpio); escritos.set(k, new Map()); }
    const veces = escritos.get(k); veces.set(limpio, (veces.get(limpio) ?? 0) + 1);
    return k;
  };
  const datos = [];
  for (const f of filas) {
    const v = aNumero(f[col.valor], informe.formato), quien = f[col.comprador];
    const mes = col.fecha == null ? null : aMes(f[col.fecha], mesPrimero);
    if (!Number.isFinite(v) || v === 0) { informe.sinValor++; continue; }
    if (clave(quien) === '' || /^(sub)?total( general)?$/.test(clave(quien))) { informe.sinComprador++; continue; }
    if (col.fecha != null && !mes) { informe.sinFecha++; continue; }
    if (v < 0) { informe.negativas++; continue; }
    const huella = JSON.stringify(f);
    if (vistas.has(huella)) informe.repetidas++; else vistas.add(huella);
    datos.push([unificar(quien), col.producto == null || clave(f[col.producto]) === '' ? 'Sin producto' : `${f[col.producto]}`.replace(/\s+/g, ' ').trim(), v, mes ? indice(mes) : null]);
  }
  for (const [k, veces] of escritos) nombres.set(k, [...veces].sort((a, b) => b[1] - a[1])[0][0]); // queda la forma más usada
  for (const d of datos) d[0] = nombres.get(d[0]);
  informe.usadas = datos.length;
  informe.unidos = [...escritos.values()].filter((s) => s.size > 1).length;
  if (!datos.length) throw new Error('Ninguna fila tiene comprador y valor válidos. Revisa las columnas que elegiste.');

  // Productos: los seis más vendidos conservan su nombre; las diferencias de mayúsculas o tildes se unen.
  const porProducto = new Map(), rotulo = new Map();
  for (const d of datos) { const k = clave(d[1]); if (!rotulo.has(k)) rotulo.set(k, d[1]); d[1] = rotulo.get(k); porProducto.set(d[1], (porProducto.get(d[1]) ?? 0) + d[2]); }
  const top = new Set([...porProducto].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p]) => p));
  for (const d of datos) if (!top.has(d[1])) d[1] = 'Otros productos';

  const conFecha = col.fecha != null;
  let ultimo = 0, primero = 0;
  if (conFecha) { ultimo = datos.reduce((m, d) => Math.max(m, d[3]), 0); primero = datos.reduce((m, d) => Math.min(m, d[3]), Infinity); }
  const ventana = conFecha ? Math.min(12, ultimo - primero + 1) : 0;

  const destinos = new Map(), productos = {}; let previo = 0;
  for (const [quien, prod, v, i] of datos) {
    if (conFecha) { const a = Math.floor(i / 12); (productos[prod] ??= {})[a] = (productos[prod][a] ?? 0) + v; }
    if (conFecha && i <= ultimo - 12) { if (i > ultimo - 24) previo += v; continue; }
    const k = `${quien}\u0000${prod}`, d = destinos.get(k) ?? [quien, prod, 0, 0];
    d[2] += v; if (conFecha) d[3] |= 1 << (i % 12); destinos.set(k, d);
  }
  if (conFecha && ultimo - primero + 1 < 24) previo = 0; // sin un año anterior completo no se compara

  const hhi = [];
  if (conFecha) for (let c = primero + 11; c <= ultimo; c++) {
    const s = new Map();
    for (const [quien, , v, i] of datos) if (i <= c && i > c - 12) s.set(quien, (s.get(quien) ?? 0) + v);
    hhi.push(s.size ? concentracion([...s.values()]) : null);
  }
  return { informe, ventana, hasta: conFecha ? deIndice(ultimo) : null, desde: conFecha ? deIndice(Math.max(primero, ultimo - 11)) : null,
    ambito: { destinos: [...destinos.values()], hhi, productos, previo } };
}

// ---------- Decidir ----------
// Ubica a cada comprador según cuánto pesa y qué tan seguido compra, y calcula qué haría falta
// para bajar la concentración. Devuelve números; la página los convierte en frases.
export const GRANDE = 0.05; // desde el 5 % de las ventas, perder al comprador se nota en el total

export function grupo(p, frecuente) {
  const grande = p.parte >= GRANDE, seguido = p.meses >= frecuente;
  return grande ? (seguido ? 'cuidar' : 'asegurar') : seguido ? 'crecer' : 'ocasional';
}

// Cuánto habría que venderles de más a los compradores de `base` (en proporción a lo que ya compran)
// para que el HHI llegue a `objetivo`. null si ya está por debajo o si no se alcanza.
export function metaDiversificar(lista, base, objetivo) {
  const actual = concentracion(lista.map((p) => p.valor));
  if (actual <= objetivo || !base.length) return null;
  const enBase = new Set(base), suma = base.reduce((s, p) => s + p.valor, 0), total = lista.reduce((s, p) => s + p.valor, 0);
  const con = (extra) => concentracion(lista.map((p) => (enBase.has(p) ? p.valor * (1 + extra / suma) : p.valor)));
  // Si los de la base crecen demasiado, la concentración vuelve a subir (pasan a ser ellos los grandes).
  // Primero se busca el punto más bajo y después, antes de él, el primer valor que cumple el objetivo.
  let a = 0, b = total * 50;
  for (let i = 0; i < 100; i++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (con(m1) <= con(m2)) b = m2; else a = m1; }
  let lo = 0, hi = (a + b) / 2;
  if (con(hi) > objetivo) return null;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (con(m) > objetivo) lo = m; else hi = m; }
  return { objetivo, extra: hi, crecimiento: hi / suma, sobreTotal: hi / total };
}

export function decidir(r, { frecuente = 9, objetivo = 0.15 } = {}) {
  const grupos = { cuidar: [], asegurar: [], crecer: [], ocasional: [] };
  for (const p of r.lista) grupos[grupo(p, frecuente)].push(p);
  const parte = (l) => l.reduce((s, p) => s + p.parte, 0);
  // Para crecer se apuesta primero por quien ya compra seguido; si no hay, por todos menos los tres primeros.
  const base = grupos.crecer.length ? grupos.crecer : r.lista.slice(3);
  const acciones = [];
  if (grupos.asegurar.length) acciones.push({ tipo: 'asegurar', compradores: grupos.asegurar, parte: parte(grupos.asegurar) });
  const primero = r.lista[0];
  if (primero && primero.parte >= 0.25) acciones.push({ tipo: 'principal', comprador: primero, parte: primero.parte });
  const meta = metaDiversificar(r.lista, base, Math.min(objetivo, LIMITE));
  if (meta) acciones.push({ tipo: 'diversificar', base, desdeCrecer: base === grupos.crecer, ...meta });
  else if (r.hhi <= Math.min(objetivo, LIMITE) && r.lista.length > 1) acciones.push({ tipo: 'mantener', hhi: r.hhi });
  if (grupos.crecer.length) acciones.push({ tipo: 'crecer', compradores: grupos.crecer, parte: parte(grupos.crecer) });
  return { grupos, acciones, meta };
}
